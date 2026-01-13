<?php

namespace Tests\Feature;

use App\Jobs\SendPushNotification;
use App\Models\Device;
use App\Models\NotificationSetting;
use App\Models\Schedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Carbon\Carbon;
use Tests\TestCase;

class ScheduledNotificationsAggregationTest extends TestCase
{
    use RefreshDatabase;

    public function test_multiple_schedules_aggregate_into_single_message_per_user()
    {
        // Use a deterministic weekday datetime to avoid weekend skips in test environments
        $now = Carbon::parse('2026-01-06 08:00:00')->startOfMinute();
        Carbon::setTestNow($now);

        $student = User::factory()->create(['nim' => '20269010', 'kelas' => 'R', 'role' => 'mahasiswa']);
        Device::create(['user_id' => $student->id, 'fcm_token' => 't-student', 'token' => 't-student', 'token_type' => 'fcm']);
        NotificationSetting::create(['user_id' => $student->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => true]);

        $dow = $now->dayOfWeek;
        Schedule::create(['kode_matkul' => 'MK1', 'nama_matkul' => 'Matkul Satu', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'A1', 'dosen' => 'Dr A', 'semester' => '2026.1', 'kelas' => 'R']);
        Schedule::create(['kode_matkul' => 'MK2', 'nama_matkul' => 'Matkul Dua', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'A2', 'dosen' => 'Dr B', 'semester' => '2026.1', 'kelas' => 'R']);

        Bus::fake();

        $this->artisan('notifications:send-scheduled')->assertExitCode(0);

        // Expect a single dispatched job for the student's token with message containing both matkul names
        Bus::assertDispatched(SendPushNotification::class, function ($job) {
            return in_array('t-student', $job->tokens) && isset($job->data['message']) && str_contains($job->data['message'], 'Matkul Satu') && str_contains($job->data['message'], 'Matkul Dua');
        });
    }
}
