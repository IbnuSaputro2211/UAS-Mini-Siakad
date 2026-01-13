import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '../hooks/use-color-scheme';

export const unstable_settings = {
  // Keep the root path ("/") pointing to the login screen by default so
  // unauthenticated visitors land on `/login` instead of the tabs index.
  anchor: 'login',
};

import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { resolveAndSetApiUrl } from './lib/api';
import { startFcmTokenRefreshListener } from './lib/notifications';

// Install an early, top-level suppression for font loading timeouts (FontFaceObserver)
// to avoid the dev overlay (uncaught error) being shown. This runs as soon as this
// module is evaluated in the browser so it catches errors that occur before React
// components mount (e.g., during navigation from logout to login).
if (typeof window !== 'undefined' && !(window as any).__siakad_font_ignore_initialized) {
  try {
    const fontErrorHandler = (ev: any) => {
      try {
        const reason = ev?.reason || ev;
        const msg = ev?.reason?.message || ev?.message || ev?.error?.message || (typeof reason === 'string' ? reason : '');
        const fname = (ev?.filename || '') as string;
        if (typeof msg === 'string' && (msg.includes('timeout') || msg.includes('FontFaceObserver') || msg.includes('fontfaceobserver') || fname.includes('fontfaceobserver') || fname.includes('fontface')) ) {
          console.debug('Ignored font loading timeout/error (early handler):', msg);
          if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          return true;
        }
      } catch (e) {
        // ignore
      }
      return false;
    };

    window.addEventListener('unhandledrejection', fontErrorHandler as any);
    window.addEventListener('error', fontErrorHandler as any);

    // Also override window.onerror so that any synchronous error reporting that doesn't
    // go through addEventListener/error/unhandledrejection still gets suppressed when
    // it's a font loading timeout coming from fontfaceobserver. Returning true from
    // window.onerror suppresses the default handler used by dev overlays in many
    // browsers/tools.
    const prevOnError = (window as any).onerror;
    (window as any).onerror = function (message: any, source?: string, lineno?: number, colno?: number, errorObj?: any) {
      try {
        const msg = typeof message === 'string' ? message : (errorObj?.message || '');
        const src = source || (errorObj && (errorObj.filename || '')) || '';
        const stack = errorObj?.stack || '';
        if (typeof msg === 'string' && (msg.includes('timeout') || msg.includes('FontFaceObserver') || msg.includes('fontfaceobserver') || src.includes('fontfaceobserver') || stack.includes('fontfaceobserver') || msg.includes('6000ms timeout exceeded'))) {
          console.warn('Ignored font loading error (window.onerror):', msg, source);
          return true; // suppress
        }
      } catch (e) {
        // ignore
      }

      if (typeof prevOnError === 'function') {
        try { return prevOnError.apply(this, arguments as any); } catch (e) { /* ignore */ }
      }
      return false;
    };

    (window as any).__siakad_font_ignore_initialized = true;
  } catch (e) {
    // ignore
  }
}


export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();

  useEffect(() => {
    // Global handlers for web to ignore non-fatal font loading timeouts coming from
    // fontfaceobserver used by expo-font. These can otherwise show an overlay as an
    // uncaught error in web dev builds (e.g., "6000ms timeout exceeded").
    try {
      const onUnhandledRejection = (ev: any) => {
        try {
          const reason = ev?.reason || ev;
          const msg = ev?.reason?.message || ev?.message || (typeof reason === 'string' ? reason : '');
          if (typeof msg === 'string' && (msg.includes('timeout') || msg.includes('FontFaceObserver') || msg.includes('fontfaceobserver') )) {
            console.debug('Ignored font loading timeout/error:', msg);
            if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          }
        } catch (e) {
          // ignore
        }
      };

      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('unhandledrejection', onUnhandledRejection as any);
        window.addEventListener('error', onUnhandledRejection as any);
      }

      return () => {
        if (typeof window !== 'undefined' && window.removeEventListener) {
          window.removeEventListener('unhandledrejection', onUnhandledRejection as any);
          window.removeEventListener('error', onUnhandledRejection as any);
        }
      };
    } catch (e) {
      // ignore
    }

    (async () => {
      try {
        // Resolve API URL for this environment (tries multiple candidates)
        try {
          const selected = await resolveAndSetApiUrl();
          console.log('app startup: API resolved to', selected);
        } catch (err) {
          console.warn('app startup: API resolution failed', err);
        }

        const token = await AsyncStorage.getItem('token');
        if (!token) {
          // No token -> keep the user on the login screen (root is anchored to login)
          router.replace('/login');
        } else {
          // Authenticated: ensure we navigate to the tabs root
          router.replace('/(tabs)');

          // start native FCM token refresh listener when logged in
          const unsubFcm = startFcmTokenRefreshListener();

          // remove FCM listener when layout unmounts
          (global as any).__siakad_unsub_fcm = unsubFcm;
        }

        // handle push notification responses (tapped)
        const respListener = Notifications.addNotificationResponseReceivedListener((response) => {
          try {
            const data = response.notification.request.content.data || {};
            if (data.message_id) {
              router.push('/(tabs)/messages');
              return;
            }
            if (data.task_id) {
              router.push('/(tabs)/schedules');
              return;
            }
            // If a schedule notification includes a message, navigate to a simple notification view
            if (data.message) {
              // encode message in query string
              const q = encodeURIComponent(String(data.message));
              router.push(`/(tabs)/notification?message=${q}`);
              return;
            }
            if (data.schedule_id) {
              router.push('/(tabs)/schedules');
              return;
            }
          } catch (e) {
            // ignore
          }
        });

        return () => {
          respListener.remove();
          try {
            const unsub = (global as any).__siakad_unsub_fcm;
            if (typeof unsub === 'function') unsub();
            (global as any).__siakad_unsub_fcm = null;
          } catch (e) {
            // ignore
          }
        };
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
