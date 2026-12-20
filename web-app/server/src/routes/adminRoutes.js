const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const RosterAndLeave = require('../models/RosterAndLeave');
const ShopConfig = require('../models/ShopConfig');
const AuditLog = require('../models/AuditLog');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const CustomerPhoto = require('../models/CustomerPhoto');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

// FR-04: List and manage barber accounts
router.get('/barbers', async (req, res) => {
  try {
    const barbers = await User.find({ role: 'barber' }).sort({ name: 1 });
    return res.json({ barbers });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load staff' });
  }
});

router.post(
  '/barbers',
  [
    body('name').trim().isLength({ min: 2 }),
    body('email').isEmail().normalizeEmail(),
    body('phone').trim().isLength({ min: 7 }),
    body('password').isLength({ min: 6 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    try {
      const { name, email, phone, password, barberProfile } = req.body;
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(409).json({ error: 'Email already registered' });
      }
      const passwordHash = await User.hashPassword(password);
      const barber = await User.create({
        name,
        email,
        phone,
        passwordHash,
        role: 'barber',
        barberProfile: barberProfile || {},
      });

      await recordAudit({
        actorId: req.user._id,
        actorRole: 'admin',
        entityType: 'User',
        entityId: barber._id,
        action: 'create_barber',
        afterState: { name, email, role: 'barber' },
      });

      return res.status(201).json({ barber });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to create barber account' });
    }
  }
);

router.patch('/barbers/:id', async (req, res) => {
  try {
    const barber = await User.findOne({ _id: req.params.id, role: 'barber' });
    if (!barber) {
      return res.status(404).json({ error: 'Barber not found' });
    }
    const beforeState = barber.toObject();
    if (typeof req.body.isActive === 'boolean') barber.isActive = req.body.isActive;
    if (req.body.name) barber.name = req.body.name;
    if (req.body.phone) barber.phone = req.body.phone;
    if (req.body.barberProfile) {
      barber.barberProfile = { ...barber.barberProfile.toObject(), ...req.body.barberProfile };
    }
    await barber.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'User',
      entityId: barber._id,
      action: 'update_barber',
      beforeState,
      afterState: barber.toObject(),
    });

    return res.json({ barber });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// FR-38: Manage rosters, breaks, and leave
router.get('/rosters', async (req, res) => {
  try {
    const filter = req.query.barberId ? { barberId: req.query.barberId } : {};
    const rosters = await RosterAndLeave.find(filter).populate('barberId', 'name');
    return res.json({ rosters });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load rosters' });
  }
});

router.post('/rosters', async (req, res) => {
  try {
    const roster = await RosterAndLeave.create(req.body);
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'RosterAndLeave',
      entityId: roster._id,
      action: 'upsert_roster',
      afterState: roster.toObject(),
    });
    return res.status(201).json({ roster });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.patch('/shop-config', async (req, res) => {
  try {
    let config = await ShopConfig.findOne();
    if (!config) config = await ShopConfig.create({});
    const beforeState = config.toObject();
    Object.assign(config, req.body);
    await config.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'ShopConfig',
      entityId: config._id,
      action: 'update_shop_config',
      beforeState,
      afterState: config.toObject(),
    });
    return res.json({ config });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.get('/audit-logs', async (req, res) => {
  try {
    const logs = await AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actorId', 'name email role');
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// FR-36, FR-39: Shop operations summary, users, bookings, AI usage & separated cash/online reconciliation
router.get('/reports/summary', async (req, res) => {
  try {
    const [appointments, payments, registeredUsers, aiUsages] = await Promise.all([
      Appointment.find()
        .sort({ startAt: -1 })
        .populate('barberId', 'name')
        .populate('customerId', 'name email phone'),
      Payment.find()
        .sort({ createdAt: -1 })
        .populate('appointmentId', 'bookingRef startAt status')
        .populate('collectedBy', 'name'),
      User.find()
        .sort({ createdAt: -1 })
        .select('name email phone role isActive createdAt'),
      CustomerPhoto.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('customerId', 'name email phone'),
    ]);

    const paymentByAppt = new Map(payments.map((p) => [String(p.appointmentId?._id || p.appointmentId), p]));
    const bookings = appointments.map((a) => ({
      ...a.toObject(),
      payment: paymentByAppt.get(String(a._id)) || null,
    }));

    const completedWithTimes = appointments.filter(
      (a) => a.status === 'completed' && a.actualStartedAt && a.actualCompletedAt
    );
    const avgActualMinutes =
      completedWithTimes.length > 0
        ? Math.round(
            completedWithTimes.reduce(
              (sum, a) => sum + (a.actualCompletedAt - a.actualStartedAt) / 60000,
              0
            ) / completedWithTimes.length
          )
        : 0;

    const serviceMixMap = {};
    for (const appt of appointments) {
      if (appt.status === 'cancelled') continue;
      for (const svc of appt.selectedServices) {
        serviceMixMap[svc.name] = (serviceMixMap[svc.name] || 0) + 1;
      }
    }

    const cashPayments = payments.filter((p) => p.method === 'cash');
    const onlinePayments = payments.filter((p) => p.method === 'online');

    const cashCollected = cashPayments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + p.amount, 0);
    const cashDue = cashPayments
      .filter((p) => p.status === 'cash_due')
      .reduce((s, p) => s + p.amount, 0);
    const onlinePaid = onlinePayments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + p.amount, 0);
    const onlinePending = onlinePayments
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0);

    return res.json({
      kpis: {
        totalBookings: appointments.length,
        totalUsers: registeredUsers.length,
        totalAiUsages: aiUsages.length,
        completedCount: appointments.filter((a) => a.status === 'completed').length,
        avgActualMinutes,
        cashCollected,
        cashDue,
        onlinePaid,
        onlinePending,
      },
      serviceMix: Object.entries(serviceMixMap).map(([name, count]) => ({ name, count })),
      bookings,
      registeredUsers,
      aiUsages,
      cashPayments,
      onlinePayments,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate summary report' });
  }
});

// FR-36: Admin updates payment status (paid / pending / cash_due) for Cash or Online
router.patch('/payments/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['paid', 'pending', 'cash_due'].includes(status)) {
      return res.status(400).json({ error: 'Invalid payment status' });
    }
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });

    const beforeStatus = payment.status;
    payment.status = status;
    if (status === 'paid') {
      payment.collectedBy = req.user._id;
      payment.paidAt = new Date();
    } else {
      payment.paidAt = null;
    }
    await payment.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'Payment',
      entityId: payment._id,
      action: 'admin_update_payment_status',
      beforeState: { status: beforeStatus },
      afterState: { status: payment.status, paidAt: payment.paidAt },
    });

    return res.json({ payment });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update payment status' });
  }
});

