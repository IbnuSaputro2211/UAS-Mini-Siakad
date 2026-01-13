<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\User;
use App\Models\Presensi;

class GenerateTestPresensi extends Command
{
    protected $signature = 'test:presensi {user_id} {type?}';
    protected $description = 'Generate a test presensi item for a user';

    public function handle()
    {
        $userId = $this->argument('user_id');
        $type = $this->argument('type') ?? 'kuliah';

        $user = User::find($userId);
        if (! $user) {
            $this->error('User not found');
            return 1;
        }

        $p = Presensi::create([
            'user_id' => $user->id,
            'type' => $type,
            'note' => 'Test presensi dibuat oleh dev',
        ]);

        $this->info('Presensi created: ' . $p->id);
        return 0;
    }
}
