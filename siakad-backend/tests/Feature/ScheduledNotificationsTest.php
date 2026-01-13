<?php

namespace Tests\Feature;

use App\Jobs\SendPushNotification;
use App\Models\Device;
use App\Models\NotificationSetting;
use App\Models\Schedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Artisan;
use Carbon\Carbon;
use Tests\TestCase;

class ScheduledNotificationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_scheduled_command_dispatches_notifications_at_user_time()
    {
        // Freeze time to a known H:i and ensure it's a weekday for notification dispatch
        $now = Carbon::now()->startOfMinute();
        if ($now->isWeekend()) {
            $now = $now->next(Carbon::MONDAY);
        }
        Carbon::setTestNow($now);

        // Create users and devices
        $student = User::factory()->create(['nim' => '20269001', 'kelas' => 'R', 'role' => 'mahasiswa']);
        $dosen = User::factory()->create(['nim' => '20269002', 'name' => 'Prof X', 'role' => 'dosen']);

        Device::create(['user_id' => $student->id, 'fcm_token' => 't-student', 'token' => 't-student', 'token_type' => 'fcm']);
        Device::create(['user_id' => $dosen->id, 'fcm_token' => 't-dosen', 'token' => 't-dosen', 'token_type' => 'fcm']);

        // Make sure notification settings expect current time
        NotificationSetting::create(['user_id' => $student->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => true]);
        NotificationSetting::create(['user_id' => $dosen->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => true]);

        // Create a schedule for today and class R
        $dow = $now->dayOfWeek;
        Schedule::create(['kode_matkul' => 'MKTST', 'nama_matkul' => 'Test MK', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'Lab', 'dosen' => $dosen->name, 'semester' => '2026.1', 'kelas' => 'R']);

        Bus::fake();

        // Run command
        $this->artisan('notifications:send-scheduled')->assertExitCode(0);

        Bus::assertDispatched(SendPushNotification::class);

        // Ensure the dispatched job includes aggregated message text
        Bus::assertDispatched(SendPushNotification::class, function ($job) {
            return isset($job->data['message']) && str_contains($job->data['message'], 'Test MK');
        });
    }

    public function test_job_dispatched_with_expected_tokens_and_payload()
    {
        $now = Carbon::now()->startOfMinute();
        if ($now->isWeekend()) {
            $now = $now->next(Carbon::MONDAY);
        }
        Carbon::setTestNow($now);

        $student = User::factory()->create(['nim' => '20269003', 'kelas' => 'R', 'role' => 'mahasiswa']);
        Device::create(['user_id' => $student->id, 'fcm_token' => 'tok-student', 'token' => 'tok-student', 'token_type' => 'fcm']);
        NotificationSetting::create(['user_id' => $student->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => true]);

        $dow = $now->dayOfWeek;
        $schedule = Schedule::create(['kode_matkul' => 'MKPAY', 'nama_matkul' => 'Payload MK', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'Lab', 'dosen' => 'Dr Who', 'semester' => '2026.1', 'kelas' => 'R']);

        Bus::fake();

        $this->artisan('notifications:send-scheduled')->assertExitCode(0);

        Bus::assertDispatched(SendPushNotification::class, function ($job) {
            return in_array('tok-student', $job->tokens) && isset($job->data['schedule_ids']) && isset($job->data['message']);
        });
    }

    public function test_disabled_notification_setting_prevents_dispatch()
    {
        $now = Carbon::now()->startOfMinute();
        if ($now->isWeekend()) {
            $now = $now->next(Carbon::MONDAY);
        }
        Carbon::setTestNow($now);

        $student = User::factory()->create(['nim' => '20269004', 'kelas' => 'R', 'role' => 'mahasiswa']);
        Device::create(['user_id' => $student->id, 'fcm_token' => 'tok-none', 'token' => 'tok-none', 'token_type' => 'fcm']);
        NotificationSetting::create(['user_id' => $student->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => false]);

        $dow = $now->dayOfWeek;
        Schedule::create(['kode_matkul' => 'MKNONE', 'nama_matkul' => 'No MK', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'Lab', 'dosen' => 'Dr None', 'semester' => '2026.1', 'kelas' => 'R']);

        Bus::fake();

        $this->artisan('notifications:send-scheduled')->assertExitCode(0);

        Bus::assertNotDispatched(SendPushNotification::class);
    }
}
