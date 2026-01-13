import dayjs from 'dayjs';
import { getScheduleState } from '../app/lib/scheduleStatus';

describe('getScheduleState', () => {
  test('returns running when now between start and end', () => {
    const now = dayjs();
    const start = now.subtract(30, 'minute');
    const end = now.add(30, 'minute');
    expect(getScheduleState(start, end, now)).toBe('running');
  });

  test('returns finished when end is before now', () => {
    const now = dayjs();
    const start = now.subtract(3, 'hour');
    const end = now.subtract(1, 'hour');
    expect(getScheduleState(start, end, now)).toBe('finished');
  });

  test('returns today when end is later today and after now', () => {
    const now = dayjs().hour(9).minute(0).second(0);
    const start = now.add(2, 'hour');
    const end = now.add(4, 'hour');
    expect(getScheduleState(start, end, now)).toBe('today');
  });

  test('returns upcoming when schedule is in future day', () => {
    const now = dayjs();
    const start = now.add(1, 'day').hour(8).minute(0);
    const end = start.add(1, 'hour');
    expect(getScheduleState(start, end, now)).toBe('upcoming');
  });

  test('edge: end at endOfDay is treated as upcoming (strict end < endOfDay)', () => {
    const now = dayjs().hour(9).minute(0).second(0);
    const start = now.add(2, 'hour');
    const end = now.endOf('day');
    expect(getScheduleState(start, end, now)).toBe('upcoming');
  });
});
