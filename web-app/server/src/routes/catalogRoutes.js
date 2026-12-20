const express = require('express');
const { body, validationResult } = require('express-validator');
const Service = require('../models/Service');
const User = require('../models/User');
const ShopConfig = require('../models/ShopConfig');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');

const router = express.Router();

// FR-06: Public catalog of active services, add-ons, barbers, and shop settings
router.get('/services', async (req, res) => {
  try {
    const includeInactive = req.query.all === 'true';
    const filter = includeInactive ? {} : { isActive: true };
    const services = await Service.find(filter).sort({ isAddon: 1, category: 1, price: 1 });
    return res.json({ services });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load services catalog' });
  }
});

router.get('/barbers', async (req, res) => {
  try {
    const barbers = await User.find({ role: 'barber', isActive: true }).select(
      'name email phone barberProfile'
    );
    return res.json({ barbers });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load barbers' });
  }
});

router.get('/shop-config', async (req, res) => {
  try {
    let config = await ShopConfig.findOne();
    if (!config) {
      config = await ShopConfig.create({});
    }
    return res.json({ config });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load shop config' });
  }
});

// FR-15, FR-38: Admin create/update service
router.post(
  '/services',
  authenticate,
  requireRole('admin'),
  [
    body('name').trim().notEmpty(),
    body('slug').trim().notEmpty(),
    body('category').isIn(['haircut', 'fade', 'beard', 'shave', 'facial', 'combo', 'addon']),
    body('description').trim().notEmpty(),
    body('price').isFloat({ min: 0 }),
    body('baselineDurationMinutes').isInt({ min: 5 }),
    body('cleanupBufferMinutes').optional().isInt({ min: 0 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    try {
      const service = await Service.create(req.body);
      await recordAudit({
        actorId: req.user._id,
        actorRole: req.user.role,
        entityType: 'Service',
        entityId: service._id,
        action: 'create',
        afterState: service.toObject(),
      });
      return res.status(201).json({ service });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

router.patch('/services/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = await Service.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Service not found' });
    }
    const beforeState = existing.toObject();
    Object.assign(existing, req.body);
    await existing.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      entityType: 'Service',
      entityId: existing._id,
      action: 'update',
      beforeState,
      afterState: existing.toObject(),
    });
    return res.json({ service: existing });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Admin delete service
router.delete('/services/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = await Service.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Service not found' });
    }
    const beforeState = existing.toObject();
    await Service.deleteOne({ _id: existing._id });

    await recordAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      entityType: 'Service',
      entityId: existing._id,
      action: 'delete',
      beforeState,
    });
    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete service' });
  }
});

module.exports = router;
