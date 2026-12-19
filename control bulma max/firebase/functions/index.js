const {onCall, onRequest, HttpsError} = require('firebase-functions/v2/https');
const {initializeApp} = require('firebase-admin/app');
const {getAuth} = require('firebase-admin/auth');
const {getDatabase} = require('firebase-admin/database');
const services = require('./src/services');

initializeApp();
const db = getDatabase();
const adminAuth = getAuth();

function toHttpsError(error) {
  if (error instanceof HttpsError) return error;
  if (error && error.code && ['invalid-argument', 'unauthenticated', 'permission-denied', 'not-found', 'failed-precondition', 'deadline-exceeded', 'aborted', 'already-exists', 'resource-exhausted'].includes(error.code)) {
    return new HttpsError(error.code, error.message);
  }
  console.error(error);
  return new HttpsError('internal', 'Unexpected server error');
}

function callable(handler) {
  return onCall({region: 'asia-southeast1'}, async request => {
    try {
      return await handler({
        db,
        auth: adminAuth,
        uid: request.auth?.uid,
        input: request.data
      });
    } catch (error) {
      throw toHttpsError(error);
    }
  });
}

exports.claimDevice = callable(services.claimDevice);
exports.createDeviceInvite = callable(services.createDeviceInvite);
exports.acceptDeviceInvite = callable(services.acceptDeviceInvite);
exports.revokeMember = callable(services.revokeMember);
exports.revokeDeviceToken = callable(services.revokeDeviceToken);
exports.removeDevice = callable(services.removeDevice);
exports.beginDeviceSelfRegistration = callable(services.beginDeviceSelfRegistration);

exports.issueDeviceCustomToken = onRequest({region: 'asia-southeast1'}, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).json({error: 'METHOD_NOT_ALLOWED'});
    return;
  }
  try {
    const result = await services.issueDeviceCustomToken({
      db,
      auth: adminAuth,
      input: request.body
    });
    response.status(200).json(result);
  } catch (error) {
    const mapped = toHttpsError(error);
    response.status(mapped.httpErrorCode?.status || 500).json({error: mapped.code, message: mapped.message});
  }
});

exports.selfRegisterDevice = onRequest({region: 'asia-southeast1'}, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).json({error: 'METHOD_NOT_ALLOWED'});
    return;
  }
  try {
    const result = await services.selfRegisterDevice({db, auth: adminAuth, input: request.body});
    response.status(200).json(result);
  } catch (error) {
    const mapped = toHttpsError(error);
    response.status(mapped.httpErrorCode?.status || 500).json({error: mapped.code, message: mapped.message});
  }
});
