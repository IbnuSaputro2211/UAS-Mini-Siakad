import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

export async function login(nim: string, password: string) {
  // use a slightly shorter timeout for login to fail fast when backend is unreachable
  const resp = await api.post('/auth/login', { nim, password }, { timeout: 5000 });
  const { token, user } = resp.data;
  await AsyncStorage.setItem(TOKEN_KEY, token);
  // Normalize and persist user via setUser so `foto_url` becomes absolute if needed
  await setUser(user);
  return { token, user };
}

export async function logout() {
  try {
    await api.post('/auth/logout');
  } catch (e) {
    // ignore
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function getUser(): Promise<any | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function setUser(user: any) {
  try {
    if (user?.foto_url && user.foto_url.startsWith('/')) {
      const base = (api.defaults.baseURL ?? '').replace(/\/api$/, '');
      user = { ...user, foto_url: `${base}${user.foto_url}` };
    }
  } catch (e) {
    // ignore
  }

  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

// default export to satisfy expo-router route scanner for files in `app/`
export default undefined;
