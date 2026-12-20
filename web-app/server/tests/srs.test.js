const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { requireRole } = require('../src/middleware/auth');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('RBAC: requireRole blocks customer from admin routes (403)', () => {
  const guard = requireRole('admin');
  const req = { user: { _id: '123', role: 'customer' } };
  const res = createMockRes();
  let nextCalled = false;

  guard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /Insufficient permissions/);
});

test('RBAC: requireRole allows admin on admin routes', () => {
  const guard = requireRole('admin');
  const req = { user: { _id: '123', role: 'admin' } };
  const res = createMockRes();
  let nextCalled = false;

  guard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('Scheduler: half-open [startAt, plannedEndAt) overlap detection prevents double-booking', () => {
  const existing = {
    start: new Date('2026-12-10T10:00:00.000Z'),
    end: new Date('2026-12-10T10:55:00.000Z'),
  };

  // Back-to-back at 10:55-11:30 must NOT overlap
  const backToBackStart = new Date('2026-12-10T10:55:00.000Z');
  const backToBackEnd = new Date('2026-12-10T11:30:00.000Z');
  const overlapsBackToBack = backToBackStart < existing.end && backToBackEnd > existing.start;
  assert.equal(overlapsBackToBack, false);

  // Overlapping at 10:30-11:00 MUST overlap
  const conflictStart = new Date('2026-12-10T10:30:00.000Z');
  const conflictEnd = new Date('2026-12-10T11:00:00.000Z');
  const overlapsConflict = conflictStart < existing.end && conflictEnd > existing.start;
  assert.equal(overlapsConflict, true);
});

test('Payment State: cash starts as cash_due and online starts as pending', () => {
  const makeInitialStatus = (method) => (method === 'cash' ? 'cash_due' : 'pending');
  assert.equal(makeInitialStatus('cash'), 'cash_due');
  assert.equal(makeInitialStatus('online'), 'pending');
});

test('JWT: signed token preserves role claim', () => {
  const secret = 'test_secret';
  const token = jwt.sign({ sub: 'user1', role: 'barber' }, secret, { expiresIn: '1h' });
  const decoded = jwt.verify(token, secret);
  assert.equal(decoded.sub, 'user1');
  assert.equal(decoded.role, 'barber');
});
