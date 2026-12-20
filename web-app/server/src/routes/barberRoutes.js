const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const RosterAndLeave = require('../models/RosterAndLeave');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');
const {
  calculateServiceAllocation,
  isIntervalAvailable,
  runWithOptionalTransaction,
} = require('../services/scheduler');
const { getBarberQueueStatus } = require('../services/queueEstimator');

const router = express.Router();

router.use(authenticate, requireRole('barber', 'admin'));

function toLocalDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// FR-37: Barber sees only their assigned appointments
router.get('/queue', async (req, res) => {
  try {
    const barberId = req.user.role === 'admin' && req.query.barberId ? req.query.barberId : req.user._id;
    const dateParam = req.query.date || toLocalDateString(new Date());
    const [y, m, d] = dateParam.split('-').map(Number);
    const startOfDay = new Date(y, m - 1, d, 0, 0, 0);
    const endOfDay = new Date(y, m - 1, d, 23, 59, 59);

    const appointments = await Appointment.find({
      barberId,
      startAt: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'cancelled' },
    })
      .sort({ startAt: 1 })
      .populate('customerId', 'name phone');

    const apptIds = appointments.map((a) => a._id);
    const payments = await Payment.find({ appointmentId: { $in: apptIds } });
    const paymentByAppt = new Map(payments.map((p) => [String(p.appointmentId), p]));
    const queueStatus = await getBarberQueueStatus(barberId);

    const enriched = appointments.map((a) => ({
      ...a.toObject(),
      payment: paymentByAppt.get(String(a._id)) || null,
    }));

    return res.json({ appointments: enriched, queueStatus });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load barber queue' });
  }
});

// FR-24, FR-25: Operational status transitions and actual start/end capture
router.patch('/appointments/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['checked_in', 'in_progress', 'completed', 'no_show'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid operational status transition' });
    }

    const filter =
      req.user.role === 'admin'
        ? { _id: req.params.id }
        : { _id: req.params.id, barberId: req.user._id };

    const appt = await Appointment.findOne(filter);
    if (!appt) return res.status(404).json({ error: 'Assigned appointment not found' });

    const before = { status: appt.status, actualStartedAt: appt.actualStartedAt, actualCompletedAt: appt.actualCompletedAt };
    appt.status = status;
    if (status === 'in_progress' && !appt.actualStartedAt) {
      appt.actualStartedAt = new Date();
    }
    if (status === 'completed') {
      if (!appt.actualStartedAt) appt.actualStartedAt = new Date();
      appt.actualCompletedAt = new Date();
    }
    await appt.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      entityType: 'Appointment',
      entityId: appt._id,
      action: `status_${status}`,
      beforeState: before,
      afterState: {
        status: appt.status,
        actualStartedAt: appt.actualStartedAt,
        actualCompletedAt: appt.actualCompletedAt,
      },
    });

    const queueStatus = await getBarberQueueStatus(appt.barberId);
    return res.json({ appointment: appt, queueStatus });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update appointment status' });
  }
});

