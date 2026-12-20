const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');
const {
  calculateServiceAllocation,
  getEffectiveRoster,
  getAvailableSlots,
  isIntervalAvailable,
  runWithOptionalTransaction,
  parseShopDateTime,
  formatTimeHHMM,
} = require('../services/scheduler');
const { getBarberQueueStatus } = require('../services/queueEstimator');

const router = express.Router();

function generateBookingRef() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SB-${y}${m}${d}-${rand}`;
}

function toLocalDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Public half-hour Bookings Grid for a barber on a date
router.get('/grid', async (req, res) => {
  try {
    const { barberId, date } = req.query;
    if (!barberId || !date) {
      return res.status(400).json({ error: 'barberId and date (YYYY-MM-DD) are required' });
    }

    const roster = await getEffectiveRoster(barberId, String(date));
    const shiftStartStr = roster?.shiftStart || '08:00';
    const shiftEndStr = roster?.shiftEnd || '20:00';
    const shiftStart = parseShopDateTime(String(date), shiftStartStr);
    const shiftEnd = parseShopDateTime(String(date), shiftEndStr);

    if (roster?.isLeaveDay) {
      return res.json({ slots: [], isLeaveDay: true });
    }

    const existing = await Appointment.find({
      barberId,
      status: { $in: ['confirmed', 'checked_in', 'in_progress', 'completed'] },
      startAt: { $lt: shiftEnd },
      plannedEndAt: { $gt: shiftStart },
    }).select('startAt plannedEndAt status');

    const slots = [];
    const stepMs = 30 * 60000;
    for (let t = shiftStart.getTime(); t + stepMs <= shiftEnd.getTime(); t += stepMs) {
      const s = new Date(t);
      const e = new Date(t + stepMs);

      const isBreak = (roster?.breaks || []).some((b) => {
        const bs = parseShopDateTime(String(date), b.start);
        const be = parseShopDateTime(String(date), b.end);
        return s < be && e > bs;
      });

      const isBooked = existing.some((appt) => s < appt.plannedEndAt && e > appt.startAt);

      slots.push({
        startAt: s.toISOString(),
        endAt: e.toISOString(),
        startLabel: formatTimeHHMM(s),
        endLabel: formatTimeHHMM(e),
        label: `${formatTimeHHMM(s)} - ${formatTimeHHMM(e)}`,
        isBooked,
        isBreak,
      });
    }

    return res.json({ slots, isLeaveDay: false });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load bookings grid' });
  }
});

// FR-16, FR-17, FR-18: Query available slots and time/price breakdown
router.get('/availability', async (req, res) => {
  try {
    const { barberId, date, serviceIds } = req.query;
    if (!barberId || !date || !serviceIds) {
      return res.status(400).json({ error: 'barberId, date (YYYY-MM-DD), and serviceIds are required' });
    }

    const ids = String(serviceIds).split(',').filter(Boolean);
    const allocation = await calculateServiceAllocation(ids, barberId);
    const slots = await getAvailableSlots({
      barberId,
      dateStr: String(date),
      allocatedMinutes: allocation.allocatedMinutes,
      slotIncrementMinutes: allocation.slotIncrementMinutes,
    });
    const queueStatus = await getBarberQueueStatus(barberId);

    return res.json({
      allocation: {
        totalPrice: allocation.totalPrice,
        serviceMinutes: allocation.serviceMinutes,
        cleanupBufferMinutes: allocation.cleanupBufferMinutes,
        allocatedMinutes: allocation.allocatedMinutes,
        durationSource: allocation.durationSource,
        services: allocation.snapshots,
      },
      slots,
      queueStatus,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.use(authenticate);

// FR-19, FR-20, FR-28: Create transactional booking
router.post(
  '/',
  requireRole('customer'),
  [
    body('barberId').notEmpty(),
    body('serviceIds').isArray({ min: 1 }),
    body('startAt').isISO8601(),
    body('paymentMethod').optional().isIn(['cash', 'online']),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    try {
      const {
        barberId,
        serviceIds,
        startAt,
        requestedEndAt,
        paymentMethod = 'cash',
        contactPhone = '',
        notes = '',
        aiStyleContext,
      } = req.body;
      const startDate = new Date(startAt);
      if (startDate < new Date()) {
        return res.status(400).json({ error: 'Cannot book a slot in the past' });
      }

      const allocation = await calculateServiceAllocation(serviceIds, barberId);
      let effectiveAllocatedMinutes = allocation.allocatedMinutes;
      if (requestedEndAt) {
        const reqEnd = new Date(requestedEndAt);
        const diffMins = Math.round((reqEnd.getTime() - startDate.getTime()) / 60000);
        if (diffMins > effectiveAllocatedMinutes) {
          effectiveAllocatedMinutes = diffMins;
        }
      }
      const plannedEndDate = new Date(startDate.getTime() + effectiveAllocatedMinutes * 60000);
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
          const err = new Error(check.reason || 'Selected slot is no longer available');
          err.status = 409;
          throw err;
        }

        const bookingPayload = {
          bookingRef: generateBookingRef(),
          customerId: req.user._id,
          contactPhone: contactPhone || req.user.phone || '',
          barberId,
          selectedServices: allocation.snapshots,
          totalPriceSnapshot: allocation.totalPrice,
          serviceMinutes: allocation.serviceMinutes,
          cleanupBufferMinutes: allocation.cleanupBufferMinutes,
          allocatedMinutes: effectiveAllocatedMinutes,
          durationSource: allocation.durationSource,
          startAt: startDate,
          plannedEndAt: plannedEndDate,
          status: 'confirmed',
          notes,
          aiStyleContext: aiStyleContext || {},
        };

        const [appointment] = session
          ? await Appointment.create([bookingPayload], { session })
          : [await Appointment.create(bookingPayload)];

        const paymentPayload = {
          appointmentId: appointment._id,
          customerId: req.user._id,
          method: paymentMethod,
          status: paymentMethod === 'cash' ? 'cash_due' : 'pending',
          amount: allocation.totalPrice,
          mode: process.env.PAYMENT_MODE || 'sandbox',
          provider: paymentMethod === 'cash' ? 'cash_desk' : 'stripe',
        };

        const [payment] = session
          ? await Payment.create([paymentPayload], { session })
          : [await Payment.create(paymentPayload)];

        await recordAudit({
          actorId: req.user._id,
          actorRole: 'customer',
          entityType: 'Appointment',
          entityId: appointment._id,
          action: 'create_booking',
          afterState: {
            bookingRef: appointment.bookingRef,
            startAt: appointment.startAt,
            plannedEndAt: appointment.plannedEndAt,
            paymentMethod,
          },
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

// Customer's own appointments with payment & live wait info
router.get('/my', requireRole('customer'), async (req, res) => {
  try {
    const appointments = await Appointment.find({ customerId: req.user._id })
      .sort({ startAt: -1 })
      .populate('barberId', 'name barberProfile');

    const apptIds = appointments.map((a) => a._id);
    const payments = await Payment.find({ appointmentId: { $in: apptIds } });
    const paymentByAppt = new Map(payments.map((p) => [String(p.appointmentId), p]));

    const barberIds = [...new Set(appointments.map((a) => String(a.barberId?._id || a.barberId)))];
    const queueMap = new Map();
    await Promise.all(
      barberIds.map(async (bId) => {
        queueMap.set(bId, await getBarberQueueStatus(bId));
      })
    );

    const enriched = appointments.map((a) => {
      const bId = String(a.barberId?._id || a.barberId);
      return {
        ...a.toObject(),
        payment: paymentByAppt.get(String(a._id)) || null,
        queueStatus: queueMap.get(bId) || null,
      };
    });

    return res.json({ appointments: enriched });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load bookings' });
  }
});

// FR-23: Reschedule confirmed booking
router.patch(
  '/:id/reschedule',
  requireRole('customer'),
  [body('startAt').isISO8601()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Valid startAt ISO date is required' });
    }

    try {
      const appt = await Appointment.findOne({ _id: req.params.id, customerId: req.user._id });
      if (!appt) return res.status(404).json({ error: 'Appointment not found' });
      if (appt.status !== 'confirmed') {
        return res.status(400).json({ error: 'Only confirmed appointments can be rescheduled' });
      }

      const newStart = new Date(req.body.startAt);
      if (newStart < new Date()) {
        return res.status(400).json({ error: 'Cannot reschedule to a past time' });
      }
      const newEnd = new Date(newStart.getTime() + appt.allocatedMinutes * 60000);
      const dateStr = toLocalDateString(newStart);

      const updated = await runWithOptionalTransaction(async (session) => {
        const check = await isIntervalAvailable({
          barberId: appt.barberId,
          dateStr,
          startAt: newStart,
          plannedEndAt: newEnd,
          excludeAppointmentId: appt._id,
          session,
        });
        if (!check.available) {
          const err = new Error(check.reason || 'Requested slot is unavailable');
          err.status = 409;
          throw err;
        }

        const before = { startAt: appt.startAt, plannedEndAt: appt.plannedEndAt };
        appt.startAt = newStart;
        appt.plannedEndAt = newEnd;
        await appt.save({ session: session || undefined });

        await recordAudit({
          actorId: req.user._id,
          actorRole: 'customer',
          entityType: 'Appointment',
          entityId: appt._id,
          action: 'reschedule',
          beforeState: before,
          afterState: { startAt: newStart, plannedEndAt: newEnd },
          session,
        });

        return appt;
      });

      return res.json({ appointment: updated });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

// FR-23: Cancel confirmed booking
router.patch('/:id/cancel', requireRole('customer'), async (req, res) => {
  try {
    const appt = await Appointment.findOne({ _id: req.params.id, customerId: req.user._id });
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });
    if (appt.status !== 'confirmed') {
      return res.status(400).json({ error: 'Only confirmed appointments can be cancelled' });
    }

    const beforeStatus = appt.status;
    appt.status = 'cancelled';
    await appt.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'customer',
      entityType: 'Appointment',
      entityId: appt._id,
      action: 'cancel',
      beforeState: { status: beforeStatus },
      afterState: { status: 'cancelled' },
    });

    return res.json({ appointment: appt });
  } catch (err) {
    return res.status(500).json({ error: 'Cancellation failed' });
  }
});

// FR-21, FR-22: Revise hairstyle/services after booking without overlapping other bookings
router.patch(
  '/:id/revise-style',
  requireRole('customer'),
  [body('serviceIds').isArray({ min: 1 })],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'At least one service is required' });
    }

    try {
      const appt = await Appointment.findOne({ _id: req.params.id, customerId: req.user._id });
      if (!appt) return res.status(404).json({ error: 'Appointment not found' });
      if (appt.status !== 'confirmed') {
        return res.status(400).json({ error: 'Only confirmed appointments can be revised' });
      }

      const { serviceIds, confirmNewStartAt, aiStyleContext } = req.body;
      const allocation = await calculateServiceAllocation(serviceIds, appt.barberId);
      const targetStart = confirmNewStartAt ? new Date(confirmNewStartAt) : appt.startAt;
      const targetEnd = new Date(targetStart.getTime() + allocation.allocatedMinutes * 60000);
      const dateStr = toLocalDateString(targetStart);

      const result = await runWithOptionalTransaction(async (session) => {
        const check = await isIntervalAvailable({
          barberId: appt.barberId,
          dateStr,
          startAt: targetStart,
          plannedEndAt: targetEnd,
          excludeAppointmentId: appt._id,
          session,
        });

        if (!check.available) {
          const alternativeSlots = await getAvailableSlots({
            barberId: appt.barberId,
            dateStr,
            allocatedMinutes: allocation.allocatedMinutes,
            slotIncrementMinutes: allocation.slotIncrementMinutes,
            excludeAppointmentId: appt._id,
          });
          return {
            needsNewSlot: true,
            reason: check.reason,
            requiredAllocation: {
              totalPrice: allocation.totalPrice,
              serviceMinutes: allocation.serviceMinutes,
              cleanupBufferMinutes: allocation.cleanupBufferMinutes,
              allocatedMinutes: allocation.allocatedMinutes,
              services: allocation.snapshots,
            },
            alternativeSlots,
          };
        }

        const before = {
          allocatedMinutes: appt.allocatedMinutes,
          totalPriceSnapshot: appt.totalPriceSnapshot,
          startAt: appt.startAt,
          plannedEndAt: appt.plannedEndAt,
        };

        appt.selectedServices = allocation.snapshots;
        appt.totalPriceSnapshot = allocation.totalPrice;
        appt.serviceMinutes = allocation.serviceMinutes;
        appt.cleanupBufferMinutes = allocation.cleanupBufferMinutes;
        appt.allocatedMinutes = allocation.allocatedMinutes;
        appt.startAt = targetStart;
        appt.plannedEndAt = targetEnd;
        if (aiStyleContext) {
          appt.aiStyleContext = { ...appt.aiStyleContext.toObject(), ...aiStyleContext };
        }
        await appt.save({ session: session || undefined });

        await Payment.findOneAndUpdate(
          { appointmentId: appt._id, status: { $in: ['cash_due', 'pending'] } },
          { amount: allocation.totalPrice },
          { session: session || undefined }
        );

        await recordAudit({
          actorId: req.user._id,
          actorRole: 'customer',
          entityType: 'Appointment',
          entityId: appt._id,
          action: 'revise_style',
          beforeState: before,
          afterState: {
            allocatedMinutes: appt.allocatedMinutes,
            totalPriceSnapshot: appt.totalPriceSnapshot,
            startAt: appt.startAt,
            plannedEndAt: appt.plannedEndAt,
          },
          session,
        });

        return { needsNewSlot: false, appointment: appt };
      });

      return res.json(result);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

module.exports = router;
