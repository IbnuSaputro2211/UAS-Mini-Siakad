import React, { useEffect, useState } from 'react';
import { 
  View, 
  StyleSheet, 
  ActivityIndicator, 
  Text, 
  FlatList, 
  TouchableOpacity, 
  ScrollView,
  SafeAreaView,
  RefreshControl 
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween';
import 'dayjs/locale/id';
import { getScheduleState } from '../lib/scheduleStatus';
import api from '../lib/api';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialIcons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';

dayjs.extend(isBetween);
dayjs.locale('id');

export default function SchedulesScreen() {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [calendarView, setCalendarView] = useState<'month' | 'week'>('month');
  const [filterStatus, setFilterStatus] = useState<'all' | 'today' | 'upcoming' | 'running'>('all');

  // Sheet-mode (Google Sheet-like weekly view) and params
  const params = useLocalSearchParams();
  const [sheetMode, setSheetMode] = useState<boolean>(false);
  const [highlightIds, setHighlightIds] = useState<number[]>([]);
  const autoSwitchedRef = React.useRef(false);

  useEffect(() => {
    // Make effects idempotent to avoid repeated state updates when params object identity changes
    try {
      const p: any = params;

      // Only update sheet mode if a view param is explicitly provided in the URL
      if (Object.prototype.hasOwnProperty.call(p, 'view')) {
        const newSheetMode = p?.view === 'sheet';
        setSheetMode((prev) => (prev === newSheetMode ? prev : newSheetMode));
      }

      if (p?.highlight_ids) {
        try {
          const parsed = JSON.parse(decodeURIComponent(String(p.highlight_ids)));
          const parsedIds = Array.isArray(parsed) ? parsed.map((x: any) => Number(x)) : [];
          setHighlightIds((prev) => {
            if (prev.length === parsedIds.length && prev.every((v, i) => v === parsedIds[i])) return prev;
            return parsedIds;
          });
        } catch (e) {
          setHighlightIds((prev) => (prev.length === 0 ? prev : []));
        }
      } else {
        setHighlightIds((prev) => (prev.length === 0 ? prev : []));
      }

      if (p?.date) {
        setSelectedDate((prev) => (prev === String(p.date) ? prev : String(p.date)));
      }
    } catch (e) {
      // ignore
    }
    // Only react to relevant param fields (avoid object identity issues)
  }, [params?.view, params?.highlight_ids, params?.date]);

  useEffect(() => {
    loadSchedules();
  }, []);

  const loadSchedules = async () => {
    try {
      setLoading(true);
      // Request all schedules (show both R and NR). Previously we filtered by student's kelas here,
      // but to ensure QA visibility we fetch all classes by default.
      const params: any = {};
      const resp = await api.get('/schedules', { params });
      // debug log to help identify empty API responses
      console.debug('api response /schedules', resp?.status, resp?.data);
      setSchedules(resp.data as any[]);

      // If we have schedules but no 'today' entries show in current view, switch to sheet view once so user sees weekly data
      if (!autoSwitchedRef.current && Array.isArray(resp.data) && resp.data.length > 0 && !sheetMode) {
        console.debug('schedules: found entries, switching to sheet view to show weekly data');
        setSheetMode(true);
        autoSwitchedRef.current = true;
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadSchedules();
  };

  // Map schedules into calendar markings with status
  const markedDates: { [key: string]: any } = {};
  const now = dayjs();

  // Helper functions (hoisted to avoid reference errors)
  function getStatusColor(status: string) {
    switch (status) {
      case 'running': return '#FF9500';
      case 'today': return '#34C759';
      case 'finished': return '#8E8E93';
      default: return '#007AFF';
    }
  }

  function getStatusText(status: string) {
    switch (status) {
      case 'running': return 'Sedang Berlangsung';
      case 'today': return 'Hari Ini';
      case 'finished': return 'Selesai';
      default: return 'Akan Datang';
    }
  }

  // Process schedules for calendar
  const processedSchedules = schedules.map((s) => {
    const today = dayjs();
    const dow = Number(s.day_of_week);
    
    // Find next occurrence
    let date = today;
    for (let i = 0; i < 14; i++) {
      if (date.day() === dow) break;
      date = date.add(1, 'day');
    }

    const start = dayjs(date.format('YYYY-MM-DD') + ' ' + (s.start_time || '00:00:00'));
    const end = dayjs(date.format('YYYY-MM-DD') + ' ' + (s.end_time || '00:00:00'));

    // Determine state using centralized util to ensure consistent, tested logic
    let state = getScheduleState(start, end, now);

    const key = date.format('YYYY-MM-DD');
    
    if (!markedDates[key]) {
      markedDates[key] = {
        dots: [],
        customStyles: {
          container: {
            backgroundColor: state === 'today' ? '#E6F4FE' : undefined,
            borderRadius: 8,
          }
        }
      };
    }

    // Add dot for this schedule
    const dotColor = getStatusColor(state);
    markedDates[key].dots.push({ key: `s-${s.id}`, color: dotColor });

    // Mark selected date
    if (key === selectedDate) {
      markedDates[key].selected = true;
      markedDates[key].selectedColor = '#007AFF';
    }

    // Mark today
    if (date.isSame(now, 'day')) {
      markedDates[key].marked = true;
    }

    return {
      ...s,
      next_occurrence: date.format('YYYY-MM-DD'),
      next_date: date,
      state,
      dotColor,
    };
  });

  // Filter schedules based on selected date and status
  const filteredSchedules = processedSchedules.filter((s) => {
    if (filterStatus === 'today') return s.state === 'today' || s.next_date.isSame(now, 'day');
    if (filterStatus === 'running') return s.state === 'running';
    if (filterStatus === 'upcoming') return s.state === 'upcoming';
    if (selectedDate !== 'all') return s.next_occurrence === selectedDate;
    return true;
  }).sort((a, b) => {
    const timeA = dayjs(`${a.next_occurrence} ${a.start_time}`);
    const timeB = dayjs(`${b.next_occurrence} ${b.start_time}`);
    return timeA.diff(timeB);
  });

  // Prepare data structures for sheet view (week columns Mon-Fri)
  const schedulesByDow: { [key: number]: any[] } = {0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []};
  schedules.forEach((s) => {
    const dow = Number(s.day_of_week);
    schedulesByDow[dow] = schedulesByDow[dow] || [];
    schedulesByDow[dow].push(s);
  });

  // compute week days for selectedDate (Monday..Friday)
  let monday = dayjs(selectedDate).startOf('week').add(1, 'day');
  // handle case where startOf('week') + 1 might push to next week if locale differs
  if (monday.day() !== 1) {
    // find previous Monday
    monday = dayjs(selectedDate).subtract((dayjs(selectedDate).day() + 6) % 7, 'day');
  }

  const weekDays = Array.from({ length: 5 }).map((_, i) => {
    const date = monday.add(i, 'day');
    return {
      dow: date.day(),
      date: date.format('YYYY-MM-DD'),
      name: date.format('ddd'),
      dateLabel: date.format('DD MMM'),
      isToday: date.isSame(now, 'day'),
    };
  });


  // helper to adapt existing highlight state (function created below)

  const StatusBadge = ({ status }: { status: string }) => {
    const color = getStatusColor(status);
    return (
      <View style={[styles.statusBadge, { backgroundColor: `${color}20` }]}>
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={[styles.statusText, { color }]}>
          {getStatusText(status)}
        </Text>
      </View>
    );
  };

  type FilterValue = 'all' | 'today' | 'upcoming' | 'running';

const FilterButton = ({ label, value, icon }: { label: string; value: FilterValue; icon: React.ComponentProps<typeof MaterialIcons>['name'] }) => (
    <TouchableOpacity
      style={[styles.filterButton, filterStatus === value && styles.filterButtonActive]}
      onPress={() => setFilterStatus(value)}
    >
      <MaterialIcons 
        name={icon} 
        size={20} 
        color={filterStatus === value ? '#007AFF' : '#666'} 
      />
      <Text style={[styles.filterButtonText, filterStatus === value && styles.filterButtonTextActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderScheduleItem = ({ item, index }: { item: any, index: number }) => (
    <Animatable.View 
      animation="fadeInUp" 
      duration={600} 
      delay={index * 100}
      style={styles.scheduleCard}
    >
      <View style={styles.scheduleHeader}>
        <View style={styles.scheduleTimeContainer}>
          <MaterialIcons name="schedule" size={18} color="#007AFF" />
          <Text style={styles.scheduleTime}>
            {item.start_time?.slice(0, 5)} - {item.end_time?.slice(0, 5)}
          </Text>
        </View>
        <StatusBadge status={item.state} />
      </View>

      <View style={styles.scheduleContent}>
        <View style={styles.courseInfo}>
          <MaterialIcons name="school" size={20} color="#1C1C1E" />
          <Text style={styles.courseName}>{item.nama_matkul}</Text>
        </View>
        
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <MaterialIcons name="person" size={16} color="#666" />
            <Text style={styles.detailText}>{item.dosen}</Text>
          </View>
          
          <View style={styles.detailItem}>
            <MaterialCommunityIcons name="door" size={16} color="#666" />
            <Text style={styles.detailText}>{item.ruang}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <FontAwesome5 name="calendar" size={14} color="#666" />
            <Text style={styles.detailText}>
              {dayjs(item.next_occurrence).format('dddd, DD MMMM YYYY')}
            </Text>
          </View>
          
          <View style={styles.detailItem}>
            <Ionicons name="time" size={16} color="#666" />
            <Text style={styles.detailText}>{item.sks || '3'} SKS</Text>
          </View>
        </View>
      </View>

      <View style={styles.scheduleFooter}>
        <TouchableOpacity style={styles.actionButton}>
          <Ionicons name="location-outline" size={18} color="#007AFF" />
          <Text style={styles.actionButtonText}>Lokasi</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.actionButton}>
          <Ionicons name="document-text-outline" size={18} color="#34C759" />
          <Text style={styles.actionButtonText}>Materi</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.actionButton}>
          <MaterialIcons name="assignment" size={18} color="#FF9500" />
          <Text style={styles.actionButtonText}>Tugas</Text>
        </TouchableOpacity>
      </View>
    </Animatable.View>
  );

  const EmptyState = () => (
    <View style={styles.emptyState}>
      <MaterialIcons name="event-busy" size={80} color="#E5E5EA" />
      <Text style={styles.emptyTitle}>Tidak ada jadwal</Text>
      <Text style={styles.emptyText}>
        {filterStatus === 'today' 
          ? 'Tidak ada jadwal untuk hari ini' 
          : `Tidak ada jadwal pada ${dayjs(selectedDate).format('DD MMMM YYYY')}`
        }
      </Text>
      <TouchableOpacity 
        style={styles.emptyButton}
        onPress={() => setFilterStatus('all')}
      >
        <Text style={styles.emptyButtonText}>Lihat Semua Jadwal</Text>
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Memuat jadwal...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView 
        style={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Jadwal Perkuliahan</Text>
            <Text style={styles.headerSubtitle}>
              {dayjs().format('dddd, DD MMMM YYYY')}
            </Text>
          </View>
          <TouchableOpacity style={styles.viewToggle} onPress={() => setSheetMode(!sheetMode)} accessibilityRole="button">
            <MaterialIcons 
              name={sheetMode ? 'grid-view' : (calendarView === 'month' ? 'view-week' : 'calendar-today')} 
              size={24} 
              color="#007AFF" 
            />
          </TouchableOpacity>
        </View>

        {/* Calendar */}
        <View style={styles.calendarContainer}>
          {/* If view=sheet via params or UI toggle, render sheet-style weekly grid */}
          {(sheetMode) ? (
            <View style={styles.sheetContainer}>
              {/* Week header */}
              <View style={styles.sheetHeader}>
                {weekDays.map((d) => (
                  <View key={d.date} style={[styles.sheetDayHeader, d.isToday && styles.sheetTodayHeader]}>
                    <Text style={[styles.sheetDayName, d.isToday && styles.sheetTodayText]}>{d.name}</Text>
                    <Text style={[styles.sheetDayDate, d.isToday && styles.sheetTodayText]}>{d.dateLabel}</Text>
                  </View>
                ))}
              </View>

              {/* Day columns */}
              <View style={styles.sheetBody}>
                {weekDays.map((d) => (
                  <View key={d.date} style={[styles.sheetDayColumn, d.isToday && styles.sheetTodayColumn]}>
                    {schedulesByDow[d.dow].length === 0 ? (
                      <Text style={styles.noScheduleText}>-</Text>
                    ) : (
                      schedulesByDow[d.dow].map((s: any) => {
                        const start = dayjs(d.date + ' ' + (s.start_time || '00:00:00'));
                        const end = dayjs(d.date + ' ' + (s.end_time || '00:00:00'));
                        let state: 'finished'|'running'|'today'|'upcoming' = 'upcoming';
                        const now = dayjs();
                        if (now.isAfter(end)) state = 'finished';
                        else if (now.isBetween(start, end, null, '[]')) state = 'running';
                        else if (start.isSame(now, 'day') && start.isAfter(now)) state = 'today';

                        const isHighlighted = highlightIds.includes(s.id);

                        return (
                          <View key={s.id} style={[styles.sheetCard, isHighlighted && styles.sheetCardHighlighted, state === 'finished' && styles.sheetCardFinished, state === 'running' && styles.sheetCardRunning, (state === 'today' || (!now.isAfter(end) && start.isSame(now, 'day') && end.isAfter(now) && state === 'upcoming')) && styles.sheetCardUpcoming]}>
                            <Text style={styles.sheetCourseName}>{s.nama_matkul}</Text>
                            <Text style={styles.sheetMeta}>{(s.start_time||'--').slice(0,5)} - {(s.end_time||'--').slice(0,5)} • {s.ruang}</Text>
                            <Text style={styles.sheetMeta}>{s.dosen}</Text>
                          </View>
                        );
                      })
                    )}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <Calendar
              current={selectedDate}
              onDayPress={(day) => {
                setSelectedDate(day.dateString);
                setFilterStatus('all');
              }}
              markedDates={{
                ...markedDates,
                [selectedDate]: {
                  ...markedDates[selectedDate],
                  selected: true,
                  selectedColor: '#007AFF',
                }
              }}
              markingType={'multi-dot'}
              theme={{
                calendarBackground: '#FFF',
                selectedDayBackgroundColor: '#007AFF',
                selectedDayTextColor: '#FFF',
                todayTextColor: '#007AFF',
                dayTextColor: '#1C1C1E',
                textDisabledColor: '#C7C7CC',
                arrowColor: '#007AFF',
                monthTextColor: '#1C1C1E',
                textMonthFontWeight: '600',
                textDayFontSize: 16,
                textMonthFontSize: 18,
              }}
              style={styles.calendar}
            />
          )}
        </View>

        {/* Quick Filters */}
        <View style={styles.filtersContainer}>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersScroll}
          >
            <FilterButton label="Semua" value="all" icon="list" />
            <FilterButton label="Hari Ini" value="today" icon="today" />
            <FilterButton label="Berjalan" value="running" icon="play-circle-outline" />
            <FilterButton label="Mendatang" value="upcoming" icon="update" />
          </ScrollView>
        </View>

        {/* Schedule Count */}
        <View style={styles.countContainer}>
          <Text style={styles.countText}>
            {sheetMode ? processedSchedules.length : filteredSchedules.length} Jadwal {(!sheetMode && filterStatus === 'today') ? 'Hari Ini' : ''}
          </Text>
          <TouchableOpacity>
            <Text style={styles.exportText}>
              <MaterialIcons name="file-download" size={16} color="#007AFF" /> Export
            </Text>
          </TouchableOpacity>
        </View>

        {/* Schedule List */}
        {filteredSchedules.length > 0 ? (
          <FlatList
            data={filteredSchedules}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderScheduleItem}
            scrollEnabled={false}
            contentContainerStyle={styles.scheduleList}
            ListHeaderComponent={
              <Text style={styles.sectionTitle}>
                {filterStatus === 'all' 
                  ? `Jadwal ${dayjs(selectedDate).format('DD MMMM YYYY')}`
                  : getStatusText(filterStatus)
                }
              </Text>
            }
          />
        ) : (
          <EmptyState />
        )}

        {/* Statistics */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <MaterialIcons name="schedule" size={24} color="#007AFF" />
            <Text style={styles.statNumber}>
              {processedSchedules.filter(s => s.state === 'today').length}
            </Text>
            <Text style={styles.statLabel}>Hari Ini</Text>
          </View>
          
          <View style={styles.statCard}>
            <MaterialIcons name="next-week" size={24} color="#34C759" />
            <Text style={styles.statNumber}>
              {processedSchedules.filter(s => s.state === 'upcoming').length}
            </Text>
            <Text style={styles.statLabel}>Minggu Ini</Text>
          </View>
          
          <View style={styles.statCard}>
            <MaterialIcons name="school" size={24} color="#FF9500" />
            <Text style={styles.statNumber}>
              {new Set(processedSchedules.map(s => s.nama_matkul)).size}
            </Text>
            <Text style={styles.statLabel}>Mata Kuliah</Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            <MaterialIcons name="info" size={14} color="#666" /> 
            {' '}Jadwal diperbarui secara real-time
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1C1C1E',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  viewToggle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarContainer: {
    backgroundColor: '#FFF',
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 16,
  },
  calendar: {
    borderRadius: 12,
  },
  filtersContainer: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  filtersScroll: {
    paddingHorizontal: 4,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    gap: 6,
  },
  filterButtonActive: {
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    borderColor: '#007AFF',
  },
  filterButtonText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  filterButtonTextActive: {
    color: '#007AFF',
  },
  countContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  countText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  exportText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: '500',
  },
  scheduleList: {
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 16,
  },
  scheduleCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  scheduleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  scheduleTimeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  scheduleTime: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scheduleContent: {
    gap: 12,
  },
  courseInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  courseName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
    flex: 1,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  detailText: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  scheduleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F2F2F7',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  actionButtonText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  emptyState: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyButton: {
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(0, 122, 255, 0.2)',
  },
  emptyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 32,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginTop: 12,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  footer: {
    padding: 20,
    alignItems: 'center',
    marginBottom: 40,
  },
  footerText: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },

  /* Sheet-style calendar UI */
  sheetContainer: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetDayHeader: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
  },
  sheetTodayHeader: {
    backgroundColor: '#E6F4FE',
    borderRadius: 8,
  },
  sheetDayName: { fontSize: 12, fontWeight: '700' },
  sheetDayDate: { fontSize: 12, color: '#666' },
  sheetBody: { flexDirection: 'row' },
  sheetDayColumn: { flex: 1, padding: 6, minHeight: 140 },
  sheetTodayColumn: { backgroundColor: '#FBFDFF', borderRadius: 8 },
  sheetCard: { backgroundColor: '#FFFFFF', borderRadius: 8, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: '#F2F2F7' },
  sheetCardHighlighted: { borderColor: '#007AFF', shadowColor: '#007AFF', shadowOpacity: 0.08, shadowRadius: 6 },
  sheetCardFinished: { opacity: 0.6, backgroundColor: '#F7F7F8' },
  sheetCardRunning: { borderColor: '#FF9500' },
  sheetCardUpcoming: { borderColor: '#007AFF' },
  sheetCourseName: { fontWeight: '700', fontSize: 13 },
  sheetMeta: { fontSize: 12, color: '#666' },
  sheetTodayText: { color: '#007AFF' },
  noScheduleText: { color: '#C7C7CC', textAlign: 'center' },
});