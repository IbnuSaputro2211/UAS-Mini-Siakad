<?php

namespace App\Services;

use GuzzleHttp\Client;

class ExpoPushService
{
    protected $client;

    public function __construct()
    {
        $this->client = new Client(['base_uri' => 'https://exp.host']);
    }

    public function sendToTokens(array $tokens, string $title, ?string $body = null, array $data = []): array
    {
        $batches = array_chunk($tokens, 100);
        $success = 0;
        $failure = 0;

        foreach ($batches as $batch) {
            $messages = array_map(function ($token) use ($title, $body, $data) {
                $msg = [
                    'to' => $token,
                    'sound' => 'default',
                    'title' => $title,
                    'body' => $body,
                    'data' => $data,
                ];

                return $msg;
            }, $batch);

            $response = $this->client->post('/--/api/v2/push/send', [
                'json' => $messages,
                'headers' => [
                    'accept' => 'application/json',
                    'accept-encoding' => 'gzip, deflate',
                ],
                'http_errors' => false,
                'timeout' => 10,
            ]);

            $status = $response->getStatusCode();

            if ($status >= 200 && $status < 300) {
                $success += count($batch);
            } else {
                $failure += count($batch);
            }
        }

        return ['success' => $success, 'failure' => $failure];
    }
}
