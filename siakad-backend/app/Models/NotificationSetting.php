<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NotificationSetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'morning_time',
        'afternoon_time',
        'enabled',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'last_morning_sent_at' => 'date',
        'last_afternoon_sent_at' => 'date',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
