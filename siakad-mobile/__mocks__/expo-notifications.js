module.exports = {
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'expo-token-123' })),
  addNotificationResponseReceivedListener: jest.fn((cb) => {
    // do nothing; return remove stub
    return { remove: jest.fn() };
  }),
  addNotificationReceivedListener: jest.fn((cb) => {
    // Allow tests to override the payload by setting `global.__EXPO_NOTIFICATIONS_MOCK_PAYLOAD`
    const defaultPayload = { request: { content: { data: { type: 'message', message_id: 99 }, title: 'Pesan Baru', body: 'Anda menerima pesan baru' } } };
    try {
      const payload = (global || {})['__EXPO_NOTIFICATIONS_MOCK_PAYLOAD'] || defaultPayload;
      cb(payload);
    } catch (e) { /* ignore */ }
    return { remove: jest.fn() };
  }),
};
