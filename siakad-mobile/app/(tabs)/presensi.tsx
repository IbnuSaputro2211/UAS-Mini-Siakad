import React, { useEffect, useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  RefreshControl, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert,
  ScrollView,
  Dimensions 
} from 'react-native';
import { ThemedView } from '../../components/themed-view';
import { ThemedText } from '../../components/themed-text';
import api, { resolveAndSetApiUrl } from '../lib/api';
import { getUser } from '../lib/auth';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
import { MaterialIcons } from '@expo/vector-icons';
import { Platform } from 'react-native';

// Install a very early, local suppression for font loading timeouts that may surface
// in this screen when fonts are reloaded during navigation (defensive - global
// suppression exists in `_layout.tsx` but we add a module-local guard to catch
// race conditions where the global handler may not yet be active).
if (typeof window !== 'undefined' && !(window as any).__siakad_font_ignore_initialized_for_presensi) {
  try {
    const handler = function(message: any, source?: string, lineno?: number, colno?: number, errorObj?: any) {
      try {
        const msg = typeof message === 'string' ? message : (errorObj?.message || '');
        const src = source || (errorObj && (errorObj.filename || '')) || '';
        if (typeof msg === 'string' && (msg.includes('timeout') || msg.includes('FontFaceObserver') || msg.includes('fontfaceobserver') || src.includes('fontfaceobserver') || msg.includes('6000ms timeout exceeded'))) {
          console.debug('Ignored font loading error (presensi local handler):', msg, source);
          return true; // suppress
        }
      } catch (e) { /* ignore */ }
      return false;
    };

    (window as any).onerror = handler;
    (window as any).__siakad_font_ignore_initialized_for_presensi = true;
  } catch (e) {
    // ignore
  }
}

type PresensiItem = {
  id: number;
  user_id: number;
  type: string;
  created_at: string;
  note?: string | null;
};

type PresensiAggregate = {
  total_today: number;
  unique_students_today: number;
  total_all: number;
  per_day: { date: string; count: number }[];
};