// FR-27: Walk-in insertion into valid non-conflicting window
router.post(
  '/walk-in',
  [
    body('walkInCustomerName').trim().isLength({ min: 2 }),
    body('serviceIds').isArray({ min: 1 }),
    body('startAt').isISO8601(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    try {
      const barberId = req.user.role === 'admin' && req.body.barberId ? req.body.barberId : req.user._id;
      const { walkInCustomerName, serviceIds, startAt, notes = '' } = req.body;
      const allocation = await calculateServiceAllocation(serviceIds, barberId);
      const startDate = new Date(startAt);
      const plannedEndDate = new Date(startDate.getTime() + allocation.allocatedMinutes * 60000);
      const dateStr = toLocalDateString(startDate);

      const created = await runWithOptionalTransaction(async (session) => {
        const check = await isIntervalAvailable({
          barberId,
          dateStr,
          startAt: startDate,
          plannedEndAt: plannedEndDate,
          session,
        });
        if (!check.available) {
          const err = new Error(check.reason || 'Walk-in interval conflicts with existing schedule');
          err.status = 409;
          throw err;
        }

        const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
        const bookingRef = `WI-${dateStr.replace(/-/g, '')}-${rand}`;

        const [appointment] = session
          ? await Appointment.create(
              [
                {
                  bookingRef,
                  walkInCustomerName,
                  barberId,
                  selectedServices: allocation.snapshots,
                  totalPriceSnapshot: allocation.totalPrice,
                  serviceMinutes: allocation.serviceMinutes,
                  cleanupBufferMinutes: allocation.cleanupBufferMinutes,
                  allocatedMinutes: allocation.allocatedMinutes,
                  startAt: startDate,
                  plannedEndAt: plannedEndDate,
                  status: 'checked_in',
                  isWalkIn: true,
                  notes,
                },
              ],
              { session }
            )
          : [
              await Appointment.create({
                bookingRef,
                walkInCustomerName,
                barberId,
                selectedServices: allocation.snapshots,
                totalPriceSnapshot: allocation.totalPrice,
                serviceMinutes: allocation.serviceMinutes,
                cleanupBufferMinutes: allocation.cleanupBufferMinutes,
                allocatedMinutes: allocation.allocatedMinutes,
                startAt: startDate,
                plannedEndAt: plannedEndDate,
                status: 'checked_in',
                isWalkIn: true,
                notes,
              }),
            ];

        const [payment] = session
          ? await Payment.create(
              [
                {
                  appointmentId: appointment._id,
                  method: 'cash',
                  status: 'cash_due',
                  amount: allocation.totalPrice,
                  mode: process.env.PAYMENT_MODE || 'sandbox',
                  provider: 'cash_desk',
                },
              ],
              { session }
            )
          : [
              await Payment.create({
                appointmentId: appointment._id,
                method: 'cash',
                status: 'cash_due',
                amount: allocation.totalPrice,
                mode: process.env.PAYMENT_MODE || 'sandbox',
                provider: 'cash_desk',
              }),
            ];

        await recordAudit({
          actorId: req.user._id,
          actorRole: req.user.role,
          entityType: 'Appointment',
          entityId: appointment._id,
          action: 'insert_walk_in',
          afterState: { bookingRef, walkInCustomerName, startAt: startDate, plannedEndAt: plannedEndDate },
          session,
        });

        return { appointment, payment };
      });

      return res.status(201).json(created);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

// FR-30: Delegated cash payment collection
router.patch('/appointments/:id/confirm-cash', async (req, res) => {
  try {
    if (req.user.role === 'barber' && !req.user.barberProfile?.canConfirmCash) {
      return res.status(403).json({ error: 'Cash confirmation is not delegated to this barber' });
    }

    const filter =
      req.user.role === 'admin'
        ? { _id: req.params.id }
        : { _id: req.params.id, barberId: req.user._id };

    const appt = await Appointment.findOne(filter);
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });

    const payment = await Payment.findOne({ appointmentId: appt._id });
    if (!payment) return res.status(404).json({ error: 'Payment record not found' });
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
      actorRole: req.user.role,
      entityType: 'Payment',
      entityId: payment._id,
      action: 'confirm_cash_payment',
      beforeState: { status: beforeStatus },
      afterState: { status: 'paid', collectedBy: req.user._id, paidAt: payment.paidAt },
    });

    return res.json({ payment });
  } catch (err) {
    return res.status(500).json({ error: 'Could not confirm cash receipt' });
  }
});

// Barber's own roster
router.get('/roster', async (req, res) => {
  try {
    const rosters = await RosterAndLeave.find({ barberId: req.user._id }).sort({ dayOfWeek: 1, specificDate: 1 });
    return res.json({ rosters });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load roster' });
  }
});

module.exports = router;
