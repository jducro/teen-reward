<?php

return [
    'auth' => [
        'account_created' => 'Account created.',
        'logged_in' => 'Logged in.',
        'logged_out' => 'Logged out.',
        'registration_closed' => 'Registration is closed. Ask a parent to create your account.',
    ],
    'passkeys' => [
        'confirmed' => 'Password confirmed.',
    ],
    'profile' => [
        'updated' => 'Profile updated.',
        'password_updated' => 'Password updated.',
        'account_deleted' => 'Account deleted.',
    ],
    'chore' => [
        'created' => 'Chore created.',
        'updated' => 'Chore updated.',
        'deleted' => 'Chore deleted.',
    ],
    'claim' => [
        'already_claimed_current_period' => 'You already claimed this chore for the current period.',
        'submitted_for_approval' => 'Claim submitted for approval.',
        'only_pending_can_be_approved' => 'Only pending claims can be approved.',
        'approved' => 'Claim approved.',
        'points_given' => '{1} :count point given to :teen.|[0,*] :count points given to :teen.',
        'only_pending_can_be_rejected' => 'Only pending claims can be rejected.',
        'rejected' => 'Claim rejected.',
    ],
    'reward' => [
        'created' => 'Reward created.',
        'updated' => 'Reward updated.',
        'deleted' => 'Reward deleted.',
        'not_enough_points' => 'You do not have enough points.',
        'redeemed' => 'Reward redeemed.',
        'redeemed_with_voucher' => 'Reward redeemed. Voucher: :voucher',
        'voucher_failed' => 'The Wi-Fi voucher could not be generated. Your points were refunded, please try again later.',
        'redeemed_for_teen' => ':reward was redeemed for :teen.',
        'teen_not_enough_points' => 'This teen does not have enough points.',
        'only_physical_for_teen' => 'Only physical rewards can be redeemed for a teen.',
        'limit_reached' => 'The limit for this reward is reached. It will be available again on :date.',
        'use_portal' => 'Connect to the guest Wi-Fi and choose your reward from the portal.',
    ],
    'redemption' => [
        'delivered' => 'Reward marked as handed over.',
        'cancelled' => 'Redemption cancelled. :teen got :points points back.',
        'already_handled' => 'This redemption has already been handled.',
    ],
    'teen' => [
        'created' => 'Teen account created.',
        'updated' => 'Teen account updated.',
        'points_updated' => 'Teen points updated.',
        'deleted' => 'Teen account deleted.',
    ],
    'device' => [
        'approved' => 'Device approved.',
        'approved_wifi_access_failed' => 'Device approved, but UniFi could not restore its active Wi-Fi access.',
    ],
    'teen_ban' => [
        'active' => 'This action is unavailable during the ban.',
        'active_until' => 'This action is unavailable until :ends_at.',
        'saved' => 'Ban saved.',
        'saved_wifi_failed' => 'Ban saved, but UniFi could not shorten the current Wi-Fi access. Please retry.',
        'wifi_synced' => 'Wi-Fi access now follows the ban.',
        'wifi_failed' => 'UniFi still could not change the Wi-Fi access. Please retry later.',
        'cancelled' => 'Scheduled ban cancelled.',
        'cannot_cancel' => 'This ban has already ended or been lifted.',
        'start_in_future' => 'The ban must start in the future.',
        'end_after_start' => 'The ban must end after it starts.',
    ],
    'completion' => [
        'approved_points_added' => 'Chore approved and points added.',
    ],
];
