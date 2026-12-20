const Appointment = require('../models/Appointment');

/**
 * Compute live estimated wait time (in minutes) for a barber's current queue (FR-26).
 */
async function getBarberQueueStatus(barberId) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const todaysAppointments = await Appointment.find({
    barberId,
    startAt: { $gte: startOfDay, $lte: endOfDay },
    status: { $in: ['confirmed', 'checked_in', 'in_progress'] },
  }).sort({ startAt: 1 });

  let delayMinutes = 0;
  const inProgress = todaysAppointments.find((a) => a.status === 'in_progress');
  if (inProgress && now > inProgress.plannedEndAt) {
    delayMinutes = Math.ceil((now.getTime() - inProgress.plannedEndAt.getTime()) / 60000);
  }

  const waitingCount = todaysAppointments.filter((a) => a.status === 'checked_in').length;
  const upcomingCount = todaysAppointments.filter((a) => a.status === 'confirmed').length;

  return {
    barberId,
    inProgressBookingRef: inProgress ? inProgress.bookingRef : null,
    estimatedDelayMinutes: delayMinutes,
    waitingCount,
    upcomingCount,
  };
}

module.exports = { getBarberQueueStatus };
