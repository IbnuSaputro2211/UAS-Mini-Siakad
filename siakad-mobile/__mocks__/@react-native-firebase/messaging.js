// Minimal mock for @react-native-firebase/messaging
module.exports = jest.fn(() => ({
  getToken: jest.fn(async () => 'fcm-test-1'),
  onTokenRefresh: (cb) => {
    // Call immediately to simulate a token refresh event
    try { cb('fcm-test-2'); } catch (e) { /* ignore */ }
    return () => {};
  }
}));
