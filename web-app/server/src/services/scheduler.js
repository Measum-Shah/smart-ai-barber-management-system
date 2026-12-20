const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const RosterAndLeave = require('../models/RosterAndLeave');
const Service = require('../models/Service');
const ShopConfig = require('../models/ShopConfig');
const User = require('../models/User');

/**
 * Parse "HH:mm" on a "YYYY-MM-DD" date string into a Date object (local/shop time).
 */
function parseShopDateTime(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/**
 * Format a Date object into "HH:mm".
 */
function formatTimeHHMM(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Compute service minutes, cleanup buffer, total allocated minutes, and price snapshot (FR-15..FR-17).
 */
async function calculateServiceAllocation(serviceIds, barberId) {
  if (!Array.isArray(serviceIds) || serviceIds.length === 0) {
    throw new Error('At least one service must be selected');
  }

  const services = await Service.find({ _id: { $in: serviceIds }, isActive: true });
  if (services.length !== serviceIds.length) {
    throw new Error('One or more selected services are invalid or inactive');
  }

  const barber = await User.findOne({ _id: barberId, role: 'barber', isActive: true });
  if (!barber) {
    throw new Error('Selected barber is unavailable');
  }

  const config = (await ShopConfig.findOne()) || { defaultCleanupBufferMinutes: 10, slotIncrementMinutes: 5 };
  const barberAdj = barber.barberProfile?.durationAdjustmentMinutes || 0;

  let baseMinutes = 0;
  let totalPrice = 0;
  let maxBuffer = 0;

  const snapshots = services.map((svc) => {
    baseMinutes += svc.baselineDurationMinutes;
    totalPrice += svc.price;
    if (svc.cleanupBufferMinutes > maxBuffer) {
      maxBuffer = svc.cleanupBufferMinutes;
    }
    return {
      serviceId: svc._id,
      name: svc.name,
      category: svc.category,
      priceSnapshot: svc.price,
      serviceMinutesSnapshot: svc.baselineDurationMinutes,
      bufferMinutesSnapshot: svc.cleanupBufferMinutes,
    };
  });

  const serviceMinutes = Math.max(5, baseMinutes + barberAdj);
  const cleanupBufferMinutes = maxBuffer > 0 ? maxBuffer : config.defaultCleanupBufferMinutes || 10;
  const allocatedMinutes = serviceMinutes + cleanupBufferMinutes;

  return {
    barber,
    snapshots,
    totalPrice,
    serviceMinutes,
    cleanupBufferMinutes,
    allocatedMinutes,
    durationSource: 'baseline',
    slotIncrementMinutes: config.slotIncrementMinutes || 5,
  };
}

/**
 * Resolve effective roster for a barber on a given YYYY-MM-DD date.
 */
async function getEffectiveRoster(barberId, dateStr) {
  const specific = await RosterAndLeave.findOne({ barberId, specificDate: dateStr });
  if (specific) return specific;

  const [y, m, d] = dateStr.split('-').map(Number);
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  return RosterAndLeave.findOne({ barberId, dayOfWeek, specificDate: null });
}

/**
 * Check whether [startAt, plannedEndAt) overlaps any break or active appointment.
 */
async function isIntervalAvailable({
  barberId,
  dateStr,
  startAt,
  plannedEndAt,
  excludeAppointmentId = null,
  session = null,
}) {
  const roster = await getEffectiveRoster(barberId, dateStr);
  if (!roster || roster.isLeaveDay) {
    return { available: false, reason: 'Barber is not scheduled or is on leave on this date' };
  }

  const shiftStart = parseShopDateTime(dateStr, roster.shiftStart);
  const shiftEnd = parseShopDateTime(dateStr, roster.shiftEnd);

  if (startAt < shiftStart || plannedEndAt > shiftEnd) {
    return { available: false, reason: 'Selected time is outside barber shift hours' };
  }

  for (const brk of roster.breaks || []) {
    const brkStart = parseShopDateTime(dateStr, brk.start);
    const brkEnd = parseShopDateTime(dateStr, brk.end);
    if (startAt < brkEnd && plannedEndAt > brkStart) {
      return { available: false, reason: `Overlaps barber break (${brk.label || 'Break'})` };
    }
  }

  const query = {
    barberId,
    status: { $in: ['confirmed', 'checked_in', 'in_progress'] },
    startAt: { $lt: plannedEndAt },
    plannedEndAt: { $gt: startAt },
  };
  if (excludeAppointmentId) {
    query._id = { $ne: excludeAppointmentId };
  }

  const conflict = session
    ? await Appointment.findOne(query).session(session)
    : await Appointment.findOne(query);

  if (conflict) {
    return { available: false, reason: 'Time interval conflicts with an existing reservation' };
  }

  return { available: true };
}

/**
 * Generate all conflict-free 5-minute slots for a barber on a date (FR-18, Section 6.5).
 */
async function getAvailableSlots({
  barberId,
  dateStr,
  allocatedMinutes,
  slotIncrementMinutes = 5,
  excludeAppointmentId = null,
}) {
  const roster = await getEffectiveRoster(barberId, dateStr);
  if (!roster || roster.isLeaveDay) {
    return [];
  }

  const shiftStart = parseShopDateTime(dateStr, roster.shiftStart);
  const shiftEnd = parseShopDateTime(dateStr, roster.shiftEnd);
  const dayEndLimit = new Date(shiftEnd.getTime() - allocatedMinutes * 60000);

  if (dayEndLimit < shiftStart) {
    return [];
  }

  const dayStartBoundary = new Date(shiftStart.getTime() - 60000);
  const dayEndBoundary = new Date(shiftEnd.getTime() + 60000);

  const activeQuery = {
    barberId,
    status: { $in: ['confirmed', 'checked_in', 'in_progress'] },
    startAt: { $lt: dayEndBoundary },
    plannedEndAt: { $gt: dayStartBoundary },
  };
  if (excludeAppointmentId) {
    activeQuery._id = { $ne: excludeAppointmentId };
  }

  const existingBookings = await Appointment.find(activeQuery).select('startAt plannedEndAt');
  const blockedIntervals = [
    ...(roster.breaks || []).map((b) => ({
      start: parseShopDateTime(dateStr, b.start),
      end: parseShopDateTime(dateStr, b.end),
    })),
    ...existingBookings.map((b) => ({
      start: b.startAt,
      end: b.plannedEndAt,
    })),
  ];

  const now = new Date();
  const slots = [];
  const stepMs = slotIncrementMinutes * 60000;
  const durationMs = allocatedMinutes * 60000;

  for (let t = shiftStart.getTime(); t <= dayEndLimit.getTime(); t += stepMs) {
    const slotStart = new Date(t);
    const slotEnd = new Date(t + durationMs);

    if (slotStart < now) continue;

    const overlaps = blockedIntervals.some(
      (blk) => slotStart < blk.end && slotEnd > blk.start
    );
    if (!overlaps) {
      slots.push({
        startAt: slotStart.toISOString(),
        plannedEndAt: slotEnd.toISOString(),
        label: `${formatTimeHHMM(slotStart)} - ${formatTimeHHMM(slotEnd)}`,
        startLabel: formatTimeHHMM(slotStart),
      });
    }
  }

  return slots;
}

/**
 * Execute a callback inside a MongoDB transaction when replica set is active,
 * falling back cleanly on standalone MongoDB instances while keeping serialized checks.
 */
async function runWithOptionalTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    if (
      err.code === 20 ||
      (err.message && err.message.includes('Transaction numbers are only allowed on a replica set'))
    ) {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  calculateServiceAllocation,
  getEffectiveRoster,
  isIntervalAvailable,
  getAvailableSlots,
  runWithOptionalTransaction,
  parseShopDateTime,
  formatTimeHHMM,
};
