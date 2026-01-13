import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

let API_URL = (Constants.expoConfig && (Constants.expoConfig.extra as any)?.apiUrl) || process.env.EXPO_API_URL || process.env.API_URL || 'http://10.0.2.2:8000';

// If running via Expo and a debuggerHost is present (e.g., running on device via LAN),
// prefer using that host so the app can talk to the local backend automatically.
const manifest = (Constants as any).manifest ?? (Constants as any).expoConfig;
if (!process.env.API_URL && manifest?.debuggerHost && typeof manifest.debuggerHost === 'string') {
  const host = manifest.debuggerHost.split(':')[0];
  API_URL = `http://${host}:8000`;
}

console.log('api initial base url:', API_URL);

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 15000,
});

// Try multiple candidate base URLs and set the first that responds to /api/test
export type ApiProbeResult = {
  base: string;
  ok: boolean;
  durationMs: number;
  status?: number;
  body?: any;
  error?: string;
};

export type ApiResolverResult = {
  selected: string | null;
  attempts: ApiProbeResult[];
};

export async function resolveAndSetApiUrl(): Promise<ApiResolverResult> {
  const candidates: string[] = [];
  const attempts: ApiProbeResult[] = [];

  // highest priority: configured extra.apiUrl
  const extra = (Constants.expoConfig && (Constants.expoConfig.extra as any)?.apiUrl) || process.env.EXPO_API_URL || process.env.API_URL;
  if (extra) candidates.push(extra);

  // On web, prefer same-host derived candidates first (useful for local dev setups)
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const origin = window.location.origin;
      const host = window.location.hostname;
      // try origin (if backend is proxied to same origin), then host:8000 and localhost
      // NOTE: avoid selecting the React Native packager (port 8081) as a backend candidate
      const hostPort = window.location.port;
      if (hostPort !== '8081') {
        candidates.push(origin.replace(/\/+$/, ''));
      }
      candidates.push(`http://${host}:8000`);
      candidates.push('http://localhost:8000');
    } catch (e) { /* ignore */ }
  }

  // common development hosts for native/emulator
  candidates.push('http://10.0.2.2:8000');
  candidates.push('http://127.0.0.1:8000');

  // host derived from debuggerHost
  if (manifest?.debuggerHost && typeof manifest.debuggerHost === 'string') {
    const host = manifest.debuggerHost.split(':')[0];
    candidates.push(`http://${host}:8000`);
  }

  console.log('api resolver: trying candidates', candidates);

  for (const base of candidates) {
    const start = Date.now();
    try {
      // use a small timeout and a fresh axios instance to avoid interceptors
      const probe = axios.create({ baseURL: `${base}/api`, timeout: 2500 });
      const resp = await probe.get('/test');
      const duration = Date.now() - start;

      // Accept either the canonical { status: 'ok' } body or any 2xx response as success.
      const okBody = resp && resp.data && resp.data.status === 'ok';
      const okStatus = resp && typeof resp.status === 'number' && resp.status >= 200 && resp.status < 300;

      if (okBody || okStatus) {
        attempts.push({ base, ok: true, durationMs: duration, status: resp.status, body: resp.data });
        API_URL = base;
        api.defaults.baseURL = `${API_URL}/api`;
        console.log('api resolver: selected', API_URL);
        return { selected: API_URL, attempts };
      }

      attempts.push({ base, ok: false, durationMs: duration, status: resp?.status, body: resp?.data, error: 'unexpected body' });
      console.log('api resolver: candidate returned but unexpected body', base, resp?.data);
    } catch (e: any) {
      const duration = Date.now() - start;
      const msg = e?.message || String(e);
      attempts.push({ base, ok: false, durationMs: duration, error: msg });
      console.warn('api resolver: candidate failed', base, msg);
    }
  }

  console.warn('api resolver: no candidate succeeded; keeping default', API_URL, ' — If running web, set expo.extra.apiUrl in app.json to a reachable backend host.');
  return { selected: null, attempts };
}


export { API_URL };

// Attach bearer token from AsyncStorage before each request
api.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('token');
    if (token) {
      config.headers = {
        ...((config.headers as any) || {}),
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      };
    }
    console.log('api request', config.method, config.url, config.data);
  } catch (e) {
    // ignore
  }
  return config;
});

// Log responses and errors to assist debugging
let apiUnreachableWarned = false;
api.interceptors.response.use(
  (resp) => {
    try { console.log('api response', resp.config?.url, resp.status, resp.data); } catch (e) { /* ignore */ }
    return resp;
  },
  (err) => {
    try { console.warn('api error', err?.config?.url, err?.message, err?.response?.status, err?.response?.data); } catch (e) { /* ignore */ }

    // If the request failed without a response in web (likely CORS / connectivity), warn once with actionable tip
    try {
      if (!apiUnreachableWarned && Platform.OS === 'web' && !err?.response) {
        apiUnreachableWarned = true;
        console.warn('API appears unreachable from web. Check backend CORS and that the configured API URL is correct. You can set `expo.extra.apiUrl` in `app.json` to a reachable backend (e.g., http://localhost:8000).');
      }

      const status = err?.response?.status;
      const data = err?.response?.data;
      if (status === 403 && (data?.force_change_password || data?.message === 'change_password_required')) {
        try {
          console.warn('Detected server-enforced force change password; redirecting to change-password screen');
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.location.href = '/change-password';
          } else {
            // attempt to use Linking to navigate on native
            try {
              const Linking = require('expo-linking');
              Linking.openURL('/change-password');
            } catch (e) {
              console.warn('Linking open failed', e);
            }
          }
        } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }

    return Promise.reject(err);
  }
);

export default api;
