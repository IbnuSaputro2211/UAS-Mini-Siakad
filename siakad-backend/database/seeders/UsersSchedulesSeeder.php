<?php

namespace Database\Seeders;

use App\Models\Device;
use App\Models\NotificationSetting;
use App\Models\Schedule;
use App\Models\User;
use Illuminate\Database\Seeder;

class UsersSchedulesSeeder extends Seeder
{
    public function run(): void
    {
        // Create or fetch a student (kelas R)
        $studentR = User::firstOrCreate([
            'nim' => '20269001'
        ], [
            'name' => 'Mahasiswa R',
            'email' => 'mahasiswa.r@example.com',
            'kelas' => 'R',
            'password' => bcrypt('20269001'),
            'role' => 'mahasiswa'
        ]);

        // Create or fetch a student (kelas NR)
        $studentNR = User::firstOrCreate([
            'nim' => '20269002'
        ], [
            'name' => 'Mahasiswa NR',
            'email' => 'mahasiswa.nr@example.com',
            'kelas' => 'NR',
            'password' => bcrypt('20269002'),
            'role' => 'mahasiswa'
        ]);

        // Create or fetch a lecturer
        $dosen = User::firstOrCreate([
            'nim' => 'dosen002'
        ], [
            'name' => 'Dr. Dosen',
            'email' => 'dosen002@example.com',
            'role' => 'dosen',
            'password' => bcrypt('dosen002')
        ]);

        // Devices - use firstOrCreate to avoid duplicate unique constraint errors when re-seeding
        Device::firstOrCreate(['fcm_token' => 'token-student-r'], ['user_id' => $studentR->id, 'token' => 'token-student-r', 'token_type' => 'fcm', 'platform' => 'android']);
        Device::firstOrCreate(['fcm_token' => 'token-student-nr'], ['user_id' => $studentNR->id, 'token' => 'token-student-nr', 'token_type' => 'fcm', 'platform' => 'android']);
        Device::firstOrCreate(['fcm_token' => 'token-dosen'], ['user_id' => $dosen->id, 'token' => 'token-dosen', 'token_type' => 'fcm', 'platform' => 'android']);

        // Notification settings (defaults) - ensure single per user
        NotificationSetting::firstOrCreate(['user_id' => $studentR->id], ['morning_time' => '06:00:00', 'afternoon_time' => '15:00:00', 'enabled' => true]);
        NotificationSetting::firstOrCreate(['user_id' => $studentNR->id], ['morning_time' => '06:00:00', 'afternoon_time' => '15:00:00', 'enabled' => true]);
        NotificationSetting::firstOrCreate(['user_id' => $dosen->id], ['morning_time' => '06:00:00', 'afternoon_time' => '15:00:00', 'enabled' => true]);

        // Schedules: make one for today for kelas R and one for NR
        $todayDow = now()->dayOfWeek; // 0-6

        Schedule::create([
            'kode_matkul' => 'MK101',
            'nama_matkul' => 'Matematika Dasar',
            'day_of_week' => $todayDow,
            'start_time' => now()->format('H:i:s'),
            'end_time' => now()->addHour()->format('H:i:s'),
            'ruang' => 'A1',
            'dosen' => $dosen->name,
            'semester' => '2026.1',
            'kelas' => 'R',
        ]);

        Schedule::create([
            'kode_matkul' => 'MK102',
            'nama_matkul' => 'Fisika Dasar',
            'day_of_week' => $todayDow,
            'start_time' => now()->format('H:i:s'),
            'end_time' => now()->addHour()->format('H:i:s'),
            'ruang' => 'B2',
            'dosen' => $dosen->name,
            'semester' => '2026.1',
            'kelas' => 'NR',
        ]);

        // Official faculty schedule (used for QA/testing)
        // Monday (1)
        Schedule::firstOrCreate(['nama_matkul' => 'Bahasa Inggris III (Conversation)', 'day_of_week' => 1, 'start_time' => '10:20:00'], [
            'kode_matkul' => 'BI3',
            'nama_matkul' => 'Bahasa Inggris III (Conversation)',
            'day_of_week' => 1,
            'start_time' => '10:20:00',
            'end_time' => '12:00:00',
            'ruang' => 'A 209',
            'dosen' => 'Eva Meidi Kulsum, S.Hum., M.Pd',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        Schedule::firstOrCreate(['nama_matkul' => 'Pemrograman Mobile 2', 'day_of_week' => 1, 'start_time' => '13:00:00'], [
            'kode_matkul' => 'PM2',
            'nama_matkul' => 'Pemrograman Mobile 2',
            'day_of_week' => 1,
            'start_time' => '13:00:00',
            'end_time' => '15:30:00',
            'ruang' => 'B 302',
            'dosen' => 'Iin Solihin, S.T., M.Kom',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        // Tuesday (2)
        Schedule::firstOrCreate(['nama_matkul' => 'Manajemen Resiko TI', 'day_of_week' => 2, 'start_time' => '08:20:00'], [
            'kode_matkul' => 'MRT',
            'nama_matkul' => 'Manajemen Resiko TI',
            'day_of_week' => 2,
            'start_time' => '08:20:00',
            'end_time' => '10:00:00',
            'ruang' => 'A 301',
            'dosen' => 'Miki Wijaya, S.T., M.Kom',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        // Placeholder: Tue 10:10 - 11:50 (details missing in source list)
        Schedule::firstOrCreate(['nama_matkul' => 'TBA (10:10 - 11:50)', 'day_of_week' => 2, 'start_time' => '10:10:00'], [
            'kode_matkul' => 'TBA-TUE1',
            'nama_matkul' => 'TBA (10:10 - 11:50)',
            'day_of_week' => 2,
            'start_time' => '10:10:00',
            'end_time' => '11:50:00',
            'ruang' => null,
            'dosen' => null,
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        Schedule::firstOrCreate(['nama_matkul' => 'Rekayasa Sistem Informasi', 'day_of_week' => 2, 'start_time' => '12:30:00'], [
            'kode_matkul' => 'RSI',
            'nama_matkul' => 'Rekayasa Sistem Informasi',
            'day_of_week' => 2,
            'start_time' => '12:30:00',
            'end_time' => '13:20:00',
            'ruang' => 'A 212',
            'dosen' => 'Muhamad Fahmi Nugraha, M.Kom',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        // Wednesday (3)
        Schedule::firstOrCreate(['nama_matkul' => 'Kontrol dan Audit Sistem Informasi', 'day_of_week' => 3, 'start_time' => '07:30:00'], [
            'kode_matkul' => 'KASI',
            'nama_matkul' => 'Kontrol dan Audit Sistem Informasi',
            'day_of_week' => 3,
            'start_time' => '07:30:00',
            'end_time' => '10:00:00',
            'ruang' => 'A 203',
            'dosen' => 'Nano Surtatna, S.E., M.Kom., Ak., CA',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        // Wed placeholder: 10:10 - 12:00 (A 203) - source list lacked specific course name
        Schedule::firstOrCreate(['nama_matkul' => 'TBA (10:10 - 12:00)', 'day_of_week' => 3, 'start_time' => '10:10:00'], [
            'kode_matkul' => 'TBA-WED1',
            'nama_matkul' => 'TBA (10:10 - 12:00)',
            'day_of_week' => 3,
            'start_time' => '10:10:00',
            'end_time' => '12:00:00',
            'ruang' => 'A 203',
            'dosen' => null,
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        Schedule::firstOrCreate(['nama_matkul' => 'Testing & Implementasi SI', 'day_of_week' => 3, 'start_time' => '12:30:00'], [
            'kode_matkul' => 'TIS',
            'nama_matkul' => 'Testing & Implementasi SI',
            'day_of_week' => 3,
            'start_time' => '12:30:00',
            'end_time' => '13:20:00',
            'ruang' => 'A 203',
            'dosen' => 'Sofia Dewi, S.T., M.Kom',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        Schedule::firstOrCreate(['nama_matkul' => 'KPAM V (Korespondensi)', 'day_of_week' => 3, 'start_time' => '14:10:00'], [
            'kode_matkul' => 'KPAM5',
            'nama_matkul' => 'KPAM V (Korespondensi)',
            'day_of_week' => 3,
            'start_time' => '14:10:00',
            'end_time' => '15:00:00',
            'ruang' => 'A 203',
            'dosen' => 'Yanyan Suryana, M.E',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        // Thursday (4)
        Schedule::firstOrCreate(['nama_matkul' => 'Leadership and Communication Skill', 'day_of_week' => 4, 'start_time' => '07:30:00'], [
            'kode_matkul' => 'LCS',
            'nama_matkul' => 'Leadership and Communication Skill',
            'day_of_week' => 4,
            'start_time' => '07:30:00',
            'end_time' => '10:00:00',
            'ruang' => 'A 203',
            'dosen' => 'Yelly A.M. Salam, Dra., M.M',
            'semester' => '2026.1',
            'kelas' => null,
        ]);

        Schedule::firstOrCreate(['nama_matkul' => 'Statistik Komputasi', 'day_of_week' => 4, 'start_time' => '10:10:00'], [
            'kode_matkul' => 'STATKOM',
            'nama_matkul' => 'Statistik Komputasi',
            'day_of_week' => 4,
            'start_time' => '10:10:00',
            'end_time' => '16:00:00',
            'ruang' => 'Lab Jaringan',
            'dosen' => 'Nova Indrayana Yusman, M.Kom',
            'semester' => '2026.1',
            'kelas' => null,
        ]);
    }
}
