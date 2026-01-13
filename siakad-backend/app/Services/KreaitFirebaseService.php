<?php

namespace App\Services;

use Kreait\Firebase\Factory;
use Kreait\Firebase\Messaging\CloudMessage;
use Kreait\Firebase\Messaging\Notification;
use Kreait\Firebase\Messaging\MulticastSendReport;

class KreaitFirebaseService implements FirebaseServiceInterface
{
    protected $messaging;

    public function __construct()
    {
        $serviceAccount = env('FIREBASE_CREDENTIALS');

        $factory = (new Factory());

        if (! empty($serviceAccount)) {
            // If path or JSON provided
            if (str_starts_with(trim($serviceAccount), '{')) {
                $factory = $factory->withServiceAccount(json_decode($serviceAccount, true));
            } else {
                $factory = $factory->withServiceAccount($serviceAccount);
            }
        }

        $this->messaging = $factory->createMessaging();
    }

    public function sendToTokens(array $tokens, string $title, ?string $body = null, array $data = []): array
    {
        if (empty($tokens)) {
            return ['success' => 0, 'failure' => 0];
        }

        $notification = Notification::create($title, $body);

        $message = CloudMessage::new()->withNotification($notification)->withData($data);

        /** @var MulticastSendReport $report */
        $report = $this->messaging->sendMulticast($message, $tokens);

        return [
            'success' => $report->successes()->count(),
            'failure' => $report->failures()->count(),
        ];
    }
}
