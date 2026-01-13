import { Image } from 'expo-image';
import { Platform, StyleSheet, View, TouchableOpacity, ScrollView, RefreshControl, Alert, Modal, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState, useEffect, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { ThemedText } from '../../components/themed-text';
import { ThemedView } from '../../components/themed-view';
import { Link, useRouter } from 'expo-router';
import api, { resolveAndSetApiUrl } from '../lib/api';
import * as ExpoNotifications from 'expo-notifications';
import { startForegroundNotificationHandler } from '../lib/notifications';
import { Ionicons, MaterialIcons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import { getUser } from '../lib/auth';
import { performLogout } from '../lib/session';
import * as Animatable from 'react-native-animatable';

export default function HomeScreen() {
  const [user, setUser] = useState<any>(null);
  const [summary, setSummary] = useState({
    tasks_undone: 0,
    messages_unread: 0,
    presensi_new: 0,
    schedules_today: 0,
    ipk: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [todaySchedule, setTodaySchedule] = useState<any[]>([]);
  const [noticeModalVisible, setNoticeModalVisible] = useState(false);
  const [noticeCounts, setNoticeCounts] = useState({ unread_tasks: 0, unread_messages: 0, academic_infos: 0 });
  const [presensiPending, setPresensiPending] = useState(false);
  const [tasksNewCount, setTasksNewCount] = useState<number>(0);
  const [quickActions] = useState([
    { id: 1, title: 'Presensi', icon: 'fingerprint', color: '#007AFF', screen: '/presensi' },
    { id: 2, title: 'Tugas', icon: 'assignment', color: '#FF9500', screen: '/tasks' },
    { id: 3, title: 'Jadwal', icon: 'schedule', color: '#34C759', screen: '/schedules' },
    { id: 4, title: 'Nilai', icon: 'grade', color: '#FF2D55', screen: '/khs' },
  ]);

  useSummaryPoll(setTasksNewCount);

  // Auto-clear small tasks banner after some time
  useEffect(() => {
    if (tasksNewCount > 0) {
      const t = setTimeout(() => setTasksNewCount(0), 10_000);
      return () => clearTimeout(t);
    }
  }, [tasksNewCount]);
  const router = useRouter();

  const isFocused = useIsFocused();

  const dashboardInProgressRef = useRef(false);
  const lastDashboardFetchRef = useRef<number>(0);

  useEffect(() => {
    loadDashboardData();
    setGreeting(getGreeting());

    // Setup notification handlers: foreground popup and background response
    const unsubForeground = startForegroundNotificationHandler(router);
    const responseListener = ExpoNotifications.addNotificationResponseReceivedListener((response: any) => {
      try {
        const data = response?.notification?.request?.content?.data || {};
        const body = response?.notification?.request?.content?.body || data?.message || '';
        const scheduleIds = data?.schedule_ids ?? (data?.schedule_id ? [data?.schedule_id] : []);

        if ((data?.type === 'schedule') || (scheduleIds && scheduleIds.length)) {
          const q = scheduleIds && scheduleIds.length ? `&highlight_ids=${encodeURIComponent(JSON.stringify(scheduleIds))}` : '';
          router.push((`/(tabs)/schedules?view=sheet${q}`) as any);
          return;
        }

        const encoded = encodeURIComponent(String(body));
        router.push((`/(tabs)/notification?message=${encoded}`) as any);
      } catch (e) {
        // ignore
      }
    });

    return () => {
      try { unsubForeground && unsubForeground(); } catch (e) { /* ignore */ }
      try { responseListener.remove(); } catch (e) { /* ignore */ }
    };
  }, []);

  // Re-load user data when screen regains focus (ensures updated profile photo/name are reflected)
  useEffect(() => {
    if (isFocused) {
      loadDashboardData();
    }
  }, [isFocused]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Selamat Pagi';
    if (hour < 15) return 'Selamat Siang';
    if (hour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  };

  const loadDashboardData = async () => {
    // Prevent overlapping or rapid repeated runs
    if (dashboardInProgressRef.current) {
      console.log('loadDashboardData: already running, skipping');
      return;
    }
    if (Date.now() - lastDashboardFetchRef.current < 3000) {
      console.log('loadDashboardData: called too soon after previous run, skipping');
      return;
    }

    dashboardInProgressRef.current = true;
    try {
      setLoading(true);

      // Ensure API base URL is resolved for this environment before making API calls
      try {
        const resolved = await resolveAndSetApiUrl();
        if (!resolved.selected && Platform.OS === 'web') {
          console.warn('API not resolved for web; skipping /summary and /schedules/today to avoid long timeouts');
          // set safe defaults and skip remote calls
          setSummary(prev => ({ ...prev, tasks_undone: 0, messages_unread: 0, presensi_new: 0, schedules_today: 0, ipk: 0, courses_count: 0 }));
          setNoticeCounts({ unread_tasks: 0, unread_messages: 0, academic_infos: 0 });
          setTodaySchedule([]);
          return;
        }
      } catch (e) {
        console.warn('API resolution attempt failed', e);
      }

      // Load local user immediately (fast) and show name/photo even if other APIs fail
      const userData = await getUser();
      setUser(userData);

      // if user must change password, force redirect to change-password screen
      if (userData?.must_change_password) {
        router.replace('/change-password');
        return;
      }

      // Fetch remaining dashboard data, but handle each endpoint separately so one failure won't block the rest
      try {
        // Use a short timeout to fail fast when backend/CORS not responding
        const summaryResp = await api.get('/summary', { timeout: 5000 });
        const s = summaryResp.data || {};
        // If current user is 'dosen', do not show tasks count
        if (userData?.role === 'dosen') {
          // keep other summary fields but zero out tasks_undone on dashboard
          setSummary(prev => ({ ...prev, ...s, tasks_undone: 0 }));
        } else {
          setSummary(prev => ({ ...prev, ...s }));
        }

        // Map to unified keys (backend may return different property names)
        const counts = {
          unread_tasks: s.unread_tasks ?? s.tasks_undone ?? 0,
          unread_messages: s.unread_messages ?? s.messages_unread ?? 0,
          academic_infos: s.academic_infos ?? s.messages_academic_unread ?? 0,
        };

        // Ensure tasks notice hidden for dosen
        if (userData?.role === 'dosen') {
          counts.unread_tasks = 0;
        }

        setNoticeCounts(counts);

        // Check whether mahasiswa has performed presensi today; if not, show dashboard reminder
        try {
          if (userData?.role !== 'dosen') {
            try {
              const presResp = await api.get('/presensi', { timeout: 5000 });
              const presPayload = presResp.data;
              const list = Array.isArray(presPayload) ? presPayload : (presPayload.items || []);
              const hasToday = list.some((i: any) => dayjs(i.created_at).isSame(dayjs(), 'day'));
              setPresensiPending(!hasToday);

              // If mahasiswa hasn't performed presensi today, schedule an immediate local notification (once per day)
              if (!hasToday) {
                try {
                  const todayKey = `presensi.notified:${dayjs().format('YYYY-MM-DD')}`;
                  const already = await AsyncStorage.getItem(todayKey);
                  if (!already) {
                    // schedule a local notification (fallback to web Notification API when necessary)
                    try {
                      if (Platform.OS === 'web' || typeof (ExpoNotifications as any)?.scheduleNotificationAsync !== 'function') {
                        if (typeof window !== 'undefined' && 'Notification' in window) {
                          if (Notification.permission === 'granted') {
                            new Notification('⏰ Jangan lupa Presensi', { body: 'Anda belum melakukan presensi hari ini' });
                          } else if (Notification.permission !== 'denied') {
                            const perm = await Notification.requestPermission();
                            if (perm === 'granted') new Notification('⏰ Jangan lupa Presensi', { body: 'Anda belum melakukan presensi hari ini' });
                          }
                        }
                      } else {
                        await ExpoNotifications.scheduleNotificationAsync({ content: { title: '⏰ Jangan lupa Presensi', body: 'Anda belum melakukan presensi hari ini' }, trigger: null });
                      }
                    } catch (e) {
                      console.warn('presensi notification failed', e);
                    }

                    // mark notified for today to avoid duplicates
                    try { await AsyncStorage.setItem(todayKey, '1'); } catch (e) { /* ignore */ }
                  }
                } catch (e) {
                  console.debug('failed to mark presensi notified', e);
                }
              }
            } catch (e) {
              console.debug('Failed to check presensi status', e);
              // Do not set pending flag on failure to avoid false positives
              setPresensiPending(false);
            }
          } else {
            setPresensiPending(false);
          }
        } catch (e) {
          // ignore
        }

        // Notify students immediately on login/start if new tasks arrived since last stored summary
        try {
          if (userData?.role !== 'dosen') {
            try {
              const rawLast = await AsyncStorage.getItem('summary.last');
              const prev = rawLast ? JSON.parse(rawLast) : { tasks_for_me: 0 };
              const prevCount = Number(prev.tasks_for_me ?? prev.tasks_undone ?? 0);
              const currCount = Number(s.tasks_for_me ?? s.tasks_undone ?? 0);
              const delta = currCount - prevCount;
              if (delta > 0) {
                // schedule a local notification (fallback to web Notification API when necessary)
                try {
                  if (Platform.OS === 'web' || typeof (ExpoNotifications as any)?.scheduleNotificationAsync !== 'function') {
                    if (typeof window !== 'undefined' && 'Notification' in window) {
                      if (Notification.permission === 'granted') {
                        new Notification('📚 Tugas Baru', { body: `${delta} tugas baru masuk` });
                      } else if (Notification.permission !== 'denied') {
                        const perm = await Notification.requestPermission();
                        if (perm === 'granted') new Notification('📚 Tugas Baru', { body: `${delta} tugas baru masuk` });
                      }
                    }
                  } else {
                    await ExpoNotifications.scheduleNotificationAsync({ content: { title: '📚 Tugas Baru', body: `${delta} tugas baru masuk` }, trigger: null });
                  }
                } catch (e) {
                  console.warn('task notification failed', e);
                }

                try { setTasksNewCount(delta); } catch (e) { /* ignore */ }
              }
            } catch (e) {
              // ignore failures reading local summary
            }
          }
        } catch (e) {
          // ignore
        }

        // Mark time of last summary fetch so poll skips redundant immediate check
        AsyncStorage.setItem('summary.lastFetchAt', String(Date.now())).catch(() => {});

        // Persist latest summary snapshot for future comparisons
        try {
          AsyncStorage.setItem('summary.last', JSON.stringify({ tasks_undone: s.tasks_undone ?? 0, messages_unread: s.messages_unread ?? 0, presensi_new: s.presensi_new ?? 0 })).catch(() => {});
        } catch (e) {
          // ignore
        }

        const totalNotices = (counts.unread_tasks || 0) + (counts.unread_messages || 0) + (counts.academic_infos || 0);
        if (totalNotices > 0 || (presensiPending && userData?.role !== 'dosen')) {
          setNoticeModalVisible(true);
        }
      } catch (err) {
        console.warn('Failed to load summary', err);
        setSummary(prev => ({ ...prev, tasks_undone: 0, messages_unread: 0, presensi_new: 0, schedules_today: 0, ipk: 0, courses_count: 0 }));
        setNoticeCounts({ unread_tasks: 0, unread_messages: 0, academic_infos: 0 });
      }

      // KHS summary disabled on dashboard (removed per request)
      // If in future you want to show IPK/courses here, re-enable a single source of truth (backend or Firestore) and map accordingly.


      try {
        // request today's schedules filtered by user kelas when available
        const params: any = {};
        if (userData?.role === 'mahasiswa' && userData?.kelas) params.kelas = userData.kelas;
        const scheduleResp = await api.get('/schedules/today', { timeout: 5000, params });
        setTodaySchedule(scheduleResp.data || []);
      } catch (err) {
        console.warn('Failed to load today schedules', err);
        setTodaySchedule([]);
      }
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
      dashboardInProgressRef.current = false;
      lastDashboardFetchRef.current = Date.now();
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const confirmLogout = () => {
    console.log('confirmLogout invoked');

    // Web's Alert may not support multiple buttons; use window.confirm as a fallback
    if (Platform.OS === 'web') {
      console.log('confirmLogout: using web confirm');
      const ok = window.confirm('Anda yakin ingin keluar?');
      if (!ok) return;
      (async () => {
        console.log('confirm dialog: Logout confirmed (web)');
        try {
          const res = await performLogout(router);
          if (!res) Alert.alert('Logout Gagal', 'Terjadi kesalahan saat logout');
        } catch (e) {
          console.warn('confirmLogout: performLogout threw', e);
          Alert.alert('Logout Gagal', 'Terjadi kesalahan saat logout');
        }
      })();
      return;
    }

    console.log('confirmLogout: using native Alert');
    Alert.alert('Logout', 'Anda yakin ingin keluar?', [
      { text: 'Batal', style: 'cancel' },
      { 
        text: 'Logout', 
        style: 'destructive',
        onPress: async () => {
          console.log('confirm dialog: Logout pressed');
          try {
            const ok = await performLogout(router);
            if (!ok) Alert.alert('Logout Gagal', 'Terjadi kesalahan saat logout');
          } catch (e) {
            console.warn('confirmLogout: performLogout threw', e);
            Alert.alert('Logout Gagal', 'Terjadi kesalahan saat logout');
          }
        }
      }
    ]);
  };

  const StatsCard = ({ icon, value, label, color }: any) => (
    <Animatable.View 
      animation="fadeInUp"
      duration={500}
      style={[styles.statCard, { borderLeftColor: color }]}
    >
      <View style={[styles.statIconContainer, { backgroundColor: color + '20' }]}>
        <MaterialIcons name={icon} size={24} color={color} />
      </View>
      <View style={styles.statContent}>
        <ThemedText type="title" style={styles.statValue}>{value}</ThemedText>
        <ThemedText type="caption" style={styles.statLabel}>{label}</ThemedText>
      </View>
    </Animatable.View>
  );

  const QuickActionButton = ({ title, icon, color, screen }: any) => (
    <Link href={screen} asChild>
      <TouchableOpacity style={styles.quickActionButton}>
        <View style={[styles.quickActionIcon, { backgroundColor: color + '20' }]}>
          <MaterialIcons name={icon} size={28} color={color} />
        </View>
        <ThemedText type="caption" style={styles.quickActionText}>{title}</ThemedText>
      </TouchableOpacity>
    </Link>
  );

  const ScheduleItem = ({ item }: any) => (
    <View style={styles.scheduleItem}>
      <View style={[styles.scheduleTimeContainer, { backgroundColor: '#007AFF20' }]}>
        <ThemedText type="defaultSemiBold" style={styles.scheduleTime}>
          {item.time}
        </ThemedText>
      </View>
      <View style={styles.scheduleDetails}>
        <ThemedText type="defaultSemiBold" style={styles.scheduleCourse}>
          {item.course}
        </ThemedText>
        <ThemedText type="caption" style={styles.scheduleRoom}>
          {item.room} • {item.lecturer}
        </ThemedText>
      </View>
      <MaterialIcons name="chevron-right" size={24} color="#C7C7CC" />
    </View>
  );

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header Section */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Animatable.View animation="fadeInRight" duration={600}>
            <ThemedText type="title" style={styles.greeting}>{greeting}</ThemedText>
            <ThemedText type="title" style={styles.fullName}>{user?.name || 'Mahasiswa'}</ThemedText>
            <ThemedText type="caption" style={styles.date}>
              {new Date().toLocaleDateString('id-ID', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </ThemedText>

            {/* Show address if available */}
            {user?.alamat ? (
              <ThemedText type="caption" style={styles.address}>{user.alamat}</ThemedText>
            ) : null}
          </Animatable.View>
          <View style={styles.headerRight}>
            <TouchableOpacity onPress={() => router.push('/(tabs)/profile')} activeOpacity={0.8}>
              {user?.foto_url ? (
                <Image source={{ uri: user.foto_url }} style={styles.profileImage} contentFit="cover" />
              ) : (
                <View style={styles.profilePlaceholder}>
                  <Ionicons name="person" size={32} color="#007AFF" />
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.logoutIconButton}
              onPress={() => { console.log('logout icon pressed'); confirmLogout(); }}
              onLongPress={async () => { console.log('logout icon long pressed -> direct logout'); await performLogout(router); }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              activeOpacity={0.7}
            >
              <Ionicons name="log-out-outline" size={22} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* In-app notification modal */}
        <Modal visible={noticeModalVisible} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <Animatable.View animation="bounceIn" duration={400} style={styles.modalCard}>

              <View style={styles.modalHeader}>
                <View style={styles.headerLeft}>
                  <View style={styles.headerIconContainer}><Ionicons name="notifications" size={18} color="#FFF" /></View>
                  <ThemedText type="title" style={styles.modalTitle}>Pemberitahuan</ThemedText>
                </View>
                <TouchableOpacity style={styles.closeButton} onPress={() => setNoticeModalVisible(false)} accessibilityLabel="Tutup pemberitahuan">
                  <Ionicons name="close" size={18} color="#333" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalList}>
                {user?.role !== 'dosen' && noticeCounts.unread_tasks > 0 && (
                  <View style={styles.modalListRow}>
                    <View style={[styles.itemIconContainer, { backgroundColor: '#FF950020' }]}>
                      <MaterialIcons name="assignment" size={18} color="#FF9500" />
                    </View>
                    <ThemedText style={styles.modalListItem}>{noticeCounts.unread_tasks} tugas belum dikerjakan</ThemedText>
                  </View>
                )}

                {noticeCounts.unread_messages > 0 && (
                  <View style={styles.modalListRow}>
                    <View style={[styles.itemIconContainer, { backgroundColor: '#007AFF20' }]}>
                      <MaterialIcons name="mail" size={18} color="#007AFF" />
                    </View>
                    <ThemedText style={styles.modalListItem}>{noticeCounts.unread_messages} pesan baru</ThemedText>
                  </View>
                )}

                {noticeCounts.academic_infos > 0 && (
                  <View style={styles.modalListRow}>
                    <View style={[styles.itemIconContainer, { backgroundColor: '#34C75920' }]}>
                      <MaterialCommunityIcons name="information" size={18} color="#34C759" />
                    </View>
                    <ThemedText style={styles.modalListItem}>{noticeCounts.academic_infos} info akademik terbaru</ThemedText>
                  </View>
                )}

                {user?.role !== 'dosen' && presensiPending && (
                  <View style={styles.modalListRow}>
                    <View style={[styles.itemIconContainer, { backgroundColor: '#5856D620' }]}>
                      <MaterialIcons name="fingerprint" size={18} color="#5856D6" />
                    </View>
                    <ThemedText style={styles.modalListItem}>Anda belum melakukan presensi hari ini</ThemedText>
                  </View>
                )}
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalPrimaryButton} onPress={() => setNoticeModalVisible(false)} accessibilityRole="button">
                  <ThemedText type="defaultSemiBold" style={styles.modalPrimaryButtonText}>OK</ThemedText>
                </TouchableOpacity>
              </View>

            </Animatable.View>
          </View>
        </Modal>

        {/* Stats Overview */}
        <Animatable.View animation="fadeInUp" duration={800} style={styles.statsGrid}>
          {user?.role !== 'dosen' && (
            <StatsCard 
              icon="assignment"
              value={summary.tasks_undone}
              label="Tugas"
              color="#FF9500"
            />
          )}
          <StatsCard 
            icon="mail"
            value={summary.messages_unread}
            label="Pesan"
            color="#34C759"
          />
          <StatsCard 
            icon="fingerprint"
            value={summary.presensi_new}
            label="Presensi"
            color="#5856D6"
          />
          <StatsCard 
            icon="schedule"
            value={summary.schedules_today}
            label="Jadwal"
            color="#FF2D55"
          />
        </Animatable.View>

        {/* Presensi pending banner for mahasiswa */}
        {user?.role !== 'dosen' && presensiPending && (
          <Animatable.View animation="fadeInDown" duration={500} style={styles.presensiBanner}>
            <ThemedText style={styles.presensiBannerText}>⏰ Anda belum melakukan presensi hari ini.</ThemedText>
            <TouchableOpacity style={styles.presensiBannerButton} onPress={() => router.push('/presensi')}>
              <ThemedText type="defaultSemiBold" style={styles.presensiBannerButtonText}>Presensi Sekarang</ThemedText>
            </TouchableOpacity>
          </Animatable.View>
        )}

        {/* Tugas baru banner for mahasiswa (appears briefly and mirrors presensi banner style) */}
        {user?.role !== 'dosen' && tasksNewCount > 0 && (
          <Animatable.View animation="fadeInDown" duration={500} style={styles.taskBanner}>
            <ThemedText style={styles.taskBannerText}>📚 Ada {tasksNewCount} tugas baru.</ThemedText>
            <TouchableOpacity style={styles.taskBannerButton} onPress={() => { setTasksNewCount(0); router.push('/tasks'); }}>
              <ThemedText type="defaultSemiBold" style={styles.taskBannerButtonText}>Lihat Tugas</ThemedText>
            </TouchableOpacity>
          </Animatable.View>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subtitle">Akses Cepat</ThemedText>
          <Link href="/modal">
            <TouchableOpacity>
              <ThemedText type="link">Lihat Semua</ThemedText>
            </TouchableOpacity>
          </Link>
        </View>
        <View style={styles.quickActionsGrid}>
          {quickActions.map((action) => (
            <QuickActionButton key={action.id} {...action} />
          ))}
        </View>
      </View>

      {/* Today's Schedule */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subtitle">Jadwal Hari Ini</ThemedText>
          <Link href="/schedules">
            <TouchableOpacity>
              <ThemedText type="link">Lihat Kalender</ThemedText>
            </TouchableOpacity>
          </Link>
        </View>
        
        {todaySchedule.length > 0 ? (
          <Animatable.View animation="fadeInUp" duration={900}>
            {todaySchedule.slice(0, 3).map((item, index) => (
              <ScheduleItem key={index} item={item} />
            ))}
          </Animatable.View>
        ) : (
          <View style={styles.emptyState}>
            <MaterialIcons name="event-busy" size={48} color="#C7C7CC" />
            <ThemedText type="default" style={styles.emptyText}>
              Tidak ada jadwal hari ini
            </ThemedText>
          </View>
        )}
      </View>





      {/* System Info */}
      <View style={styles.footer}>
        <ThemedText type="caption" style={styles.footerText}>
          <Ionicons name="notifications" size={14} color="#666" /> 
          {' '}Notifikasi aktif • 
          <Ionicons name="sync" size={14} color="#666" style={styles.footerIcon} />
          {' '}Auto-update setiap menit
        </ThemedText>
      </View>
    </ScrollView>
  );
}

// Poll summary and trigger local notification when there are new items
function useSummaryPoll(setTasksNewCount?: (n: number) => void) {
  const last = useRef({ tasks_undone: 0, tasks_for_me: 0, messages_unread: 0, messages_academic_unread: 0, presensi_new: 0 });
  const failures = useRef(0);
  const lastFailureAt = useRef<number | null>(null);
  const mountedRef = useRef(true);

  // helper to schedule a local notification with a safe web fallback
  async function scheduleLocalNotification(content: { title: string; body: string }) {
    try {
      // expo-notifications is not available on web for scheduling in many setups
      if (Platform.OS === 'web' || typeof (ExpoNotifications as any)?.scheduleNotificationAsync !== 'function') {
        // Try using the browser Notification API as a fallback
        if (typeof window !== 'undefined' && 'Notification' in window) {
          try {
            if (Notification.permission === 'granted') {
              new Notification(content.title, { body: content.body });
            } else if (Notification.permission !== 'denied') {
              const perm = await Notification.requestPermission();
              if (perm === 'granted') new Notification(content.title, { body: content.body });
            }
          } catch (e) {
            console.warn('web notification fallback failed', String(e));
          }
        } else {
          console.warn('local notifications not available on this platform');
        }
        return;
      }

      await ExpoNotifications.scheduleNotificationAsync({ content, trigger: null });
    } catch (e: any) {
      console.warn('scheduleLocalNotification failed', String(e));
    }
  }

  useEffect(() => {
    mountedRef.current = true;

    async function loadLast() {
      try {
        const raw = await AsyncStorage.getItem('summary.last');
        if (raw) {
          const parsed = JSON.parse(raw);
          last.current = {
            tasks_undone: parsed.tasks_undone ?? 0,
            tasks_for_me: parsed.tasks_for_me ?? 0,
            messages_unread: parsed.messages_unread ?? 0,
            messages_academic_unread: parsed.messages_academic_unread ?? 0,
            presensi_new: parsed.presensi_new ?? 0,
          };
        }
      } catch (e) {
        // ignore
      }
    }

    async function saveLast(data: any) {
      try {
        await AsyncStorage.setItem('summary.last', JSON.stringify(data));
      } catch (e) {
        // ignore
      }
    }

    // Poll loop with backoff on repeated failures
    let cancelled = false;
    const baseInterval = 60_000; // 1 minute
    const backoffInterval = 5 * 60_000; // 5 minutes

    async function checkOnce() {
      if (!mountedRef.current || cancelled) return;

      // If we've had repeated recent failures, skip check until backoff expires
      if (failures.current >= 3 && lastFailureAt.current && (Date.now() - lastFailureAt.current) < backoffInterval) {
        // schedule next attempt at backoff expiry
        const msLeft = backoffInterval - (Date.now() - lastFailureAt.current);
        setTimeout(checkOnce, Math.max(msLeft, 1000));
        return;
      }

      try {
        // Avoid running if dashboard just fetched summary recently
        try {
          const rawAt = await AsyncStorage.getItem('summary.lastFetchAt');
          if (rawAt) {
            const lastAt = parseInt(rawAt, 10);
            if (!isNaN(lastAt) && (Date.now() - lastAt) < 5000) {
              // schedule next check after baseInterval
              setTimeout(checkOnce, baseInterval);
              return;
            }
          }
        } catch (e) { /* ignore */ }

        // Use a shorter timeout for summary checks to fail fast when backend/CORS not responding
        const resp = await api.get('/summary', { timeout: 5000 });
        const data = resp.data;
        if (!mountedRef.current || cancelled) return;

        // Reset failure counters on success
        failures.current = 0;
        lastFailureAt.current = null;

        // Use per-user task count when available; fall back to global tasks_undone
        const currTasksForUser = (data.tasks_for_me ?? data.tasks_undone ?? 0);
        const prevTasksForUser = (last.current.tasks_for_me ?? last.current.tasks_undone ?? 0);
        if (currTasksForUser > prevTasksForUser) {
          const localUser = await getUser();
          const delta = currTasksForUser - prevTasksForUser;
          if (localUser?.role !== 'dosen') {
            await scheduleLocalNotification({ title: '📚 Tugas Baru', body: `${delta} tugas baru masuk` });
            try { if (typeof setTasksNewCount === 'function') setTasksNewCount(delta); } catch (e) { /* ignore */ }
          }
        }

        if ((data.messages_unread ?? 0) > (last.current.messages_unread ?? 0)) {
          await scheduleLocalNotification({ title: '✉️ Pesan Baru', body: `${data.messages_unread} pesan belum dibaca` });
        }

        if ((data.messages_academic_unread ?? 0) > (last.current.messages_academic_unread ?? 0)) {
          await scheduleLocalNotification({ title: '📢 Pesan Akademik Baru', body: `${data.messages_academic_unread} pesan akademik baru` });
        }

        if ((data.presensi_new ?? 0) > (last.current.presensi_new ?? 0)) {
          try {
            const localUser = await getUser();
            if (localUser?.role !== 'mahasiswa') {
              await scheduleLocalNotification({ title: '✅ Presensi Baru', body: `${data.presensi_new} presensi baru masuk` });
            } else {
              // For mahasiswa, only notify if the student has NOT performed presensi today
              try {
                const presResp = await api.get('/presensi', { timeout: 5000 });
                const presPayload = presResp.data;
                const list = Array.isArray(presPayload) ? presPayload : (presPayload.items || []);
                const hasToday = list.some((i: any) => dayjs(i.created_at).isSame(dayjs(), 'day'));
                if (!hasToday) {
                  await scheduleLocalNotification({ title: '✅ Presensi Baru', body: `${data.presensi_new} presensi baru masuk` });
                }
              } catch (e) {
                // If presensi check failed, skip notification to avoid false positives
                console.debug('presensi check failed, skipping presensi notification', e);
              }
            }
          } catch (e) {
            // If user fetch failed, fall back to sending notification
            try { await scheduleLocalNotification({ title: '✅ Presensi Baru', body: `${data.presensi_new} presensi baru masuk` }); } catch (err) { /* ignore */ }
          }
        }

        const newLast = {
          tasks_undone: data.tasks_undone ?? 0,
          tasks_for_me: data.tasks_for_me ?? data.tasks_undone ?? 0,
          messages_unread: data.messages_unread ?? 0,
          messages_academic_unread: data.messages_academic_unread ?? 0,
          presensi_new: data.presensi_new ?? 0,
        };

        last.current = newLast;
        await saveLast(newLast);
      } catch (e: any) {
        // Increment failure count and record time
        failures.current += 1;
        lastFailureAt.current = Date.now();

        // Quietly log for debugging, but avoid spamming console on repeated failures
        if (failures.current === 1) {
          console.warn('summary polling: first failure', String(e));
        } else if (failures.current === 3) {
          console.warn('summary polling: multiple failures, backing off to 5 minutes');
        }
      } finally {
        // Schedule next check based on whether we are in backoff
        if (!mountedRef.current || cancelled) return;
        const nextDelay = failures.current >= 3 ? backoffInterval : baseInterval;
        setTimeout(checkOnce, nextDelay);
      }
    }

    loadLast().then(() => { setTimeout(checkOnce, baseInterval); });

    // re-check when app resumes
    let current = AppState.currentState;
    const onChange = (nextState: any) => {
      if (current.match(/inactive|background/) && nextState === 'active') {
        checkOnce().catch(() => {});
      }
      current = nextState;
    };
    const sub = AppState.addEventListener('change', onChange);

    return () => { cancelled = true; mountedRef.current = false; sub.remove(); };
  }, []);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: '#007AFF',
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 30,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
  },
  greeting: {
    fontSize: 28,
    color: '#FFF',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  date: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 14,
  },
  profileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  profilePlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '48%',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statContent: {
    flex: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
  },
  section: {
    paddingHorizontal: 20,
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  quickActionButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#FFF',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 12,
    fontWeight: '500',
  },
  scheduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  scheduleTimeContainer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 16,
  },
  scheduleTime: {
    fontSize: 12,
    color: '#007AFF',
  },
  scheduleDetails: {
    flex: 1,
  },
  scheduleCourse: {
    fontSize: 16,
    marginBottom: 4,
  },
  scheduleRoom: {
    fontSize: 12,
    color: '#666',
  },
  emptyState: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 12,
    color: '#8E8E93',
    textAlign: 'center',
  },
  academicCard: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  academicItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  academicIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  academicDivider: {
    width: 1,
    height: '80%',
    backgroundColor: '#F2F2F7',
    marginHorizontal: 16,
  },

  footer: {
    padding: 20,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  footerText: {
    textAlign: 'center',
    color: '#666',
  },
  footerIcon: {
    marginHorizontal: 4,
  },
  presensiBanner: {
    backgroundColor: '#FFF6E5',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 20,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  presensiBannerText: {
    color: '#7C4D00',
    fontSize: 14,
    flex: 1,
    marginRight: 12,
  },
  presensiBannerButton: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  presensiBannerButtonText: {
    color: '#FFF',
    fontSize: 14,
  },

  taskBanner: {
    backgroundColor: '#EDF7FF',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 20,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderLeftWidth: 4,
    borderLeftColor: '#4F46E5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  taskBannerText: {
    color: '#1E3A8A',
    fontSize: 14,
    flex: 1,
    marginRight: 12,
  },
  taskBannerButton: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  taskBannerButtonText: {
    color: '#FFF',
    fontSize: 14,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoutIconButton: {
    marginLeft: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    padding: 8,
    borderRadius: 8,
  },
  fullName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFF',
    marginTop: 2,
  },
  address: {
    fontSize: 14,
    color: '#FFF',
    marginTop: 6,
  },

  /* Modal styles for in-app notifications */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  closeButton: {
    padding: 6,
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
  },
  modalTitle: {
    fontSize: 17,
    marginBottom: 0,
  },
  modalList: {
    marginBottom: 18,
  },
  modalListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  itemIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  modalListItem: {
    fontSize: 15,
  },
  modalActions: {
    alignItems: 'flex-end',
  },
  modalPrimaryButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  modalPrimaryButtonText: {
    color: '#FFF',
    fontSize: 16,
  },
});