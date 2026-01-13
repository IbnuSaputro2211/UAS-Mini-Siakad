<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Device extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'fcm_token',
        'token',
        'token_type',
        'platform',
        'last_active_at',
    ];

    // Return the canonical token value (prefer `token` if present)
    public function getPushTokenAttribute()
    {
        return $this->token ?? $this->fcm_token;
    }

    protected static function booted()
    {
        static::creating(function ($device) {
            // Ensure legacy fcm_token column is populated to satisfy DB constraints for older migrations
            if (empty($device->fcm_token)) {
                $device->fcm_token = $device->token ?? '';
            }
        });
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
