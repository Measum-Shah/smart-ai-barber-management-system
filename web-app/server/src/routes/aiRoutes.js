const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const CustomerPhoto = require('../models/CustomerPhoto');
const Service = require('../models/Service');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'customer-photos');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
      return cb(new Error('Only JPEG and PNG images are permitted'));
    }
    return cb(null, true);
  },
});

// Public live camera centering check
router.post('/check-framing', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.json({ centered: false, message: 'No frame' });
    const formData = new FormData();
    formData.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }), 'frame.jpg');
    const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001';
    const aiRes = await fetch(`${aiUrl}/check-framing`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(3000),
    });
    const data = await aiRes.json();
    return res.json(data);
  } catch {
    return res.json({ centered: false, message: 'Align face in the center' });
  }
});

// Public guest analysis (max 2 uses enforced on client; no photo stored on server)
router.post('/public-analyze-photo', upload.single('photo'), async (req, res) => {
  try {
    if (req.body.consentGiven !== 'true' && req.body.consentGiven !== true) {
      return res.status(400).json({
        error: 'Explicit opt-in consent is required before analyzing a photo.',
      });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Photo file (JPEG/PNG) is required.' });
    }

    let aiData = null;
    let fallbackUsed = false;
    let aiErrorMessage = '';

    try {
      const formData = new FormData();
      const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
      formData.append('file', blob, 'guest.jpg');
      if (req.body.faceRoi) {
        formData.append('faceRoi', req.body.faceRoi);
      }

      const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001';
      const aiRes = await fetch(`${aiUrl}/analyze-face`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(20000),
      });

      if (aiRes.status === 400 || aiRes.status === 422) {
        const errBody = await aiRes.json().catch(() => ({}));
        return res.status(aiRes.status).json({
          error: errBody.detail || 'Face quality check failed. Please retake photo.',
        });
      }
      if (!aiRes.ok) throw new Error(`AI service returned ${aiRes.status}`);
      aiData = await aiRes.json();
    } catch {
      fallbackUsed = true;
      aiErrorMessage = 'AI analysis service is temporarily unavailable; manual style selection remains active.';
    }

    const activeServices = await Service.find({ isActive: true, isAddon: false });
    const serviceBySlug = new Map(activeServices.map((s) => [s.slug, s]));
    const defaultSvc = activeServices[0];

    const mapStyleItem = (rec) => {
      const svc = serviceBySlug.get(rec.linkedServiceSlug) || defaultSvc;
      return {
        styleId: rec.id,
        serviceId: svc?._id || null,
        name: rec.name,
        category: rec.category,
        length: rec.length,
        maintenance: rec.maintenance,
        hairTexture: rec.hairTexture,
        idealAspectRatio: rec.idealAspectRatio,
        idealJawRatio: rec.idealJawRatio,
        matchScore: rec.matchScore || 80,
        price: svc?.price || 25,
        baselineDurationMinutes: svc?.baselineDurationMinutes || 30,
        cleanupBufferMinutes: svc?.cleanupBufferMinutes || 10,
        reason: rec.reason,
        overlayTemplateKey: rec.id,
      };
    };

    const mappedRecommendations = aiData?.recommendations
      ? aiData.recommendations.map(mapStyleItem)
      : [];
    const allHairstyles = aiData?.allHairstyles ? aiData.allHairstyles.map(mapStyleItem) : mappedRecommendations;

    return res.json({
      photoId: null,
      fallbackUsed,
      aiErrorMessage,
      framingStatus: aiData?.framingStatus || 'fallback',
      framingMessage: aiData?.framingMessage || aiErrorMessage,
      faceShape: aiData?.faceShape || 'unknown',
      confidence: aiData?.confidence || 0,
      ratios: aiData?.landmarks?.ratios || null,
      recommendations: mappedRecommendations,
      allHairstyles,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Photo analysis failed' });
  }
});

router.use(authenticate);

// List 32+ Men's hairstyles catalog from AI service
router.get('/hairstyles', async (req, res) => {
  try {
    const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001';
    const aiRes = await fetch(`${aiUrl}/catalog/hairstyles`, { signal: AbortSignal.timeout(5000) });
    const data = await aiRes.json();
    return res.json(data);
  } catch (err) {
    return res.status(503).json({ error: 'Hairstyle catalog unavailable', hairstyles: [] });
  }
});

// FR-07, FR-09..FR-11, FR-42: Opt-in photo upload + ML face-shape & 32+ hairstyle ranking
router.post(
  '/analyze-photo',
  requireRole('customer'),
  upload.single('photo'),
  async (req, res) => {
    try {
      if (req.body.consentGiven !== 'true' && req.body.consentGiven !== true) {
        return res.status(400).json({
          error: 'Explicit opt-in consent is required before uploading or analyzing a photo.',
        });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Photo file (JPEG/PNG) is required.' });
      }

      const ext = req.file.mimetype === 'image/png' ? 'png' : 'jpg';
      const filename = `${req.user._id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const storagePath = path.join(UPLOAD_DIR, filename);
      fs.writeFileSync(storagePath, req.file.buffer);

      const retentionDays = Number(process.env.PHOTO_RETENTION_DAYS || 30);
      const retentionExpiresAt = new Date(Date.now() + retentionDays * 86400000);

      let aiData = null;
      let fallbackUsed = false;
      let aiErrorMessage = '';

      try {
        const formData = new FormData();
        const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
        formData.append('file', blob, filename);
        if (req.body.faceRoi) {
          formData.append('faceRoi', req.body.faceRoi);
        }

        const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001';
        const aiRes = await fetch(`${aiUrl}/analyze-face`, {
          method: 'POST',
          body: formData,
          signal: AbortSignal.timeout(20000),
        });

        if (aiRes.status === 400 || aiRes.status === 422) {
          const errBody = await aiRes.json().catch(() => ({}));
          if (fs.existsSync(storagePath)) fs.unlinkSync(storagePath);
          return res.status(aiRes.status).json({
            error: errBody.detail || 'Face quality check failed. Please retake photo.',
          });
        }

        if (!aiRes.ok) {
          throw new Error(`AI service returned ${aiRes.status}`);
        }
        aiData = await aiRes.json();
      } catch (aiErr) {
        fallbackUsed = true;
        aiErrorMessage = 'AI analysis service is temporarily unavailable; manual style selection remains active.';
      }

      const activeServices = await Service.find({ isActive: true, isAddon: false });
      const serviceBySlug = new Map(activeServices.map((s) => [s.slug, s]));
      const defaultSvc = activeServices[0];

      const mapStyleItem = (rec) => {
        const svc = serviceBySlug.get(rec.linkedServiceSlug) || defaultSvc;
        return {
          styleId: rec.id,
          serviceId: svc?._id || null,
          name: rec.name,
          category: rec.category,
          length: rec.length,
          maintenance: rec.maintenance,
          hairTexture: rec.hairTexture,
          idealAspectRatio: rec.idealAspectRatio,
          idealJawRatio: rec.idealJawRatio,
          matchScore: rec.matchScore || 80,
          price: svc?.price || 25,
          baselineDurationMinutes: svc?.baselineDurationMinutes || 30,
          cleanupBufferMinutes: svc?.cleanupBufferMinutes || 10,
          reason: rec.reason,
          overlayTemplateKey: rec.id,
        };
      };

      const mappedRecommendations = aiData?.recommendations
        ? aiData.recommendations.map(mapStyleItem)
        : activeServices.slice(0, 3).map((svc) => ({
            styleId: 'classic-side-part',
            serviceId: svc._id,
            name: svc.name,
            category: svc.category,
            length: 'medium',
            maintenance: svc.maintenanceLevel || 'low',
            hairTexture: ['straight', 'wavy'],
            matchScore: 80,
            price: svc.price,
            baselineDurationMinutes: svc.baselineDurationMinutes,
            cleanupBufferMinutes: svc.cleanupBufferMinutes,
            reason: svc.recommendationReason || svc.description,
            overlayTemplateKey: 'classic-side-part',
          }));

      const allHairstyles = aiData?.allHairstyles ? aiData.allHairstyles.map(mapStyleItem) : mappedRecommendations;

      const photoDoc = await CustomerPhoto.create({
        customerId: req.user._id,
        consentGiven: true,
        consentTimestamp: new Date(),
        retentionExpiresAt,
        storagePath,
        mimeType: req.file.mimetype,
        analysisResult: {
          faceShape: aiData?.faceShape || 'unknown',
          confidence: aiData?.confidence || 0,
          framingStatus: aiData?.framingStatus || 'fallback',
          recommendations: mappedRecommendations.slice(0, 6),
          landmarks: aiData?.landmarks || null,
        },
      });

      await recordAudit({
        actorId: req.user._id,
        actorRole: 'customer',
        entityType: 'CustomerPhoto',
        entityId: photoDoc._id,
        action: 'upload_and_analyze_photo',
        afterState: { fallbackUsed, faceShape: photoDoc.analysisResult.faceShape },
      });

      return res.status(201).json({
        photoId: photoDoc._id,
        fallbackUsed,
        aiErrorMessage,
        framingStatus: aiData?.framingStatus || 'fallback',
        framingMessage: aiData?.framingMessage || aiErrorMessage,
        faceShape: photoDoc.analysisResult.faceShape,
        confidence: photoDoc.analysisResult.confidence,
        ratios: aiData?.landmarks?.ratios || null,
        landmarks: photoDoc.analysisResult.landmarks,
        recommendations: mappedRecommendations,
        allHairstyles,
        retentionExpiresAt,
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Photo upload failed' });
    }
  }
);

// Snapchat-style hair removal + compositing endpoint
router.post('/try-on', requireRole('customer'), async (req, res) => {
  try {
    const { photoId, styleId, hairColor = 'natural', scale = 1.0, offsetX = 0, offsetY = 0, tilt = 0, faceRoi = null } = req.body;
    if (!photoId || !styleId) {
      return res.status(400).json({ error: 'photoId and styleId are required' });
    }

    const photo = await CustomerPhoto.findOne({
      _id: photoId,
      customerId: req.user._id,
      deletedAt: null,
    });
    if (!photo || !fs.existsSync(photo.storagePath)) {
      return res.status(404).json({ error: 'Stored photo not found or deleted' });
    }

    const buffer = fs.readFileSync(photo.storagePath);
    const formData = new FormData();
    formData.append('file', new Blob([buffer], { type: photo.mimeType }), 'portrait.jpg');
    formData.append('styleId', styleId);
    formData.append('hairColor', hairColor);
    formData.append('scale', String(scale));
    formData.append('offsetX', String(offsetX));
    formData.append('offsetY', String(offsetY));
    formData.append('tilt', String(tilt));
    if (faceRoi) {
      formData.append('faceRoi', typeof faceRoi === 'string' ? faceRoi : JSON.stringify(faceRoi));
    }

    const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001';
    const aiRes = await fetch(`${aiUrl}/try-on`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(20000),
    });
    const data = await aiRes.json().catch(() => ({}));
    if (!aiRes.ok) {
      return res.status(aiRes.status).json({ error: data.detail || 'Try-on rendering failed' });
    }
    return res.json(data);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Try-on rendering failed',
    });
  }
});

// Log anonymized customer hairstyle selection for future ranker retraining
router.post('/feedback', requireRole('customer'), async (req, res) => {
  try {
    const { faceShape, styleId } = req.body;
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'customer',
      entityType: 'RecommendationFeedback',
      entityId: styleId || 'unknown',
      action: 'select_recommended_hairstyle',
      afterState: { faceShape, styleId },
    });
    return res.json({ recorded: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to log feedback' });
  }
});

router.get('/my-photos', requireRole('customer'), async (req, res) => {
  try {
    const photos = await CustomerPhoto.find({
      customerId: req.user._id,
      deletedAt: null,
    }).sort({ createdAt: -1 });
    return res.json({ photos });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load photos' });
  }
});

router.get('/photos/:id/image', requireRole('customer'), async (req, res) => {
  try {
    const photo = await CustomerPhoto.findOne({
      _id: req.params.id,
      customerId: req.user._id,
      deletedAt: null,
    });
    if (!photo || !fs.existsSync(photo.storagePath)) {
      return res.status(404).json({ error: 'Photo not found or deleted' });
    }
    res.setHeader('Content-Type', photo.mimeType);
    return fs.createReadStream(photo.storagePath).pipe(res);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to read photo' });
  }
});

router.delete('/photos/:id', requireRole('customer'), async (req, res) => {
  try {
    const photo = await CustomerPhoto.findOne({
      _id: req.params.id,
      customerId: req.user._id,
      deletedAt: null,
    });
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    if (fs.existsSync(photo.storagePath)) {
      fs.unlinkSync(photo.storagePath);
    }
    photo.deletedAt = new Date();
    await photo.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'customer',
      entityType: 'CustomerPhoto',
      entityId: photo._id,
      action: 'delete_photo',
      afterState: { deletedAt: photo.deletedAt },
    });

    return res.json({ deleted: true, photoId: photo._id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete photo' });
  }
});

module.exports = router;
