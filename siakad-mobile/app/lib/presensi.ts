import api from './api';

export type Presensi = {
  id: number;
  user_id: number;
  type: string;
  created_at: string;
  note?: string | null;
};

export async function listPresensi() {
  const resp = await api.get('/presensi');
  const payload = resp.data;
  return Array.isArray(payload) ? payload as Presensi[] : (payload.items || []) as Presensi[];
}

// default export to satisfy expo-router route scanner for files in `app/`
export default undefined;
