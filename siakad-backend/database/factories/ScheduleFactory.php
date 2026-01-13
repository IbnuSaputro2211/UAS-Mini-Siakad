<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Schedule> */
class ScheduleFactory extends Factory
{
    public function definition(): array
    {
        $dow = $this->faker->numberBetween(1, 5); // weekdays
        $startHour = $this->faker->numberBetween(6, 16);
        $start = sprintf('%02d:00:00', $startHour);
        $end = sprintf('%02d:50:00', ($startHour + 1));

        return [
            'kode_matkul' => strtoupper($this->faker->bothify('MK###')),
            'nama_matkul' => $this->faker->words(3, true),
            'day_of_week' => $dow,
            'start_time' => $start,
            'end_time' => $end,
            'ruang' => 'R-' . $this->faker->numberBetween(1, 10),
            'dosen' => $this->faker->name(),
            'semester' => '2026.1',
            'kelas' => $this->faker->randomElement(['R', 'NR']),
        ];
    }
}