export default function PresensiScreen() {
  const [items, setItems] = useState<PresensiItem[]>([]);
  const [agg, setAgg] = useState<PresensiAggregate | null>(null);
  const [studentsToday, setStudentsToday] = useState<Array<{user_id:number,name:string|null,count:number,last_at:string}>>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [resolving, setResolving] = useState(false);

  const fetchPresensi = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const u = await getUser();
      setCurrentUser(u || null);
      if (u?.role === 'dosen') {
        const resp = await api.get('/presensi', { params: { date: selectedDate } });
        const data = resp.data as any;
        setAgg(data as PresensiAggregate);
        setStudentsToday(data.students_today || []);
        setItems([]);
      } else {
        const resp = await api.get('/presensi');
        const payload = resp.data;
        const list: PresensiItem[] = Array.isArray(payload) ? payload : payload.items || [];
        setItems(list);
        setAgg(null);
        setStudentsToday([]);
      }
    } catch (e: any) {
      console.warn('Presensi fetch failed', e);

      // Handle timeout / network errors by attempting to resolve API URL and retrying once
      const isTimeout = e?.code === 'ECONNABORTED' || (typeof e?.message === 'string' && e.message.toLowerCase().includes('timeout'));
      const noResponse = !e?.response;

      if ((isTimeout || noResponse) && !resolving) {
        setError('Koneksi ke server terputus atau timeout. Mencoba memperbaiki konfigurasi jaringan...');
        setResolving(true);
        try {
          const result = await resolveAndSetApiUrl();
          console.log('API resolver result', result);
          setResolving(false);
          if (result.selected) {
            // try one more time
            try {
              const u2 = await getUser();
              setCurrentUser(u2 || null);
              if (u2?.role === 'dosen') {
                const resp2 = await api.get('/presensi');
                setAgg(resp2.data as PresensiAggregate);
                setItems([]);
              } else {
                const resp2 = await api.get('/presensi');
                const payload2 = resp2.data;
                const list2: PresensiItem[] = Array.isArray(payload2) ? payload2 : payload2.items || [];
                setItems(list2);
                setAgg(null);
              }
              setError(null);
              setResolving(false);
              return;
            } catch (e2: any) {
              console.warn('Retry after resolver failed', e2);
            }
          } else {
            setError('Gagal menemukan backend yang dapat dijangkau. Periksa koneksi Anda atau atur `expo.extra.apiUrl` di `app.json`.');
          }
        } catch (resErr) {
          setResolving(false);
          setError('Gagal memperbaiki konfigurasi API secara otomatis. Periksa koneksi Anda.');
        }
      } else {
        setError(e?.response?.data?.message || e?.message || 'Unable to fetch presensi');
      }

    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [resolving]);

  useEffect(() => {
    fetchPresensi();
  }, [fetchPresensi]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPresensi();
  }, [fetchPresensi]);

  const hasCheckedInToday = () => {
    return items.some(i => dayjs(i.created_at).isSame(dayjs(), 'day'));
  };

  const handleCheckIn = async () => {
    console.debug('handleCheckIn pressed, currentUser=', currentUser, 'submitting=', submitting);
    if (!currentUser?.id) {
      Alert.alert('Error', 'User tidak ditemukan. Silakan login ulang.');
      return;
    }
    if (submitting) {
      console.debug('Already submitting, ignoring press');
      return;
    }
    if (hasCheckedInToday()) {
      Alert.alert('Sudah Presensi', 'Anda sudah melakukan presensi hari ini');
      return;
    }

    // On web, Alert.alert doesn't reliably invoke button callbacks; use synchronous confirm
    if (Platform.OS === 'web') {
      const ok = typeof window !== 'undefined' ? window.confirm('Apakah Anda yakin ingin melakukan presensi hari ini?') : true;
      if (!ok) return;

      setSubmitting(true);
      try {
        console.debug('Sending presensi POST (web confirm)', { user_id: currentUser.id, type: 'harian' });
        const resp = await api.post('/presensi', { user_id: currentUser.id, type: 'harian' });
        console.debug('Presensi POST success', resp?.data);
        const newItem = resp?.data;
        if (newItem) setItems((prev) => [newItem, ...prev]);
        Alert.alert('Sukses', 'Presensi berhasil dicatat');
        try { await fetchPresensi(); } catch (e) { console.debug('fetchPresensi after check-in failed', e); }
      } catch (e: any) {
        console.error('Check-in failed (web)', e);
        const status = e?.response?.status;
        const dataMsg = e?.response?.data?.message || JSON.stringify(e?.response?.data || e?.message || '');
        Alert.alert('Error saat presensi', status ? `(${status}) ${dataMsg}` : (e?.message || 'Gagal melakukan presensi'));
      } finally {
        setSubmitting(false);
      }

      return;
    }

    // Native path (Alert.confirm with callback)
    Alert.alert(
      'Konfirmasi Presensi',
      'Apakah Anda yakin ingin melakukan presensi hari ini?',
      [
        { text: 'Batal', style: 'cancel' },
        { 
          text: 'Ya, Presensi', 
          onPress: async () => {
            setSubmitting(true);
            try {
              console.debug('Sending presensi POST (native)', { user_id: currentUser.id, type: 'harian' });
              const resp = await api.post('/presensi', { user_id: currentUser.id, type: 'harian' });
              console.debug('Presensi POST success', resp?.data);

              // Optimistically update UI with the created presensi
              try {
                const newItem = resp?.data;
                if (newItem) setItems((prev) => [newItem, ...prev]);
              } catch (e) { /* ignore */ }

              Alert.alert('Sukses', 'Presensi berhasil dicatat');

              // Attempt to refetch to keep data authoritative
              try { await fetchPresensi(); } catch (e) { console.debug('fetchPresensi after check-in failed', e); }
            } catch (e: any) {
              console.error('Check-in failed (native)', e);
              const status = e?.response?.status;
              const dataMsg = e?.response?.data?.message || JSON.stringify(e?.response?.data || e?.message || '');
              Alert.alert(
                'Error saat presensi',
                status ? `(${status}) ${dataMsg}` : (e?.message || 'Gagal melakukan presensi')
              );
            } finally {
              setSubmitting(false);
            }
          }
        }
      ]
    );
  };

