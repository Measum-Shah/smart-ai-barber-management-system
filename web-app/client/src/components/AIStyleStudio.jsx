import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Upload,
  ShieldCheck,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  SlidersHorizontal,
  ZoomIn,
  RotateCw,
  Search,
  Loader2,
  ScanFace,
  PenTool,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const HAIR_COLORS = [
  { id: 'natural', label: 'Natural Match', swatch: '#2C221E' },
  { id: 'jet_black', label: 'Jet Black', swatch: '#121214' },
  { id: 'dark_espresso', label: 'Dark Espresso', swatch: '#3B2820' },
  { id: 'chestnut_brown', label: 'Chestnut Brown', swatch: '#6B4226' },
  { id: 'ash_blonde', label: 'Ash Blonde', swatch: '#C9B38C' },
  { id: 'platinum_silver', label: 'Platinum Silver', swatch: '#CBD5E1' },
  { id: 'burgundy', label: 'Burgundy', swatch: '#6D1D3A' },
  { id: 'copper_auburn', label: 'Copper Auburn', swatch: '#9A4829' },
];

export default function AIStyleStudio({ onApplyStyle }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [compositeUrl, setCompositeUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [faceRoi, setFaceRoi] = useState(null);
  const [cropMode, setCropMode] = useState(false);
  const [cropClosed, setCropClosed] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [activeStyle, setActiveStyle] = useState(null);
  const [viewMode, setViewMode] = useState('recommended'); // 'recommended' | 'all'
  const [lengthFilter, setLengthFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState('');
  const [progress, setProgress] = useState(0);
  const [tryOnLoading, setTryOnLoading] = useState(false);
  const [error, setError] = useState('');

  // Fine-tune adjustments for server-side compositing
  const [scale, setScale] = useState(1.0);
  const [offsetY, setOffsetY] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [hairColor, setHairColor] = useState('natural');
  const [framingLive, setFramingLive] = useState({
    centered: false,
    message: 'Center your face inside the oval',
  });

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cropCanvasRef = useRef(null);
  const cropPointsRef = useRef([]);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!cameraActive) return undefined;
    const timer = setInterval(() => {
      if (!videoRef.current || !videoRef.current.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 240;
      c.getContext('2d').drawImage(videoRef.current, 0, 0, 320, 240);
      c.toBlob(
        async (blob) => {
          if (!blob) return;
          try {
            const fd = new FormData();
            fd.append('photo', blob, 'frame.jpg');
            const res = await api.post('/ai/check-framing', fd);
            setFramingLive({
              centered: Boolean(res.data.centered),
              message: res.data.message || 'Align face in the center',
            });
          } catch {
            // ignore transient check failures
          }
        },
        'image/jpeg',
        0.6
      );
    }, 650);
    return () => clearInterval(timer);
  }, [cameraActive]);

  async function startCamera() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      setError('Camera access was denied or unavailable. You can upload a JPEG/PNG photo instead.');
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function captureFromCamera() {
    if (!videoRef.current || !videoRef.current.videoWidth) {
      setError('Camera stream is still initializing. Wait a second and try capturing again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setError('Could not capture image from camera. Please try again or upload a file.');
          return;
        }
        stopCamera();
        await uploadAndAnalyze(new File([blob], 'selfie.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92
    );
  }

  async function runTryOn(
    photoId,
    style,
    customScale = scale,
    customOffsetY = offsetY,
    customTilt = tilt,
    customColor = hairColor,
    customRoi = faceRoi
  ) {
    if (!user) {
      navigate('/auth', { state: { toast: 'You must have to log in first.' } });
      return;
    }
    if (!photoId || !style?.styleId) return;
    setTryOnLoading(true);
    setActiveStyle(style);
    try {
      const res = await api.post('/ai/try-on', {
        photoId,
        styleId: style.styleId,
        hairColor: customColor,
        scale: customScale,
        offsetY: customOffsetY,
        tilt: customTilt,
        faceRoi: customRoi || null,
      });
      if (res.data.compositeDataUrl) {
        setCompositeUrl(res.data.compositeDataUrl);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not render hair-replacement try-on.');
    } finally {
      setTryOnLoading(false);
    }
  }

  function drawCropOverlay(closed = false) {
    const canvas = cropCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const pts = cropPointsRef.current;
    if (pts.length === 0) return;

    ctx.save();
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = closed ? '#22C55E' : '#C59B27';
    ctx.fillStyle = closed ? 'rgba(34, 197, 94, 0.14)' : 'rgba(197, 155, 39, 0.08)';

    ctx.beginPath();
    ctx.moveTo(pts[0].x * w, pts[0].y * h);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i].x * w, pts[i].y * h);
    }
    if (closed) {
      ctx.closePath();
      ctx.fill();
    }
    ctx.stroke();

    // Starting anchor dot so user sees where to close the border
    ctx.beginPath();
    ctx.arc(pts[0].x * w, pts[0].y * h, 6, 0, Math.PI * 2);
    ctx.fillStyle = closed ? '#22C55E' : '#F59E0B';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();
  }

  function finalizeFreehandBorder() {
    const pts = cropPointsRef.current;
    if (pts.length < 8) return;
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw < 0.04 || bh < 0.04) {
      setError('Drawn face border is too small. Draw a slightly larger loop around the face.');
      cropPointsRef.current = [];
      drawCropOverlay(false);
      return;
    }
    const padX = bw * 0.08;
    const padY = bh * 0.08;
    const rx = Math.max(0, minX - padX);
    const ry = Math.max(0, minY - padY);
    const rw = Math.min(1 - rx, bw + padX * 2);
    const rh = Math.min(1 - ry, bh + padY * 2);

    isDrawingRef.current = false;
    setCropClosed(true);
    setFaceRoi({ x: rx, y: ry, width: rw, height: rh });
    setError('');
    drawCropOverlay(true);
  }

  function getNormPoint(e) {
    const canvas = cropCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  }

  function handleCropPointerDown(e) {
    if (!cropMode || e.button !== 0) return;
    const canvas = cropCanvasRef.current;
    if (canvas) {
      canvas.width = canvas.clientWidth || 384;
      canvas.height = canvas.clientHeight || 512;
      canvas.setPointerCapture?.(e.pointerId);
    }
    isDrawingRef.current = true;
    setCropClosed(false);
    setFaceRoi(null);
    cropPointsRef.current = [getNormPoint(e)];
    drawCropOverlay(false);
  }

  function handleCropPointerMove(e) {
    if (!cropMode || !isDrawingRef.current || cropClosed) return;
    const pt = getNormPoint(e);
    const pts = cropPointsRef.current;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.008) {
      pts.push(pt);
    }
    if (pts.length >= 12) {
      const start = pts[0];
      if (Math.hypot(pt.x - start.x, pt.y - start.y) < 0.055) {
        finalizeFreehandBorder();
        return;
      }
    }
    drawCropOverlay(false);
  }

  function handleCropPointerUp() {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = cropPointsRef.current;
    if (pts.length >= 12) {
      const start = pts[0];
      const end = pts[pts.length - 1];
      if (Math.hypot(end.x - start.x, end.y - start.y) < 0.14) {
        finalizeFreehandBorder();
      }
    }
  }

  function startCropMode() {
    setCropMode(true);
    setCropClosed(false);
    setFaceRoi(null);
    setCompositeUrl('');
    cropPointsRef.current = [];
    isDrawingRef.current = false;
    setError('');
    setTimeout(() => drawCropOverlay(false), 0);
  }

  async function uploadAndAnalyze(file, customRoi = null) {
    if (!consentGiven) {
      setError('Please opt in to the photo consent notice before uploading.');
      return;
    }

    if (!user) {
      const guestUses = Number(localStorage.getItem('sb_guest_ai_uses') || '0');
      if (guestUses >= 2) {
        navigate('/auth', {
          state: { toast: 'You must have to log in first.' },
        });
        return;
      }
    }

    setSelectedFile(file);
    setFaceRoi(customRoi);
    setCropMode(false);
    setError('');
    setLoading(true);
    setProgress(10);
    setLoadingStage(
      customRoi ? 'Tracking & analyzing cropped face region...' : 'Uploading photo & auto-tracking face...'
    );
    setCompositeUrl('');
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);

    const progressTimer = setInterval(() => {
      setProgress((prev) => (prev < 90 ? prev + 8 : prev));
    }, 350);
    const t1 = setTimeout(() => {
      setProgress((p) => Math.max(p, 45));
      setLoadingStage('Extracting 468 facial landmarks & classifying face shape...');
    }, 700);
    const t2 = setTimeout(() => {
      setProgress((p) => Math.max(p, 75));
      setLoadingStage('Ranking 32+ hairstyles for your facial proportions...');
    }, 1500);

    try {
      const formData = new FormData();
      formData.append('consentGiven', 'true');
      formData.append('photo', file);
      if (customRoi) {
        formData.append('faceRoi', JSON.stringify(customRoi));
      }

      const endpoint = user ? '/ai/analyze-photo' : '/ai/public-analyze-photo';
      const res = await api.post(endpoint, formData, {
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(35, Math.round((evt.loaded / evt.total) * 35));
            setProgress((p) => Math.max(p, pct));
          }
        },
      });
      setProgress(92);
      setAnalysis(res.data);

      if (!user) {
        const guestUses = Number(localStorage.getItem('sb_guest_ai_uses') || '0');
        localStorage.setItem('sb_guest_ai_uses', String(guestUses + 1));
      } else {
        const topStyle = res.data.recommendations?.[0];
        if (topStyle && !res.data.fallbackUsed) {
          setLoadingStage('Removing original hair & fitting top recommended hairstyle...');
          await runTryOn(res.data.photoId, topStyle, 1.0, 0, 0, hairColor, customRoi);
        }
      }
      setProgress(100);
    } catch (err) {
      setAnalysis(null);
      setError(
        err.response?.data?.error ||
          err.message ||
          'Could not analyze image. Ensure the backend server (port 5000) is running.'
      );
    } finally {
      clearInterval(progressTimer);
      clearTimeout(t1);
      clearTimeout(t2);
      setLoading(false);
      setLoadingStage('');
    }
  }

  async function handleDeletePhoto() {
    if (!analysis?.photoId) return;
    try {
      await api.delete(`/ai/photos/${analysis.photoId}`);
      setPreviewUrl('');
      setCompositeUrl('');
      setAnalysis(null);
      setActiveStyle(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete photo.');
    }
  }

  async function handleSelectForBooking(style) {
    if (!user) {
      navigate('/auth', { state: { toast: 'You must have to log in first.' } });
      return;
    }
    if (analysis?.faceShape && style?.styleId) {
      api.post('/ai/feedback', { faceShape: analysis.faceShape, styleId: style.styleId }).catch(() => {});
    }
    if (onApplyStyle) {
      onApplyStyle({
        serviceId: style.serviceId,
        faceShape: analysis?.faceShape || 'unknown',
        photoId: analysis?.photoId || null,
        fallbackUsed: Boolean(analysis?.fallbackUsed),
        selectedTemplateKey: style.styleId,
      });
    } else {
      navigate('/services', { state: { preselectedServiceId: style.serviceId } });
    }
  }

  const displayedStyles = (() => {
    if (!analysis) return [];
    const base = viewMode === 'recommended' ? analysis.recommendations || [] : analysis.allHairstyles || [];
    return base.filter((s) => {
      if (lengthFilter !== 'all' && s.length !== lengthFilter) return false;
      if (searchQuery && !s.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  })();

  return (
    <div className="space-y-4">
      {(loading || tryOnLoading) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 w-80 bg-obsidian text-white border border-brass rounded-2xl shadow-2xl p-4 space-y-2.5"
        >
          <div className="flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-brass animate-spin shrink-0" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-brass">
                  {loading ? 'Analyzing Portrait' : 'Fitting Hairstyle'}
                </p>
                {loading && (
                  <span className="font-mono text-xs font-bold text-brass">{progress}%</span>
                )}
              </div>
              <p className="text-xs text-gray-200 mt-0.5">
                {loading
                  ? loadingStage || 'Analyzing portrait...'
                  : 'Removing original hair and fitting selected style...'}
              </p>
            </div>
          </div>
          {loading && (
            <div className="w-full h-2 rounded-full bg-slate-steel overflow-hidden">
              <div
                className="h-full bg-brass transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      )}
      <div className="grid lg:grid-cols-12 gap-6">
      {/* Left Column: Consent, Capture, ML Recommendations & 32+ Catalog */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-navy shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-obsidian">
                Photo Consent & Privacy Notice
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                Your photo is used solely for face-shape classification, hair segmentation removal,
                and illustrative hairstyle compositing. Photos are stored privately and can be
                deleted anytime.
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-xs font-semibold text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="w-4 h-4 accent-brass"
            />
            I opt in to front-facing photo analysis and understand I can book manually without a
            photo.
          </label>
        </div>

        <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
          <h3 className="font-display text-lg font-bold">Capture or Upload Front-Facing Selfie</h3>
          <p className="text-xs text-muted">
            Guidance: hold camera at approximately 40-60 cm (arm&apos;s length) in bright, even
            lighting with one visible face. This framing guide is visual only and does not measure
            exact physical centimetres.
          </p>

          <div className="flex flex-wrap gap-2.5">
            {!cameraActive ? (
              <button
                type="button"
                disabled={!consentGiven || loading}
                onClick={startCamera}
                className="px-4 py-2.5 rounded-lg bg-obsidian text-brass text-xs font-semibold flex items-center gap-2 disabled:opacity-40"
              >
                <Camera className="w-4 h-4" />
                Open Camera Guide
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="px-4 py-2.5 rounded-lg bg-brass text-obsidian text-xs font-semibold"
                >
                  Capture Selfie
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold"
                >
                  Close Camera
                </button>
              </>
            )}

            <label
              className={`px-4 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold flex items-center gap-2 ${
                consentGiven ? 'cursor-pointer hover:border-brass' : 'opacity-40 pointer-events-none'
              }`}
            >
              <Upload className="w-4 h-4" />
              Upload JPEG / PNG
              <input
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                disabled={!consentGiven || loading}
                onChange={(e) => {
                  if (e.target.files?.[0]) uploadAndAnalyze(e.target.files[0]);
                }}
              />
            </label>

            {selectedFile && !cameraActive && (
              <>
                <button
                  type="button"
                  disabled={!consentGiven || loading}
                  onClick={() => uploadAndAnalyze(selectedFile, null)}
                  className="px-4 py-2.5 rounded-lg bg-obsidian text-brass text-xs font-semibold flex items-center gap-2 disabled:opacity-40"
                >
                  <ScanFace className="w-4 h-4" />
                  Auto-Track Face
                </button>
                <button
                  type="button"
                  disabled={!consentGiven || loading}
                  onClick={startCropMode}
                  className={`px-4 py-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 disabled:opacity-40 ${
                    cropMode
                      ? 'border-brass bg-brass/10 text-obsidian'
                      : 'border-gray-300 hover:border-brass'
                  }`}
                >
                  <PenTool className="w-4 h-4" />
                  Draw Face Border
                </button>
              </>
            )}
          </div>

          {cameraActive && (
            <div className="relative w-full max-w-sm mx-auto aspect-[3/4] rounded-xl overflow-hidden bg-black">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <svg viewBox="0 0 300 400" className="absolute inset-0 w-full h-full pointer-events-none">
                <ellipse
                  cx="150"
                  cy="195"
                  rx="88"
                  ry="120"
                  fill="none"
                  stroke={framingLive.centered ? '#22C55E' : '#C59B27'}
                  strokeWidth="3.5"
                  strokeDasharray="8 6"
                />
              </svg>
              <div
                className={`absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shadow ${
                  framingLive.centered
                    ? 'bg-emerald text-white'
                    : 'bg-obsidian/85 text-brass border border-brass/40'
                }`}
              >
                {framingLive.message}
              </div>
            </div>
          )}

          {loading && (
            <div className="p-4 rounded-xl bg-obsidian text-white space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-brass animate-spin shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-brass">Analyzing Portrait</p>
                    <p className="text-xs text-gray-300 mt-0.5">
                      {loadingStage || 'Processing image...'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-brass">{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-steel overflow-hidden">
                <div
                  className="h-full bg-brass transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-oxblood text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* ML Recommendations & 32+ Catalog */}
        {analysis && (
          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] uppercase tracking-wider font-semibold text-brass-hover">
                  ML Face Shape Prediction ({Math.round((analysis.confidence || 0.75) * 100)}% conf.)
                </span>
                <h3 className="font-display text-xl font-bold capitalize">
                  {analysis.fallbackUsed ? 'Manual Catalog Fallback' : `${analysis.faceShape} Face Shape`}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleDeletePhoto}
                className="px-3 py-1.5 rounded-lg border border-red-200 text-oxblood hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Photo
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-canvas border border-gray-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald shrink-0" />
              <span>{analysis.framingMessage}</span>
            </div>

            {analysis.ratios && (
              <div className="p-3.5 rounded-xl bg-canvas border border-gray-200 space-y-2">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-muted block">
                  Why This Face Shape Was Predicted (Measured Facial Parameters)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="p-2 rounded bg-white border border-gray-200">
                    <span className="text-[10px] text-muted block">Length/Width</span>
                    <span className="font-bold text-obsidian">{analysis.ratios.lengthToWidth}</span>
                  </div>
                  <div className="p-2 rounded bg-white border border-gray-200">
                    <span className="text-[10px] text-muted block">Forehead/Jaw</span>
                    <span className="font-bold text-obsidian">{analysis.ratios.foreheadToJaw}</span>
                  </div>
                  <div className="p-2 rounded bg-white border border-gray-200">
                    <span className="text-[10px] text-muted block">Cheek/Jaw</span>
                    <span className="font-bold text-obsidian">{analysis.ratios.cheekToJaw}</span>
                  </div>
                  <div className="p-2 rounded bg-white border border-gray-200">
                    <span className="text-[10px] text-muted block">Chin Taper</span>
                    <span className="font-bold text-obsidian">{analysis.ratios.chinToJaw}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Hair Color Selector for Try-On */}
            <div className="p-3.5 rounded-xl bg-canvas border border-gray-200 space-y-2">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-muted block">
                Select Hair Color for Try-On
              </span>
              <div className="flex flex-wrap gap-2">
                {HAIR_COLORS.map((c) => {
                  const selected = hairColor === c.id;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => {
                        setHairColor(c.id);
                        const styleToRender = activeStyle || analysis?.recommendations?.[0];
                        if (styleToRender && analysis?.photoId && user) {
                          runTryOn(analysis.photoId, styleToRender, scale, offsetY, tilt, c.id);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'border-obsidian bg-obsidian text-brass font-semibold'
                          : 'border-gray-200 bg-white text-ink hover:border-brass'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 inline-block"
                        style={{ backgroundColor: c.swatch }}
                      />
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('recommended')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    viewMode === 'recommended' ? 'bg-obsidian text-brass' : 'bg-canvas border border-gray-200'
                  }`}
                >
                  Top Matches ({(analysis.recommendations || []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    viewMode === 'all' ? 'bg-obsidian text-brass' : 'bg-canvas border border-gray-200'
                  }`}
                >
                  All Hairstyles ({(analysis.allHairstyles || []).length})
                </button>
              </div>

              <div className="flex gap-2">
                <select
                  value={lengthFilter}
                  onChange={(e) => setLengthFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                >
                  <option value="all">All Lengths</option>
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search style..."
                    className="pl-7 pr-2.5 py-1.5 rounded-lg border border-gray-300 text-xs w-32 sm:w-40"
                  />
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {displayedStyles.map((rec) => {
                const isActive = activeStyle?.styleId === rec.styleId;
                return (
                  <div
                    key={rec.styleId}
                    className={`p-3.5 rounded-xl border space-y-2 transition-all ${
                      isActive ? 'border-brass bg-brass/10' : 'border-gray-200 bg-canvas'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-sm text-obsidian flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-brass shrink-0" />
                        {rec.name}
                      </span>
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald/15 text-emerald shrink-0">
                        {rec.matchScore}% match
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-muted uppercase">
                      {rec.length} | {rec.maintenance} maint. | ${rec.price}
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                      {rec.idealAspectRatio && (
                        <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-ink">
                          Target L/W: {rec.idealAspectRatio}
                        </span>
                      )}
                      {rec.idealJawRatio && (
                        <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-ink">
                          Target Jaw: {rec.idealJawRatio}
                        </span>
                      )}
                      {rec.hairTexture?.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-ink">
                          {rec.hairTexture.join('/')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted leading-snug">{rec.reason}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={tryOnLoading}
                        onClick={() => runTryOn(analysis.photoId, rec)}
                        className="px-2.5 py-1 rounded border border-gray-300 bg-white text-xs font-semibold hover:border-brass"
                      >
                        Try On Head
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectForBooking(rec)}
                        className="px-2.5 py-1 rounded bg-obsidian text-brass text-xs font-semibold"
                      >
                        Book Style
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Hair-Removed Virtual Try-On Result */}
      <div className="lg:col-span-5">
        <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4 sticky top-24">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Virtual Hair Replacement Preview</h3>
            {tryOnLoading && (
              <span className="text-xs font-mono text-navy">Rendering...</span>
            )}
          </div>

          {cropMode && previewUrl ? (
            <div className="space-y-3">
              <div className="relative w-full max-w-sm mx-auto rounded-xl overflow-hidden bg-obsidian border-2 border-brass">
                <img
                  src={previewUrl}
                  alt="Draw face border"
                  className="w-full h-auto block select-none pointer-events-none"
                />
                <canvas
                  ref={cropCanvasRef}
                  onPointerDown={handleCropPointerDown}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={handleCropPointerUp}
                  className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
                />
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-gray-200 space-y-2.5">
                <p className="text-xs font-medium text-obsidian">
                  {cropClosed && faceRoi
                    ? 'Border completed! Click Next to track and analyze this face.'
                    : 'Hold left mouse button and draw around the face back to the starting dot.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={startCropMode}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Redraw
                  </button>
                  {cropClosed && faceRoi && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => uploadAndAnalyze(selectedFile, faceRoi)}
                      className="px-4 py-1.5 rounded-lg bg-emerald text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      Next: Track & Analyze Face
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="relative w-full max-w-sm mx-auto aspect-[3/4] rounded-xl overflow-hidden bg-obsidian border border-gray-300 flex items-center justify-center">
              {compositeUrl ? (
                <img
                  src={compositeUrl}
                  alt="Hair-removed virtual hairstyle preview"
                  className="w-full h-full object-cover"
                />
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded portrait"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs text-gray-400 px-6 text-center">
                  Upload or capture a portrait and select any of the 32+ styles to preview hair
                  replacement.
                </span>
              )}
              {(loading || tryOnLoading) && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <Loader2 className="w-8 h-8 text-brass animate-spin" />
                  <p className="text-xs font-semibold text-white">
                    {loading
                      ? loadingStage || 'Analyzing face & hairstyles...'
                      : 'Removing original hair & fitting hairstyle...'}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeStyle && (
            <div className="bg-canvas rounded-xl border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-obsidian">Active: {activeStyle.name}</span>
                <button
                  type="button"
                  onClick={() => runTryOn(analysis?.photoId, activeStyle, scale, offsetY, tilt)}
                  disabled={tryOnLoading || !analysis?.photoId}
                  className="px-2.5 py-1 rounded bg-obsidian text-brass font-semibold"
                >
                  Apply Adjustments
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="flex items-center gap-1 text-muted">
                    <ZoomIn className="w-3 h-3" /> Scale ({scale.toFixed(2)})
                  </span>
                  <input
                    type="range"
                    min="0.75"
                    max="1.35"
                    step="0.05"
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="w-full accent-brass"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex items-center gap-1 text-muted">
                    <SlidersHorizontal className="w-3 h-3" /> Height ({offsetY}%)
                  </span>
                  <input
                    type="range"
                    min="-15"
                    max="15"
                    step="1"
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-brass"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex items-center gap-1 text-muted">
                    <RotateCw className="w-3 h-3" /> Tilt ({tilt} deg)
                  </span>
                  <input
                    type="range"
                    min="-15"
                    max="15"
                    step="1"
                    value={tilt}
                    onChange={(e) => setTilt(Number(e.target.value))}
                    className="w-full accent-brass"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-amber/10 border border-amber/30 text-[11px] text-amber">
            Illustrative hairstyle preview; actual results may differ.
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
