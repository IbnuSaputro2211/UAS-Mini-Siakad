<?php

namespace Tests\Feature;

use App\Models\Presensi;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PresensiTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_sees_own_presensi()
    {
        $student = User::factory()->create(['role' => 'mahasiswa']);
        Presensi::create(['user_id' => $student->id, 'type' => 'kuliah']);
        $this->actingAs($student)->getJson('/api/presensi')->assertStatus(200)->assertJsonCount(1);
    }

    public function test_dosen_sees_aggregated_totals_and_student_list()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $s1 = User::factory()->create(['role' => 'mahasiswa']);
        $s2 = User::factory()->create(['role' => 'mahasiswa']);
        Presensi::create(['user_id' => $s1->id, 'type' => 'kuliah']);
        Presensi::create(['user_id' => $s2->id, 'type' => 'kuliah']);

        $resp = $this->actingAs($dosen)->getJson('/api/presensi');
        $resp->assertStatus(200);
        $data = $resp->json();
        $this->assertArrayHasKey('total_today', $data);
        $this->assertArrayHasKey('unique_students_today', $data);
        $this->assertArrayHasKey('per_day', $data);
        $this->assertArrayHasKey('students_today', $data);
        $this->assertIsArray($data['students_today']);
        $this->assertCount(2, $data['students_today']);
        $names = array_column($data['students_today'], 'name');
        $this->assertContains($s1->name, $names);
        $this->assertContains($s2->name, $names);
    }

    public function test_dosen_can_query_students_by_date()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $s1 = User::factory()->create(['role' => 'mahasiswa']);
        $s2 = User::factory()->create(['role' => 'mahasiswa']);

        $p1 = Presensi::create(['user_id' => $s1->id, 'type' => 'kuliah']);
        $p1->created_at = now()->subDay()->setTime(1,0,0);
        $p1->save();

        $p2 = Presensi::create(['user_id' => $s2->id, 'type' => 'kuliah']);
        $p2->created_at = now()->setTime(12,0,0);
        $p2->save();

        $today = now()->toDateString();
        $yesterday = now()->subDay()->toDateString();

        $respToday = $this->actingAs($dosen)->getJson('/api/presensi?date=' . $today);
        $respToday->assertStatus(200);
        $dataToday = $respToday->json();
        $this->assertCount(1, $dataToday['students_today']);
        $this->assertEquals($s2->name, $dataToday['students_today'][0]['name']);

        $respY = $this->actingAs($dosen)->getJson('/api/presensi?date=' . $yesterday);
        $dataY = $respY->json();
        $this->assertCount(1, $dataY['students_today']);
        $this->assertEquals($s1->name, $dataY['students_today'][0]['name']);
    }

    public function test_student_store_overrides_user_id()
    {
        $student = User::factory()->create(['role' => 'mahasiswa']);
        $other = User::factory()->create(['role' => 'mahasiswa']);
        $payload = ['user_id' => $other->id, 'type' => 'kuliah'];

        $resp = $this->actingAs($student)->postJson('/api/presensi', $payload);
        $resp->assertStatus(201);
        $this->assertDatabaseHas('presensi', ['user_id' => $student->id, 'type' => 'kuliah']);
    }

    public function test_dosen_can_create_for_other_users()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);
        $payload = ['user_id' => $student->id, 'type' => 'kuliah'];

        $resp = $this->actingAs($dosen)->postJson('/api/presensi', $payload);
        $resp->assertStatus(201);
        $this->assertDatabaseHas('presensi', ['user_id' => $student->id, 'type' => 'kuliah']);
    }
}