const StatCard = ({ iconName, title, value, color }: any) => (
    <View style={[styles.statCard, { borderLeftColor: color }] }>
      <MaterialIcons name={iconName} size={24} color={color} />
      <View style={styles.statContent}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </View>
    </View>
  );

  const PresensiHistoryItem = ({ item }: { item: PresensiItem }) => (
    <View style={styles.historyCard}>
      <View style={styles.historyHeader}>
        <View style={styles.historyLeft}>
          <MaterialIcons name="check-circle" size={20} color="#4CAF50" />
          <View style={styles.historyInfo}>
            <Text style={styles.historyType}>
              {item.type === 'harian' ? 'Presensi Harian' : item.type}
            </Text>
            <Text style={styles.historyDate}>
              {dayjs(item.created_at).locale('id').format('DD MMMM YYYY')}
            </Text>
          </View>
        </View>
        <Text style={styles.historyTime}>
          {dayjs(item.created_at).format('HH:mm')}
        </Text>
      </View>
      {item.note && (
        <View style={styles.noteContainer}>
          <Text style={styles.noteLabel}>Catatan:</Text>
          <Text style={styles.noteText}>{item.note}</Text>
        </View>
      )}
    </View>
  );

  if (loading && !refreshing) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Memuat data presensi...</Text>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView 
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <ThemedText type="title" style={styles.title}>Presensi</ThemedText>
          <Text style={styles.subtitle}>
            {currentUser?.role === 'dosen' 
              ? 'Ringkasan Presensi Mahasiswa' 
              : 'Riwayat Kehadiran Anda'}
          </Text>
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <View style={{ marginTop: 8, flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={async () => {
                  setResolving(true);
                  setError(null);
                  try {
                    const res = await resolveAndSetApiUrl();
                    console.log('manual resolve', res);
                    await fetchPresensi();
                  } catch (e) {
                    console.warn('manual resolve failed', e);
                    setError('Gagal menghubungkan ke server. Silakan coba lagi.');
                  } finally {
                    setResolving(false);
                  }
                }}
                style={[styles.checkinButton, { paddingVertical: 8, paddingHorizontal: 12, alignSelf: 'flex-start' }]}
              >
                {resolving ? <ActivityIndicator color="#FFF" /> : <Text style={[styles.checkinText, { fontSize: 14 }]}>Coba Lagi</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Tombol Presensi untuk Mahasiswa */}
        {currentUser?.role !== 'dosen' && (
          <View style={styles.checkinSection}>
            <Text style={styles.sectionTitle}>Presensi Hari Ini</Text>
            <TouchableOpacity
              style={[
                styles.checkinButton,
                hasCheckedInToday() && styles.checkinButtonDisabled,
                submitting && styles.checkinButtonSubmitting
              ]}
              onPress={handleCheckIn}
              disabled={submitting || hasCheckedInToday()}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <>
                  <MaterialIcons name="check" size={24} color="#FFF" />
                  <Text style={styles.checkinText}>
                    {hasCheckedInToday() 
                      ? 'Sudah Presensi Hari Ini' 
                      : 'Lakukan Presensi Sekarang'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            {hasCheckedInToday() && (
              <Text style={styles.checkinHint}>
                ✅ Anda sudah melakukan presensi hari ini
              </Text>
            )}
          </View>
        )}

        {/* Ringkasan untuk Dosen */}
        {currentUser?.role === 'dosen' && agg && (
          <View style={styles.dosenSection}>
            <Text style={styles.sectionTitle}>Statistik Presensi</Text>
            <View style={styles.statsGrid}>
              <StatCard 
                iconName="calendar-today"
                title="Presensi Hari Ini"
                value={agg.total_today}
                color="#4F46E5"
              />
              <StatCard 
                iconName="people"
                title="Mahasiswa Hadir"
                value={agg.unique_students_today}
                color="#10B981"
              />
              <StatCard 
                iconName="bar-chart"
                title="Total Presensi"
                value={agg.total_all}
                color="#F59E0B"
              />
            </View>

            <View style={styles.chartSection}>
              <Text style={styles.sectionTitle}>Presensi 7 Hari Terakhir</Text>
              <View style={styles.chartContainer}>
                {agg.per_day.slice(0, 7).map((p, index) => (
                  <View key={p.date} style={styles.chartBarContainer}>
                    <View style={styles.chartBarWrapper}>
                      <View 
                        style={[
                          styles.chartBar,
                          { 
                            height: Math.min((p.count / Math.max(...agg.per_day.map(d => d.count))) * 100, 100),
                            backgroundColor: index === 0 ? '#4F46E5' : '#A5B4FC'
                          }
                        ]}
                      />
                    </View>
                    <Text style={styles.chartLabel}>
                      {dayjs(p.date).format('DD/MM')}
                    </Text>
                    <Text style={styles.chartValue}>{p.count}</Text>
                  </View>
                ))}
              </View>
            </View>

            {studentsToday && studentsToday.length > 0 && (
              <View style={styles.adminListSection}>
                <Text style={styles.sectionTitle}>Mahasiswa yang Presensi ({dayjs(selectedDate).format('DD MMM YYYY')})</Text>

                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  <TouchableOpacity
                    onPress={async () => { setSelectedDate(dayjs().subtract(1, 'day').format('YYYY-MM-DD')); await fetchPresensi(); }}
                    style={[{ paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#E5E7EB', borderRadius: 8 }]}
                  >
                    <Text style={{ color: '#111' }}>Kemarin</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => { setSelectedDate(dayjs().format('YYYY-MM-DD')); await fetchPresensi(); }}
                    style={[{ paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#E5E7EB', borderRadius: 8 }]}
                  >
                    <Text style={{ color: '#111' }}>Hari Ini</Text>
                  </TouchableOpacity>
                </View>

                {studentsToday.map((s) => (
                  <View key={s.user_id} style={styles.studentRow}>
                    <Text style={styles.studentName}>{s.name || `#${s.user_id}`}</Text>
                    <Text style={styles.studentMeta}>{s.count}x • {dayjs(s.last_at).format('HH:mm')}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Riwayat Presensi untuk Mahasiswa */}
        {currentUser?.role !== 'dosen' && items.length > 0 && (
          <View style={styles.historySection}>
            <View style={styles.historyHeaderRow}>
              <Text style={styles.sectionTitle}>Riwayat Presensi</Text>
              <Text style={styles.historyCount}>{items.length} presensi</Text>
            </View>
            {items.map((item) => (
              <PresensiHistoryItem key={item.id} item={item} />
            ))}
          </View>
        )}

        {/* Empty State */}
        {currentUser?.role !== 'dosen' && items.length === 0 && !loading && (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="access-time" size={64} color="#9CA3AF" />
            <Text style={styles.emptyTitle}>Belum ada presensi</Text>
            <Text style={styles.emptyText}>
              Lakukan presensi pertama Anda dengan menekan tombol di atas
            </Text>
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#6B7280',
    fontSize: 16,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 16,
    backgroundColor: '#4F46E5',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: '#E0E7FF',
    fontSize: 14,
    marginTop: 4,
  },
  errorContainer: {
    backgroundColor: '#FEE2E2',
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 14,
  },
  checkinSection: {
    padding: 16,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 12,
  },
  checkinButton: {
    backgroundColor: '#4F46E5',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  checkinButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  checkinButtonSubmitting: {
    opacity: 0.8,
  },
  checkinText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  checkinHint: {
    color: '#10B981',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  dosenSection: {
    padding: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: (width - 48) / 2,
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statContent: {
    flex: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F2937',
  },
  statTitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  chartSection: {
    marginTop: 8,
  },
  chartContainer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 200,
  },
  chartBarContainer: {
    alignItems: 'center',
    gap: 8,
  },
  chartBarWrapper: {
    height: 100,
    justifyContent: 'flex-end',
  },
  chartBar: {
    width: 30,
    borderRadius: 6,
  },
  chartLabel: {
    fontSize: 12,
    color: '#6B7280',
  },
  chartValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  adminListSection: {
    marginTop: 16,
  },
  studentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  studentMeta: {
    fontSize: 12,
    color: '#6B7280',
  },
  historySection: {
    padding: 16,
    paddingTop: 0,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyCount: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  historyInfo: {
    gap: 2,
  },
  historyType: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  historyDate: {
    fontSize: 14,
    color: '#6B7280',
  },
  historyTime: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4F46E5',
  },
  noteContainer: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#D1D5DB',
  },
  noteLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 4,
  },
  noteText: {
    fontSize: 14,
    color: '#374151',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
    gap: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6B7280',
  },
  emptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 20,
  },
});