<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Schedule extends Model
{
    use HasFactory;

    protected $fillable = [
        'kode_matkul',
        'nama_matkul',
        'day_of_week',
        'start_time',
        'end_time',
        'ruang',
        'dosen',
        'semester',
        'kelas',
    ];

    protected $casts = [
        'day_of_week' => 'integer',
    ];
}
