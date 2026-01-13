<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SendExpoPush implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tokens;
    public $payload;

    public function __construct(array $tokens, array $payload)
    {
        $this->tokens = $tokens;
        $this->payload = $payload;
        $this->onQueue('notifications');
    }

    public function handle(): void
    {
        // Expo limits: send in chunks (100 max per request)
        $chunks = array_chunk($this->tokens, 100);
        foreach ($chunks as $chunk) {
            $messages = [];
            foreach ($chunk as $token) {
                $messages[] = array_merge($this->payload['data'] ?? [], [
                    'to' => $token,
                    'title' => $this->payload['title'] ?? null,
                    'body' => $this->payload['body'] ?? null,
                    'data' => $this->payload['data'] ?? new \stdClass(),
                ]);
            }

            try {
                /** @var \Illuminate\Http\Client\Response $resp */
                $resp = Http::timeout(10)->post('https://exp.host/--/api/v2/push/send', $messages);
                if ($resp->successful()) {
                    Log::info('Expo push send success', ['count' => count($messages)]);
                } else {
                    Log::warning('Expo push send failed', ['status' => $resp->status(), 'body' => $resp->body()]);
                }
            } catch (\Throwable $e) {
                Log::warning('Expo push exception', ['message' => $e->getMessage()]);
            }
        }
    }
}
