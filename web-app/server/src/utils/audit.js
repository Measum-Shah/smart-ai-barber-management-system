const AuditLog = require('../models/AuditLog');

/**
 * Record an immutable audit event for booking, payment, catalog, or staff changes (FR-41, NFR-14).
 */
async function recordAudit({
  actorId = null,
  actorRole = 'system',
  entityType,
  entityId,
  action,
  beforeState = null,
  afterState = null,
  note = '',
  session = null,
}) {
  const payload = {
    actorId,
    actorRole,
    entityType,
    entityId: String(entityId),
    action,
    beforeState,
    afterState,
    note,
  };
  if (session) {
    await AuditLog.create([payload], { session });
  } else {
    await AuditLog.create(payload);
  }
}

module.exports = { recordAudit };
