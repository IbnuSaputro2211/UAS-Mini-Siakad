jest.mock('../lib/api', () => ({ __esModule: true, default: { post: jest.fn(), get: jest.fn() } }));
jest.mock('@react-native-firebase/messaging');

import { Alert } from 'react-native';
import { startForegroundNotificationHandler } from '../lib/notifications';

describe('foreground notification popup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('shows alert and navigates to notification page with message when notification arrives', () => {
    // mock router
    const push = jest.fn();
    const router = { push } as any;

    // intercept Alert.alert and simulate pressing the first button (Lihat)
    const mockAlert = jest.spyOn(Alert, 'alert').mockImplementation((title: any, message: any, buttons: any) => {
      // call the first button handler to simulate user pressing 'Lihat'
      const btn = buttons && buttons[0];
      if (btn && typeof btn.onPress === 'function') btn.onPress();
    });

    const unsub = startForegroundNotificationHandler(router);

    // since our mock immediately invokes the callback, router.push should have been called
    expect(push).toHaveBeenCalled();
    const firstCallArg = push.mock.calls[0][0] as string;
    expect(firstCallArg.startsWith('/(tabs)/notification?message=')).toBeTruthy();

    // cleanup
    if (typeof unsub === 'function') unsub();
    mockAlert.mockRestore();
  });

  test('schedule notification opens sheet calendar with highlights', () => {
    const push = jest.fn();
    const router = { push } as any;

    // Provide a fake notification with schedule_ids and type 'schedule'
    (global as any).__EXPO_NOTIFICATIONS_MOCK_PAYLOAD = { request: { content: { data: { type: 'schedule', schedule_ids: [1,2] }, title: 'Jadwal', body: 'Ada jadwal' } } };

    const mockAlert = jest.spyOn(Alert, 'alert').mockImplementation((title: any, message: any, buttons: any) => {
      // call first button
      const btn = buttons && buttons[0];
      if (btn && typeof btn.onPress === 'function') btn.onPress();
    });

    const unsub = startForegroundNotificationHandler(router);

    // assume the handler will call push with schedules view
    expect(push).toHaveBeenCalled();

    // cleanup override
    delete (global as any)['__EXPO_NOTIFICATIONS_MOCK_PAYLOAD'];
    const arg = push.mock.calls[0][0] as string;
    expect(arg.startsWith('/(tabs)/schedules')).toBeTruthy();

    if (typeof unsub === 'function') unsub();
    mockAlert.mockRestore();
  });
});
