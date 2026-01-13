jest.mock('../lib/api', () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock('@react-native-firebase/messaging');

import api from '../lib/api';
import { registerNativeFcmTokenWithServer, startFcmTokenRefreshListener } from '../lib/notifications';

describe('notifications native FCM registration', () => {
  beforeEach(() => {
    (api.post as jest.Mock).mockClear();
  });

  test('registerNativeFcmTokenWithServer posts token_type fcm', async () => {
    const token = await registerNativeFcmTokenWithServer();
    expect(token).toBe('fcm-test-1');
    expect(api.post).toHaveBeenCalledWith('/devices/register', expect.objectContaining({ token: 'fcm-test-1', token_type: 'fcm' }));
  });

  test('startFcmTokenRefreshListener registers refreshed token', async () => {
    (api.post as jest.Mock).mockClear();
    const unsubscribe = startFcmTokenRefreshListener();
    // Mock calls onTokenRefresh immediately; verify registration
    expect(api.post).toHaveBeenCalledWith('/devices/register', expect.objectContaining({ token: 'fcm-test-2', token_type: 'fcm' }));
    if (typeof unsubscribe === 'function') unsubscribe();
  });
});
