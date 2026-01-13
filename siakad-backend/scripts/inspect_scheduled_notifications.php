<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use Illuminate\Support\Carbon;
use App\Models\Schedule;
use App\Models\User;
use App\Models\NotificationSetting;

$now = Carbon::now();
$dow = (int) $now->dayOfWeek;

echo "Now: " . $now->toDateTimeString() . PHP_EOL;
$schedules = Schedule::where('day_of_week', $dow)->get();
if ($schedules->isEmpty()) {
    echo "No schedules for today (dow={$dow})\n";
    exit(0);
}

foreach ($schedules as $schedule) {
    echo "Schedule: {$schedule->nama_matkul} (kelas={$schedule->kelas})\n";

    $recipients = User::query();
    if ($schedule->kelas) {
        $recipients->where('kelas', $schedule->kelas);
    }

    $studentRecipients = (clone $recipients)->where('role', 'mahasiswa')->get();
    $lecturerRecipients = User::where('role', 'dosen')
        ->where(function ($q) use ($schedule) {
            $q->where('name', 'like', '%' . ($schedule->dosen ?? '') . '%');
        })->get();

    $allRecipients = $studentRecipients->merge($lecturerRecipients);

    foreach ($allRecipients as $u) {
        $setting = NotificationSetting::where('user_id', $u->id)->first();
        $shouldSend = false;
        if (! $setting || $setting->enabled === null || $setting->enabled) {
            if (strtoupper($schedule->kelas ?? '') === 'R') {
                $sendAt = $setting && $setting->morning_time ? Carbon::createFromTimeString($setting->morning_time) : Carbon::createFromFormat('H:i:s', '06:00:00');
            } else {
                $sendAt = $setting && $setting->afternoon_time ? Carbon::createFromTimeString($setting->afternoon_time) : Carbon::createFromFormat('H:i:s', '15:00:00');
            }

            if ($now->format('H:i') === $sendAt->format('H:i')) {
                $shouldSend = true;
            }
        }

        $tokens = $u->devices()->get()->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();

        echo " - User: {$u->id} (nim={$u->nim}, role={$u->role}, kelas={$u->kelas})\n";
        echo "   tokens: " . json_encode($tokens) . "\n";
        echo "   setting: " . json_encode($setting ? $setting->toArray() : null) . "\n";
        echo "   shouldSend: " . ($shouldSend ? 'YES' : 'NO') . "\n";
    }
}
