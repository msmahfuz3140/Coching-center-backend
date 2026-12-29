// Unit tests with stubbed Mongoose models (no database needed).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let enrollmentDoc;
let lastUpdate;
const EnrollmentStub = {
  findOne: async () => enrollmentDoc,
  findById: async () => enrollmentDoc,
  findByIdAndUpdate: async (id, update) => { lastUpdate = update; return { ...enrollmentDoc, ...update.$set }; },
  findOneAndUpdate: async (filter, update) => ({ ...enrollmentDoc, ...update.$set }),
};
const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (request.endsWith('models/Enrollment')) return EnrollmentStub;
  if (request.endsWith('models/Course')) return {};
  if (request.endsWith('models/User')) return {};
  return originalLoad.call(this, request, ...args);
};
const controller = require('../src/controllers/enrollmentController');

function mockRes() {
  return {
    statusCode: 200, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('student cannot self-approve via mass assignment', async () => {
  enrollmentDoc = { _id: 'e1', userId: 'u1', status: 'PENDING', progress: 0 };
  lastUpdate = null;
  const res = mockRes();
  await controller.updateEnrollment(
    { body: { enrollmentId: 'e1', status: 'APPROVED', progress: 50 }, user: { id: 'u1' } },
    res
  );
  // progress on a non-approved enrollment is rejected; status never written
  assert.equal(res.statusCode, 403);
  assert.equal(lastUpdate, null);
});

test('approved student can update progress only', async () => {
  enrollmentDoc = { _id: 'e1', userId: 'u1', status: 'APPROVED', progress: 0 };
  const res = mockRes();
  await controller.updateEnrollment(
    { body: { enrollmentId: 'e1', status: 'REJECTED', userId: 'victim', progress: 80 }, user: { id: 'u1' } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(lastUpdate, { $set: { progress: 80 } });
});

test('admin cannot move APPROVED back to PENDING/REJECTED', async () => {
  enrollmentDoc = { _id: 'e1', status: 'APPROVED' };
  const res = mockRes();
  await controller.updateEnrollmentStatus(
    { body: { enrollmentId: 'e1', status: 'REJECTED' }, user: { id: 'admin' } },
    res
  );
  assert.equal(res.statusCode, 409);
});
