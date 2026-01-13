<?php

namespace App\Jobs;

use App\Services\FirebaseServiceInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SendPushNotification implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public array $tokens;
    public string $title;
    public ?string $body;
    public array $data;
    public string $type;

    /**
     * Create a new job instance.
     *
     * @return void
     */
    public function __construct(array $tokens, string $title, ?string $body = null, array $data = [], string $type = 'fcm')
    {
        $this->tokens = $tokens;
        $this->title = $title;
        $this->body = $body;
        $this->data = $data;
        $this->type = $type;
    }

    /**
     * Execute the job.
     */
    public function handle(FirebaseServiceInterface $firebase, \App\Services\ExpoPushService $expo)
    {
        if ($this->type === 'expo') {
            $expo->sendToTokens($this->tokens, $this->title, $this->body, $this->data);
            return;
        }

        // default to FCM
        $firebase->sendToTokens($this->tokens, $this->title, $this->body, $this->data);
    }
}
