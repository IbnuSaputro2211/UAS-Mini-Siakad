import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import api from './api';
import dayjs from 'dayjs';

// Configure how notifications are displayed while app is foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotificationsAsync() {
  try {
    if (!Device.isDevice) return null;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') return null;

    const tokenData = await Notifications.getExpoPushTokenAsync();
    return tokenData.data as string;
  } catch (e) {
    return null;
  }
}

export async function registerDeviceWithServer(token: string | null, tokenType: string = 'expo') {
  if (!token) return null;

  try {
    await api.post('/devices/register', {
      token,
      token_type: tokenType,
      platform: Device.osName || 'unknown',
    });
  } catch (e) {
    // ignore
  }
}

// Expo Push tokens do not have a refresh listener like FCM; re-register on app start or as needed.

import { Alert, AppState } from 'react-native';

export function startForegroundNotificationHandler(router: { push: (...args: any[]) => void } | any) {
  try {
    const listener = Notifications.addNotificationReceivedListener((notification: any) => {
      try {
        const data = notification?.request?.content?.data || {};
        const title = notification?.request?.content?.title || (data?.title ?? 'Notifikasi');
        const body = notification?.request?.content?.body || (data?.message ?? 'Ada notifikasi baru');

        // Provide a quick popup with an action to view (simple message + optional schedule preview)
        Alert.alert(title, body, [
          {
            text: 'Lihat',
            onPress: () => {
              try {
                const scheduleIds = data?.schedule_ids ?? (data?.schedule_id ? [data?.schedule_id] : []);

                // If this is a schedule notification (or schedule ids are present), open sheet calendar view
                if ((data?.type === 'schedule') || (scheduleIds && scheduleIds.length)) {
                  const q = scheduleIds && scheduleIds.length ? `&highlight_ids=${encodeURIComponent(JSON.stringify(scheduleIds))}` : '';
                  // include date param as today (UI will compute occurrences)
                  const date = `&date=${encodeURIComponent(dayjs().format('YYYY-MM-DD'))}`;
                  router.push((`/(tabs)/schedules?view=sheet${q}${date}`) as any);
                  return;
                }

                // fallback: open simple notification view
                const encodedMsg = encodeURIComponent(String(body));
                router.push((`/(tabs)/notification?message=${encodedMsg}`) as any);
              } catch (e) {
                // ignore router problems
              }
            }
          },
          {
            text: 'Tutup',
            style: 'cancel'
          }
        ]);
      } catch (e) {
        // ignore
      }
    });

    return () => listener.remove();
  } catch (e) {
    return () => {};
  }
}

// For backwards compatibility with older code that expected a FCM token refresh listener
// we provide a named export `startFcmTokenRefreshListener` that registers the Expo push
// token on startup and whenever the app resumes (so tokens remain current). It returns
// an unsubscribe function mirroring the previous API.
export function startFcmTokenRefreshListener() {
  let mounted = true;

  async function registerNow() {
    if (!mounted) return;
    try {
      const token = await registerForPushNotificationsAsync();
      if (token) {
        await registerDeviceWithServer(token, 'expo');
      }

      // Also attempt to register native FCM token with server (if any) to ensure both tokens are present
      try { await registerNativeFcmTokenWithServer(); } catch (e) { /* ignore */ }

    } catch (e) {
      // ignore registration errors
    }
  }

  // Initial registration
  registerNow().catch(() => {});

  // Re-register when app becomes active (helps recover when tokens may rotate or network returns)
  let sub: any = null;
  let onTokenUnsub: any = null;
  try {
    if (AppState && typeof (AppState as any).addEventListener === 'function') {
      sub = (AppState as any).addEventListener('change', (nextState: any) => {
        try {
          if (nextState === 'active') {
            registerNow().catch(() => {});
          }
        } catch (e) {
          // ignore
        }
      });
    }

    // Subscribe to native FCM token refresh events and register new tokens when they occur
    try {
      if (messaging && typeof messaging === 'function' && messaging().onTokenRefresh) {
        onTokenUnsub = messaging().onTokenRefresh(async (newToken: string) => {
          try {
            await api.post('/devices/register', { token: newToken, token_type: 'fcm', platform: Device.osName || 'unknown' });
          } catch (e) { /* ignore */ }
        });
      }
    } catch (e) {
      // ignore if native messaging not available in test env
    }
  } catch (e) {
    // ignore environment where AppState is not available
  }

  return () => {
    mounted = false;
    try { if (sub && typeof sub.remove === 'function') sub.remove(); } catch (e) { /* ignore */ }
    try { if (onTokenUnsub && typeof onTokenUnsub === 'function') onTokenUnsub(); } catch (e) { /* ignore */ }
  };
}

import messaging from '@react-native-firebase/messaging';

export async function registerNativeFcmTokenWithServer() {
  try {
    const token = await messaging().getToken();
    if (!token) return null;
    try {
      await api.post('/devices/register', {
        token,
        token_type: 'fcm',
        platform: Device.osName || 'unknown',
      });
    } catch (e) {
      // ignore api errors
    }
    return token;
  } catch (e) {
    return null;
  }
}

export { Notifications };

// default export to satisfy expo-router route scanner for files in `app/`
export default undefined;
