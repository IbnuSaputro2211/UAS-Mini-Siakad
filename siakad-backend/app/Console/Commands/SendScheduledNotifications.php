<?php

namespace App\Console\Commands;

use App\Jobs\SendPushNotification;
use App\Models\Schedule;
use App\Models\User;
use App\Models\NotificationSetting;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Carbon;

class SendScheduledNotifications extends Command
{
    protected $signature = 'notifications:send-scheduled';

    protected $description = 'Send scheduled notifications for classes based on user role and notification settings';

    public function handle()
    {
        $now = Carbon::now();
        $todayDow = (int) $now->dayOfWeek; // 0 (Sun) - 6

        // Only run notifications on weekdays (Senin=1 .. Jumat=5)
        if ($todayDow < 1 || $todayDow > 5) {
            Log::info('SendScheduledNotifications skipped because today is weekend (' . $todayDow . ')');
            return 0;
        }

        // determine current semester (e.g., 2026.1 for Jan-Jun, 2026.2 for Jul-Dec)
        $month = (int) $now->format('n');
        $half = $month <= 6 ? '1' : '2';
        $currentSemester = $now->format('Y') . '.' . $half;

        // fetch schedules that happen today and belong to the current semester (or have no semester specified)
        $schedules = Schedule::where('day_of_week', $todayDow)
            ->where(function ($q) use ($currentSemester) {
                $q->where('semester', $currentSemester)->orWhereNull('semester');
            })->get();

        // Build recipient -> { morning: [], afternoon: [] } mapping so we can aggregate schedules per user
        $userScheduleMap = [];

        foreach ($schedules as $schedule) {
            // Students matching this schedule's kelas
            if ($schedule->kelas) {
                $students = User::where('role', 'mahasiswa')->where('kelas', $schedule->kelas)->get();
                foreach ($students as $s) {
                    $key = $s->id;
                    if (! isset($userScheduleMap[$key])) {
                        $userScheduleMap[$key] = ['user' => $s, 'morning' => [], 'afternoon' => []];
                    }
                    // classify by kelas into morning (R) or afternoon (NR/other)
                    if (strtoupper($schedule->kelas) === 'R') {
                        $userScheduleMap[$key]['morning'][] = $schedule;
                    } else {
                        $userScheduleMap[$key]['afternoon'][] = $schedule;
                    }
                }
            }

            // Lecturer(s) for this schedule
            $lecturers = User::where('role', 'dosen')
                ->where(function ($q) use ($schedule) {
                    $q->where('name', 'like', '%' . ($schedule->dosen ?? '') . '%');
                })->get();

            foreach ($lecturers as $l) {
                $key = $l->id;
                if (! isset($userScheduleMap[$key])) {
                    $userScheduleMap[$key] = ['user' => $l, 'morning' => [], 'afternoon' => []];
                }
                // treat lecturer notification time same as class 'kelas': R -> morning, else afternoon
                if (strtoupper($schedule->kelas ?? '') === 'R') {
                    $userScheduleMap[$key]['morning'][] = $schedule;
                } else {
                    $userScheduleMap[$key]['afternoon'][] = $schedule;
                }
            }
        }

        // Now iterate users and send aggregated notifications per time slot according to user settings
        foreach ($userScheduleMap as $entry) {
            $u = $entry['user'];
            $setting = NotificationSetting::where('user_id', $u->id)->first();

            // morning slot
            if (! empty($entry['morning'])) {
                $sendAt = $setting && $setting->morning_time ? Carbon::createFromTimeString($setting->morning_time) : Carbon::createFromFormat('H:i:s', '06:00:00');
                if ($setting === null || $setting->enabled === null || $setting->enabled) {
                    if ($now->format('H:i') === $sendAt->format('H:i')) {
                        // prepare message list
                        $names = array_map(fn($s) => $s->nama_matkul, $entry['morning']);

                        $title = $u->role === 'dosen' ? 'Jadwal Mengajar Hari Ini' : 'Jadwal Kuliah Hari Ini';
                        $body = ($u->role === 'dosen' ? 'Hari ini Anda ada mengajar mata kuliah: ' : 'Hari ini Anda ada kuliah mata kuliah: ') . implode(' / ', $names);

                        // dispatch grouped by token_type per user
                        $devicesGrouped = $u->devices()->get()->groupBy('token_type');
                        foreach ($devicesGrouped as $tokenType => $group) {
                            $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();
                            if (empty($tokens)) continue;
                            $sendType = $tokenType ?? 'fcm';

                            SendPushNotification::dispatch($tokens, $title, $body, ['schedule_ids' => array_map(fn($s) => $s->id, $entry['morning']), 'message' => $body, 'type' => 'schedule'], $sendType);
                        }
                    }
                }
            }

            // afternoon slot
            if (! empty($entry['afternoon'])) {
                $sendAt = $setting && $setting->afternoon_time ? Carbon::createFromTimeString($setting->afternoon_time) : Carbon::createFromFormat('H:i:s', '15:00:00');
                if ($setting === null || $setting->enabled === null || $setting->enabled) {
                    if ($now->format('H:i') === $sendAt->format('H:i')) {
                        $names = array_map(fn($s) => $s->nama_matkul, $entry['afternoon']);

                        $title = $u->role === 'dosen' ? 'Jadwal Mengajar Hari Ini' : 'Jadwal Kuliah Hari Ini';
                        $body = ($u->role === 'dosen' ? 'Hari ini Anda ada mengajar mata kuliah: ' : 'Hari ini Anda ada kuliah mata kuliah: ') . implode(' / ', $names);

                        $devicesGrouped = $u->devices()->get()->groupBy('token_type');
                        foreach ($devicesGrouped as $tokenType => $group) {
                            $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();
                            if (empty($tokens)) continue;
                            $sendType = $tokenType ?? 'fcm';

                            SendPushNotification::dispatch($tokens, $title, $body, ['schedule_ids' => array_map(fn($s) => $s->id, $entry['afternoon']), 'message' => $body, 'type' => 'schedule'], $sendType);
                        }
                    }
                }
            }
        }

        Log::info('SendScheduledNotifications run at ' . $now->toDateTimeString());

        return 0;
    }
}
