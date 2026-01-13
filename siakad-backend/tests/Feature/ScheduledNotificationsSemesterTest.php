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

class ScheduledNotificationsSemesterTest extends TestCase
{
    use RefreshDatabase;

    public function test_schedules_in_other_semester_are_ignored()
    {
        $now = Carbon::now()->startOfMinute();
        Carbon::setTestNow($now);

        $student = User::factory()->create(['nim' => '20269020', 'kelas' => 'R', 'role' => 'mahasiswa']);
        Device::create(['user_id' => $student->id, 'fcm_token' => 't-student-2', 'token' => 't-student-2', 'token_type' => 'fcm']);
        NotificationSetting::create(['user_id' => $student->id, 'morning_time' => $now->format('H:i:s'), 'enabled' => true]);

        $dow = $now->dayOfWeek;
        // Create a schedule in a different semester (next year)
        $otherSemester = ($now->format('Y') + 1) . '.1';
        Schedule::create(['kode_matkul' => 'MKX', 'nama_matkul' => 'Other Semester MK', 'day_of_week' => $dow, 'start_time' => $now->format('H:i:s'), 'end_time' => $now->addHour()->format('H:i:s'), 'ruang' => 'A4', 'dosen' => 'Dr X', 'semester' => $otherSemester, 'kelas' => 'R']);

        Bus::fake();

        $this->artisan('notifications:send-scheduled')->assertExitCode(0);

        Bus::assertNotDispatched(SendPushNotification::class);
    }
}
