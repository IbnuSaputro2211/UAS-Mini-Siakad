import React, { useEffect, useState } from 'react';
import { 
  SafeAreaView, 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator,
  Dimensions 
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../lib/api';
import dayjs from 'dayjs';
import { getScheduleState, getScheduleLabel, getScheduleColor } from '../lib/scheduleStatus';

const { width } = Dimensions.get('window');

export default function NotificationView() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const raw = (params as any)?.message || '';
  const message = decodeURIComponent(String(raw));
  const rawSchedules = (params as any)?.schedule_ids || '';

  const [schedules, setSchedules] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        if (!rawSchedules) {
          setSchedules([]);
          setLoading(false);
          return;
        }

        const ids = JSON.parse(decodeURIComponent(String(rawSchedules)));
        try {
          const resp = await api.get('/schedules', { params: { ids } });
          setSchedules(resp.data || []);
        } catch (e) {
          setSchedules([]);
        }
      } catch (e) {
        setSchedules([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [rawSchedules]);

  function renderScheduleItem(s: any, index: number) {
    const now = dayjs();
    let date = now;
    for (let i = 0; i < 14; i++) {
      if (date.day() === Number(s.day_of_week)) break;
      date = date.add(1, 'day');
    }
    const start = dayjs(date.format('YYYY-MM-DD') + ' ' + (s.start_time || '00:00:00'));
    const end = dayjs(date.format('YYYY-MM-DD') + ' ' + (s.end_time || '00:00:00'));

    const stateKey = getScheduleState(start, end, now);
    const state = getScheduleLabel(stateKey);
    const stateColor = getScheduleColor(stateKey);

    return (
      <TouchableOpacity 
        key={s.id} 
        style={[
          styles.scheduleCard,
          index === 0 && { marginTop: 8 }
        ]}
        onPress={() => router.push((`/schedule/${s.id}`) as any)}
        activeOpacity={0.7}
      >
        <View style={styles.scheduleHeader}>
          <View style={styles.scheduleTimeBadge}>
            <Ionicons name="time-outline" size={16} color="#2196F3" />
            <Text style={styles.scheduleTimeText}>
              {s.start_time?.slice(0,5)} - {s.end_time?.slice(0,5)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: `${stateColor}15` }]}>
            <Text style={[styles.statusText, { color: stateColor }]}>
              {state}
            </Text>
          </View>
        </View>
        
        <Text style={styles.courseName} numberOfLines={1}>
          {s.nama_matkul}
        </Text>
        
        <View style={styles.scheduleMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="person-outline" size={14} color="#666" />
            <Text style={styles.metaText} numberOfLines={1}>
              {s.dosen || 'Tidak ada dosen'}
            </Text>
          </View>
          
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={14} color="#666" />
            <Text style={styles.metaText} numberOfLines={1}>
              {s.ruang || 'Tidak ada ruang'}
            </Text>
          </View>
        </View>
        
        <View style={styles.scheduleFooter}>
          <Text style={styles.dayText}>
            {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][Number(s.day_of_week)]}
          </Text>
          <Ionicons name="chevron-forward" size={20} color="#999" />
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifikasi</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView 
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Notification Card */}
        <View style={styles.notificationCard}>
          <View style={styles.notificationHeader}>
            <View style={styles.iconContainer}>
              <Ionicons name="notifications" size={24} color="#FFF" />
            </View>
            <View>
              <Text style={styles.notificationTitle}>Pemberitahuan Baru</Text>
              <Text style={styles.notificationTime}>
                {dayjs().format('DD MMM YYYY, HH:mm')}
              </Text>
            </View>
          </View>
          
          <View style={styles.messageContainer}>
            <Text style={styles.messageText}>{message}</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.primaryButton]}
            onPress={() => {
              try {
                if (rawSchedules) {
                  const q = `?view=sheet&highlight_ids=${encodeURIComponent(String(rawSchedules))}&date=${encodeURIComponent(dayjs().format('YYYY-MM-DD'))}`;
                  router.push((`/(tabs)/schedules${q}`) as any);
                } else {
                  router.push('/(tabs)/schedules');
                }
              } catch (e) {
                router.push('/(tabs)/schedules');
              }
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="calendar" size={20} color="#FFF" />
            <Text style={styles.primaryButtonText}>Lihat Kalender</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.secondaryButton]}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color="#2196F3" />
            <Text style={styles.secondaryButtonText}>Kembali</Text>
          </TouchableOpacity>
        </View>

        {/* Schedule Preview */}
        <View style={styles.scheduleSection}>
          <View style={styles.sectionHeader}>
            <Ionicons name="time" size={20} color="#2196F3" />
            <Text style={styles.sectionTitle}>Jadwal Terkait</Text>
          </View>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2196F3" />
              <Text style={styles.loadingText}>Memuat jadwal...</Text>
            </View>
          ) : schedules && schedules.length > 0 ? (
            <View style={styles.scheduleList}>
              {schedules.map(renderScheduleItem)}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={48} color="#CCCCCC" />
              <Text style={styles.emptyStateText}>Tidak ada jadwal terkait</Text>
              <Text style={styles.emptyStateSubtext}>
                Tidak ditemukan jadwal yang terkait dengan notifikasi ini
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECF2',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  headerRightPlaceholder: {
    width: 32,
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  notificationCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 20,
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#2196F3',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  notificationTime: {
    fontSize: 14,
    color: '#666',
  },
  messageContainer: {
    backgroundColor: '#F8F9FC',
    borderRadius: 12,
    padding: 16,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#444',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  primaryButton: {
    backgroundColor: '#2196F3',
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#2196F3',
  },
  secondaryButtonText: {
    color: '#2196F3',
    fontSize: 15,
    fontWeight: '600',
  },
  scheduleSection: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginLeft: 8,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#666',
    fontSize: 14,
  },
  scheduleList: {
    gap: 12,
  },
  scheduleCard: {
    backgroundColor: '#F8F9FC',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9ECF2',
  },
  scheduleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  scheduleTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F4FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  scheduleTimeText: {
    color: '#2196F3',
    fontSize: 13,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  courseName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
    marginBottom: 12,
  },
  scheduleMeta: {
    gap: 8,
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  scheduleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E9ECF2',
  },
  dayText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#999',
    marginTop: 12,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});