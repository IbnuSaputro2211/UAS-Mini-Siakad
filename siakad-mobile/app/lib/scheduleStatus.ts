import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween';

// Ensure the isBetween plugin is available for comparisons in tests and runtime
dayjs.extend(isBetween);

export type ScheduleState = 'running' | 'finished' | 'today' | 'upcoming';

/**
 * Determine schedule state based on start/end Dayjs instances and an optional reference time.
 * Rules (strict):
 * - running: now is between start and end (inclusive)
 * - finished: end is before now
 * - today: end is after now AND end is before end of today
 * - upcoming: otherwise
 */
export function getScheduleState(start: dayjs.Dayjs, end: dayjs.Dayjs, now?: dayjs.Dayjs): ScheduleState {
  const ref = now ?? dayjs();

  if (ref.isBetween(start, end, null, '[]')) return 'running';
  if (end.isBefore(ref)) return 'finished';

  const endOfToday = ref.endOf('day');
  if (end.isAfter(ref) && end.isBefore(endOfToday)) return 'today';

  return 'upcoming';
}

export function getScheduleLabel(state: ScheduleState): string {
  switch (state) {
    case 'running': return 'Sedang Berlangsung';
    case 'today': return 'Hari Ini';
    case 'finished': return 'Selesai';
    default: return 'Akan Datang';
  }
}

export function getScheduleColor(state: ScheduleState): string {
  switch (state) {
    case 'running': return '#FF9500';
    case 'today': return '#34C759';
    case 'finished': return '#8E8E93';
    default: return '#007AFF';
  }
}
