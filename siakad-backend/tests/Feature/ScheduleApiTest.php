<?php

namespace Tests\Feature;

use App\Models\Schedule;
use App\Models\User;
use Illuminate\Support\Carbon;
use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;

class ScheduleApiTest extends TestCase
{
    use RefreshDatabase;
    public function test_default_filters_to_current_semester()
    {
        $now = Carbon::now();
        $month = (int)$now->format('n');
        $half = $month <= 6 ? '1' : '2';
        $currentSemester = $now->format('Y') . '.' . $half;

        $dow = $now->dayOfWeek;

        // schedule in current semester
        $s1 = Schedule::create([
            'kode_matkul' => 'S1',
            'nama_matkul' => 'Satu',
            'day_of_week' => $dow,
            'start_time' => '08:00:00',
            'end_time' => '09:30:00',
            'ruang' => 'A1',
            'dosen' => 'Dr X',
            'semester' => $currentSemester,
            'kelas' => 'R',
        ]);

        // schedule in other semester
        $otherSemester = ($now->format('Y') + 1) . '.1';
        $s2 = Schedule::create([
            'kode_matkul' => 'S2',
            'nama_matkul' => 'Dua',
            'day_of_week' => $dow,
            'start_time' => '10:00:00',
            'end_time' => '11:30:00',
            'ruang' => 'A2',
            'dosen' => 'Dr Y',
            'semester' => $otherSemester,
            'kelas' => 'R',
        ]);

        $user = User::factory()->create(['role' => 'mahasiswa', 'kelas' => 'R']);
        $resp = $this->actingAs($user)->getJson('/api/schedules');
        $resp->assertStatus(200);
        $data = $resp->json();

        $this->assertCount(1, $data);
        $this->assertEquals('S1', $data[0]['kode_matkul']);
    }

    public function test_mahasiswa_sees_all_schedules_by_default()
    {
        $now = Carbon::now();
        $dow = $now->dayOfWeek;
        $currentSemester = $now->format('Y') . '.' . ($now->format('n') <= 6 ? '1' : '2');

        Schedule::create(['kode_matkul' => 'MKR', 'nama_matkul' => 'Reguler', 'day_of_week' => $dow, 'start_time' => '08:00:00', 'end_time' => '09:00:00', 'ruang' => 'A1', 'dosen' => 'Dr A', 'semester' => $currentSemester, 'kelas' => 'R']);
        Schedule::create(['kode_matkul' => 'MKN', 'nama_matkul' => 'NonReg', 'day_of_week' => $dow, 'start_time' => '10:00:00', 'end_time' => '11:00:00', 'ruang' => 'A2', 'dosen' => 'Dr B', 'semester' => $currentSemester, 'kelas' => 'NR']);

        $student = User::factory()->create(['role' => 'mahasiswa', 'kelas' => 'R']);

        $resp = $this->actingAs($student)->getJson('/api/schedules');
        $resp->assertStatus(200);
        $data = $resp->json();

        $this->assertCount(2, $data);
    }

    public function test_dosen_sees_all_schedules_by_default()
    {
        $now = Carbon::now();
        $dow = $now->dayOfWeek;
        $currentSemester = $now->format('Y') . '.' . ($now->format('n') <= 6 ? '1' : '2');

        Schedule::create(['kode_matkul' => 'MKA', 'nama_matkul' => 'A', 'day_of_week' => $dow, 'start_time' => '08:00:00', 'end_time' => '09:00:00', 'ruang' => 'A1', 'dosen' => 'Dr Dosen X', 'semester' => $currentSemester, 'kelas' => 'R']);
        Schedule::create(['kode_matkul' => 'MKB', 'nama_matkul' => 'B', 'day_of_week' => $dow, 'start_time' => '10:00:00', 'end_time' => '11:00:00', 'ruang' => 'A2', 'dosen' => 'Someone Else', 'semester' => $currentSemester, 'kelas' => 'R']);

        $dosen = User::factory()->create(['role' => 'dosen', 'name' => 'Dr Dosen X']);

        $resp = $this->actingAs($dosen)->getJson('/api/schedules');
        $resp->assertStatus(200);
        $data = $resp->json();

        $this->assertCount(2, $data);
    }

    public function test_get_with_ids_returns_matching_schedules()
    {
        $now = \Carbon\Carbon::now();
        $dow = $now->dayOfWeek;

        $a = Schedule::create(['kode_matkul' => 'A1', 'nama_matkul' => 'A One', 'day_of_week' => $dow, 'start_time' => '08:00:00', 'end_time' => '09:00:00', 'ruang' => 'A1', 'dosen' => 'Dr A', 'semester' => '2026.1', 'kelas' => 'R']);
        $b = Schedule::create(['kode_matkul' => 'B2', 'nama_matkul' => 'B Two', 'day_of_week' => $dow, 'start_time' => '09:00:00', 'end_time' => '10:00:00', 'ruang' => 'A2', 'dosen' => 'Dr B', 'semester' => '2026.1', 'kelas' => 'R']);

        $user = User::factory()->create(['role' => 'mahasiswa', 'kelas' => 'R']);

        $resp = $this->actingAs($user)->getJson('/api/schedules?ids[]=' . $a->id . '&ids[]=' . $b->id);
        $resp->assertStatus(200);
        $data = $resp->json();
        $this->assertCount(2, $data);
        $ids = array_map(fn($x) => $x['id'], $data);
        $this->assertContains($a->id, $ids);
        $this->assertContains($b->id, $ids);

        // Also accept comma-separated ids in a single param
        $resp2 = $this->actingAs($user)->getJson('/api/schedules?ids=' . $a->id . ',' . $b->id);
        $resp2->assertStatus(200);
        $data2 = $resp2->json();
        $this->assertCount(2, $data2);
    }

    public function test_get_with_ids_respects_kelas_and_role_filtering()
    {
        $now = \Carbon\Carbon::now();
        $dow = $now->dayOfWeek;

        $a = Schedule::create(['kode_matkul' => 'A1', 'nama_matkul' => 'A One', 'day_of_week' => $dow, 'start_time' => '08:00:00', 'end_time' => '09:00:00', 'ruang' => 'A1', 'dosen' => 'Dr A', 'semester' => '2026.1', 'kelas' => 'R']);
        $b = Schedule::create(['kode_matkul' => 'B2', 'nama_matkul' => 'B Two', 'day_of_week' => $dow, 'start_time' => '09:00:00', 'end_time' => '10:00:00', 'ruang' => 'A2', 'dosen' => 'Dr B', 'semester' => '2026.1', 'kelas' => 'NR']);

        $user = User::factory()->create(['role' => 'mahasiswa', 'kelas' => 'R']);

        $resp = $this->actingAs($user)->getJson('/api/schedules?ids[]=' . $a->id . '&ids[]=' . $b->id);
        $resp->assertStatus(200);
        $data = $resp->json();
        $this->assertCount(1, $data);
        $this->assertEquals($a->id, $data[0]['id']);
    }
}
