@props(['value'])
{{-- The Wi-Fi portal opens before the device has Internet access, so the icon font of the app cannot be loaded there. --}}
<span aria-hidden="true">{{ match (true) {
    ! str_starts_with((string) $value, 'mi:') => $value,
    default => match (substr($value, 3)) {
        'card_giftcard', 'redeem' => '🎁',
        'sports_esports' => '🎮',
        'movie' => '🎬',
        'smartphone' => '📱',
        'headphones' => '🎧',
        'local_pizza' => '🍕',
        'cake' => '🍰',
        'park' => '🌳',
        'shopping_bag' => '🛍️',
        'star' => '⭐',
        default => '📶',
    },
} }}</span>
