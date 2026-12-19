# Firebase device authentication

The device uses UID `device:{deviceId}`. On first pairing, `beginDeviceSelfRegistration` is called by an authenticated app; `selfRegisterDevice` verifies the one-use challenge and device signature, hashes the device token, creates the device Auth user and returns a custom token. Mobizt FirebaseClient exchanges that token for an ID token and refresh token.

On restart the transport first loads the stored refresh token. FirebaseClient renews the ID token without deleting the refresh token. A revoked/invalid refresh token is recorded and the device waits for a new self-registration/pairing session; it does not silently replace its identity. `deviceRegistry` remains backend-only.