// Remove a registered user
router.delete('/users/:id', async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ error: 'Cannot delete your own admin account' });
    }
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }
    await CustomerPhoto.deleteMany({ customerId: target._id });
    await User.findByIdAndDelete(target._id);

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'User',
      entityId: target._id,
      action: 'delete_user',
      beforeState: { name: target.name, email: target.email, role: target.role },
    });

    return res.json({ deleted: true, id: target._id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to remove user' });
  }
});

// FR-36: Admin confirms cash payment receipt
router.patch('/payments/:id/confirm-cash', async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    if (payment.status === 'paid') return res.json({ payment });

    const beforeStatus = payment.status;
    payment.method = 'cash';
    payment.provider = 'cash_desk';
    payment.status = 'paid';
    payment.collectedBy = req.user._id;
    payment.paidAt = new Date();
    await payment.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      entityType: 'Payment',
      entityId: payment._id,
      action: 'admin_confirm_cash',
      beforeState: { status: beforeStatus },
      afterState: { status: 'paid', paidAt: payment.paidAt },
    });

    return res.json({ payment });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to confirm cash payment' });
  }
});

// FR-43: Privacy-limited aggregate booking & payment CSV export
router.get('/reports/export-csv', async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .sort({ startAt: -1 })
      .populate('barberId', 'name');
    const payments = await Payment.find();
    const paymentMap = new Map(payments.map((p) => [String(p.appointmentId), p]));

    const header = [
      'BookingRef',
      'Date',
      'Barber',
      'Status',
      'AllocatedMinutes',
      'Amount',
      'PaymentMethod',
      'PaymentStatus',
      'PaymentMode',
      'ProviderReference',
    ].join(',');

    const rows = appointments.map((a) => {
      const p = paymentMap.get(String(a._id));
      return [
        a.bookingRef,
        a.startAt.toISOString(),
        `"${(a.barberId?.name || 'Barber').replace(/"/g, '""')}"`,
        a.status,
        a.allocatedMinutes,
        a.totalPriceSnapshot.toFixed(2),
        p?.method || 'cash',
        p?.status || 'cash_due',
        p?.mode || 'sandbox',
        p?.providerReference || '',
      ].join(',');
    });

    const csv = [header, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="smart-barber-report.csv"');
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ error: 'CSV export failed' });
  }
});

module.exports = router;
