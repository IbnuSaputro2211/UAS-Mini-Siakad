import api from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ExpoNotifications from 'expo-notifications';
import { Platform } from 'react-native';

export async function performLogout(router: any) {
  console.log('performLogout: start');
  try {
    // Capture token so background requests can still be authenticated after we clear storage
    let token: string | null = null;
    try {
      token = await AsyncStorage.getItem('token');
    } catch (e) { /* ignore */ }

    // Clear local session quickly so UI can navigate immediately
    try {
      await AsyncStorage.removeItem('token');
      await AsyncStorage.removeItem('user');
      console.log('performLogout: local storage cleared');
    } catch (e) {
      console.warn('performLogout: clearing local storage failed', e);
    }

    // Navigate immediately for responsive UX
    router.replace('/login');
    console.log('performLogout: navigation to /login requested');

    // On web, temporarily suppress font loading timeouts (FontFaceObserver) that can
    // otherwise surface as an uncaught overlay when navigating to the login page. This
    // is a short-lived suppression (10s) and only affects client-side UI errors. We
    // prefer the early top-level handler in `_layout.tsx`, but keep this as a fallback
    // for cases where logout triggers a race condition.
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        const suppression = (ev: any) => {
          try {
            const reason = ev?.reason || ev;
            const msg = ev?.reason?.message || ev?.message || ev?.error?.message || (typeof reason === 'string' ? reason : '');
            const fname = ev?.filename || '';
            if (typeof msg === 'string' && (msg.includes('timeout') || msg.includes('FontFaceObserver') || msg.includes('fontfaceobserver') || fname.includes('fontfaceobserver') || fname.includes('fontface'))) {
              console.debug('Suppressing font loading timeout during logout (fallback):', msg);
              if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
            }
          } catch (e) {
            // ignore
          }
        };

        window.addEventListener('unhandledrejection', suppression as any);
        window.addEventListener('error', suppression as any);

        setTimeout(() => {
          try {
            window.removeEventListener('unhandledrejection', suppression as any);
            window.removeEventListener('error', suppression as any);
          } catch (e) {
            // ignore
          }
        }, 10_000);
      }
    } catch (e) {
      // ignore
    }

    // Perform remote cleanup in background with short timeouts
    (async () => {
      try {
        const start = Date.now();
        await api.post('/devices/unregister', {}, { timeout: 2500, headers: token ? { Authorization: `Bearer ${token}` } : {} });
        console.log('performLogout: device unregistered', Date.now() - start, 'ms');
      } catch (e: any) {
        // If the token was missing/expired the server will return 401; that's okay for background cleanup
        if (e?.response && e.response.status === 401) {
          console.warn('performLogout: device unregister returned 401 (token missing/expired)');
        } else {
          console.warn('performLogout: device unregister failed', e);
        }
      }

      try {
        const start = Date.now();
        await api.post('/auth/logout', {}, { timeout: 2500, headers: token ? { Authorization: `Bearer ${token}` } : {} });
        console.log('performLogout: remote logout done', Date.now() - start, 'ms');
      } catch (e: any) {
        if (e?.response && e.response.status === 401) {
          console.warn('performLogout: remote logout returned 401 (token missing/expired)');
        } else {
          console.warn('performLogout: remote logout failed', e);
        }
      }

      try {
        const start = Date.now();
        // cancelAllScheduledNotificationsAsync isn't available on web; guard against that
        if (Platform.OS !== 'web' && (ExpoNotifications as any).cancelAllScheduledNotificationsAsync) {
          await ExpoNotifications.cancelAllScheduledNotificationsAsync();
          console.log('performLogout: cancel notifications', Date.now() - start, 'ms');
        } else {
          console.log('performLogout: skip cancel notifications on web or unsupported environment');
        }
      } catch (e) { console.warn('performLogout: cancel notifications failed', e); }
    })();

    return true;
  } catch (e) {
    console.warn('performLogout: failed', e);
    return false;
  }
}

// expo-router scans files under `app/` and treats a default export as a route component.
// Avoid exporting an async function as default; provide a named export and a harmless default.
export default undefined;