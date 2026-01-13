import Constants from 'expo-constants';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

function readExpoConfig() {
  // Support multiple ways Expo exposes extra config across SDKs/builds
  const expoExtra = (Constants.expoConfig && (Constants.expoConfig.extra as any)) || (Constants.manifest && (Constants.manifest.extra as any)) || null;
  return expoExtra?.firebase ?? null;
}

function readEnvConfig() {
  // Try multiple common env var names (Vite/CRA/Next/Expo)
  const env = (typeof process !== 'undefined' && (process as any).env) ? (process as any).env : {};
  const keys = ['EXPO_PUBLIC_FIREBASE', 'REACT_APP_FIREBASE', 'NEXT_PUBLIC_FIREBASE', 'FIREBASE_CONFIG'];

  for (const k of keys) {
    const raw = env[k] || env[k.toUpperCase()];
    if (!raw) continue;

    try {
      // Accept JSON string or object-like string
      const parsed = typeof raw === 'string' && raw.trim().startsWith('{') ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) {
      // ignore parse errors
    }
  }

  // Try flattened env vars
  const flattened = {
    apiKey: env['EXPO_PUBLIC_FIREBASE_API_KEY'] || env['REACT_APP_FIREBASE_API_KEY'] || env['NEXT_PUBLIC_FIREBASE_API_KEY'] || env['FIREBASE_API_KEY'],
    authDomain: env['EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN'] || env['REACT_APP_FIREBASE_AUTH_DOMAIN'] || env['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'] || env['FIREBASE_AUTH_DOMAIN'],
    projectId: env['EXPO_PUBLIC_FIREBASE_PROJECT_ID'] || env['REACT_APP_FIREBASE_PROJECT_ID'] || env['NEXT_PUBLIC_FIREBASE_PROJECT_ID'] || env['FIREBASE_PROJECT_ID'],
    storageBucket: env['EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET'] || env['REACT_APP_FIREBASE_STORAGE_BUCKET'] || env['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'] || env['FIREBASE_STORAGE_BUCKET'],
    messagingSenderId: env['EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'] || env['REACT_APP_FIREBASE_MESSAGING_SENDER_ID'] || env['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'] || env['FIREBASE_MESSAGING_SENDER_ID'],
    appId: env['EXPO_PUBLIC_FIREBASE_APP_ID'] || env['REACT_APP_FIREBASE_APP_ID'] || env['NEXT_PUBLIC_FIREBASE_APP_ID'] || env['FIREBASE_APP_ID'],
  };

  if (flattened.apiKey && flattened.projectId) return flattened;
  return null;
}

function getFirebaseConfig() {
  const expo = readExpoConfig();
  if (expo) return expo;

  const envCfg = readEnvConfig();
  if (envCfg) return envCfg;

  return null;
}

let app: any = null;
let db: any = null;
let isInitialized = false;

function tryInit(cfg?: any) {
  const config = cfg ?? getFirebaseConfig();
  if (!config) return false;
  try {
    if (!getApps().length) {
      app = initializeApp(config);
      db = getFirestore(app);
      isInitialized = true;
      console.log('Firebase initialized (web/Expo) using discovered configuration.');
    }
    return true;
  } catch (e) {
    console.warn('Failed to initialize Firebase:', e);
    return false;
  }
}

// Attempt initialization at module load (best-effort)
tryInit();

/**
 * Ensure firebase is initialized at runtime. Useful when app.json extra is not available
 * at import time (some web/dev setups). Returns true if initialized.
 */
export async function ensureInitialized() {
  if (isInitialized && getApps().length) return true;

  const cfg = getFirebaseConfig();
  if (cfg) {
    console.log('ensureInitialized: config found via getFirebaseConfig');
    return tryInit(cfg);
  }

  // Try dynamic import of local app.json (works in web dev where Constants may be empty)
  try {
    const appJson = await import('../../app.json');
    const parsed = appJson?.expo?.extra?.firebase;
    if (parsed) {
      console.log('ensureInitialized: found firebase config in app.json via dynamic import');
      return tryInit(parsed);
    }
  } catch (e) { /* ignore */ }

  // Try environment variables via process.env (safe across environments)
  try {
    const envCfg = readEnvConfig();
    if (envCfg) {
      console.log('ensureInitialized: found firebase config via process.env');
      return tryInit(envCfg);
    }
  } catch (e) { /* ignore */ }

  // Check for global-injected config (e.g., window.__FIREBASE_CONFIG__)
  if (typeof window !== 'undefined' && (window as any).__FIREBASE_CONFIG__) {
    console.log('ensureInitialized: found firebase config in window.__FIREBASE_CONFIG__');
    return tryInit((window as any).__FIREBASE_CONFIG__);
  }

  console.warn('Firebase not initialized: no config found. Set expo.extra.firebase in app.json, or provide env vars like EXPO_PUBLIC_FIREBASE_API_KEY. KHS realtime will be disabled until configuration is provided.');
  return false;
}

export function getDb() { return db; }
export { app, db, isInitialized };

// default export to satisfy expo-router route scanner for files in `app/`
export default undefined;
