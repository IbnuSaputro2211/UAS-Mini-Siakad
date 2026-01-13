<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\User;
use App\Models\Message;

class GenerateTestMessage extends Command
{
    protected $signature = 'test:message {user_id} {--academic}';
    protected $description = 'Generate a test message for a user (optional --academic)';

    public function handle()
    {
        $userId = $this->argument('user_id');
        $academic = $this->option('academic');

        $user = User::find($userId);
        if (! $user) {
            $this->error('User not found');
            return 1;
        }

        $message = Message::create([
            'recipient_id' => $user->id,
            'title' => $academic ? 'Test Pesan Akademik' : 'Test Pesan Dosen',
            'body' => 'Ini pesan contoh untuk pengujian',
            'is_academic' => (bool) $academic,
            'sender_id' => $user->id,
        ]);

        $this->info('Message created: ' . $message->id);
        return 0;
    }
}
