<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="icon" type="image/svg+xml" href="{{ asset('favicon.svg') }}">
    <link rel="apple-touch-icon" sizes="180x180" href="{{ asset('apple-touch-icon.png') }}">
    @if ($state === 'client_pending')
        <meta http-equiv="refresh" content="10">
    @endif
    <title>{{ __('portal.title') }}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400,0,0');
        :root { color-scheme: light; font-family: 'Nunito', system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'; color: #333; background: #fff8f0; }
        * { box-sizing: border-box; }
        body { min-height: 100vh; margin: 0; padding: 28px 16px; background: #fff8f0; }
        main { width: 100%; max-width: 480px; margin: 0 auto; padding: 24px; border: 3px solid #ffd93d; border-radius: 24px; background: #fff; box-shadow: 0 8px 28px rgba(0,0,0,.08); }
        .brand { display: flex; align-items: center; gap: 9px; margin-bottom: 22px; color: #ff6b6b; font-size: 13px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
        .brand-mark { display: grid; width: 36px; height: 36px; place-items: center; border-radius: 12px; background: #ffd93d; color: #333; font-size: 20px; }
        h1 { margin: 0 0 12px; color: #333; font-size: 1.7rem; font-weight: 900; line-height: 1.15; }
        h2 { color: #333; font-weight: 900; }
        p { line-height: 1.55; }
        .muted { color: #777; }
        .notice { margin: 16px 0; padding: 12px 14px; border-radius: 14px; background: #fff4d6; font-weight: 700; }
        .error { background: #ffebeb; color: #a83333; }
        label { display: block; margin: 14px 0 6px; color: #555; font-size: 12px; font-weight: 900; letter-spacing: .04em; text-transform: uppercase; }
        input { width: 100%; padding: 12px 14px; border: 2px solid #ffe8b3; border-radius: 12px; background: #fffdfa; color: #333; font: inherit; }
        .remember { display: flex; align-items: center; gap: 10px; font-size: 14px; letter-spacing: 0; text-transform: none; cursor: pointer; }
        .remember input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: #ff6b6b; }
        input:focus { outline: 3px solid rgba(255,217,61,.45); border-color: #ffb347; }
        button { width: 100%; margin-top: 14px; padding: 13px 16px; border: 0; border-radius: 14px; background: linear-gradient(135deg, #ff6b6b, #ff9f43); color: white; font: inherit; font-weight: 900; cursor: pointer; box-shadow: 0 4px 12px rgba(255,107,107,.2); }
        button:hover { filter: brightness(1.04); }
        .secondary-button { border: 2px solid #ffe8b3; background: white; color: #555; box-shadow: none; }
        .continue-link { display: block; margin-top: 10px; padding: 13px 16px; border-radius: 14px; background: linear-gradient(135deg, #ff6b6b, #ff9f43); color: white; font-weight: 900; text-align: center; text-decoration: none; box-shadow: 0 4px 12px rgba(255,107,107,.2); }
        .reward { padding: 16px 0; border-top: 2px solid #fff1d3; }
        .reward h2 { margin: 0 0 4px; font-size: 1.05rem; }
        .material-symbols-rounded { display: inline-block; font-family: 'Material Symbols Rounded'; font-size: 1.2em; font-weight: normal; font-style: normal; line-height: 1; letter-spacing: normal; text-transform: none; white-space: nowrap; direction: ltr; font-feature-settings: 'liga'; -webkit-font-feature-settings: 'liga'; -webkit-font-smoothing: antialiased; vertical-align: middle; }
        .reward p { margin: 4px 0; }
        .reward button { margin-top: 8px; }
        summary { margin-top: 8px; padding: 13px 16px; border: 2px solid #ffe8b3; border-radius: 14px; color: #555; font-weight: 900; text-align: center; list-style: none; cursor: pointer; }
        summary::-webkit-details-marker { display: none; }
        .qr-code { width: 240px; max-width: 100%; margin: 0 auto; }
        .qr-code svg { display: block; width: 100%; height: auto; }
        ol { margin: 12px 0; padding-left: 22px; line-height: 1.55; }
        code { overflow-wrap: anywhere; }
        @media (max-width: 420px) { body { padding: 16px 12px; } main { padding: 20px; border-radius: 20px; } }
    </style>
</head>
<body>
<main>
    <div class="brand"><span class="brand-mark" aria-hidden="true">⭐</span><span>teen-reward</span></div>
    <h1>{{ __('portal.title') }}</h1>

    @if (session('status'))
        <p class="notice">{{ session('status') }}</p>
    @endif
    @if ($errors->any())
        <div class="notice error" role="alert">{{ $errors->first() }}</div>
    @endif
    @if (session('portal_return_url'))
        <p class="notice">{{ __('portal.redirecting_to_internet') }}</p>
        <a class="continue-link" href="{{ session('portal_return_url') }}">{{ __('portal.continue_to_internet') }}</a>
    @endif

    @if ($state === 'invalid_context')
        <p>{{ __('portal.invalid_context') }}</p>
    @elseif ($state === 'phone_handoff')
        <p class="notice">{{ __('portal.phone_handoff_intro') }}</p>
        <div class="qr-code" role="img" aria-label="{{ __('portal.phone_handoff_qr_label') }}">{{ $qrCode }}</div>
        <ol>
            <li>{{ __('portal.phone_handoff_scan') }}</li>
            <li>{{ __('portal.phone_handoff_sign_in') }}</li>
            <li>{{ __('portal.phone_handoff_return') }}</li>
        </ol>
        <p class="muted">{{ __('portal.phone_handoff_device', ['mac' => $context['mac']]) }}</p>
        <p><a href="{{ $phoneUrl }}">{{ __('portal.phone_handoff_retry') }}</a></p>
    @elseif ($state === 'login')
        <p>{{ __('portal.sign_in_intro', ['ssid' => $context['ssid']]) }}</p>
        <form method="POST" action="{{ isset($context['site']) && $context['site'] !== null ? route('portal.external.login', ['site' => $context['site']]) : route('portal.login') }}">
            @csrf
            <label for="email">{{ __('portal.email') }}</label>
            <input id="email" name="email" type="email" autocomplete="username" required>
            <label for="password">{{ __('portal.password') }}</label>
            <input id="password" name="password" type="password" autocomplete="current-password" required>
            <label class="remember"><input id="remember" name="remember" type="checkbox" value="1" checked> {{ __('portal.remember') }}</label>
            <button type="submit">{{ __('portal.sign_in') }}</button>
        </form>
    @elseif ($state === 'teen_only')
        <p>{{ __('portal.teen_only') }}</p>
        <form method="POST" action="{{ isset($context['site']) && $context['site'] !== null ? route('portal.external.logout', ['site' => $context['site']]) : route('portal.logout') }}">
            @csrf
            <button type="submit">{{ __('portal.logout_action') }}</button>
        </form>
    @elseif ($state === 'banned')
        <p>{{ __('portal.banned', ['ends_at' => $banEndsAt]) }}</p>
    @elseif ($state === 'authorization_failed')
        <p>{{ __('portal.authorization_failed') }}</p>
    @elseif ($state === 'device_not_approved')
        <p>{{ __('portal.device_not_approved', ['mac' => $context['mac']]) }}</p>
    @elseif ($state === 'device_unavailable')
        <p>{{ __('portal.device_unavailable', ['mac' => $context['mac']]) }}</p>
    @elseif ($state === 'client_pending')
        <p>{{ __('portal.client_pending') }}</p>
        <p class="notice" aria-live="off">
            {{ __('portal.retry_in') }}
            <strong><span id="portal-retry-countdown">10</span> {{ __('portal.seconds') }}</strong>
        </p>
    @elseif ($state === 'confirm_device')
        <p class="notice">{{ __('portal.current_account', ['email' => auth()->user()->email]) }}</p>
        <p>{{ __('portal.confirm_device_intro', ['mac' => $context['mac']]) }}</p>
        <form method="POST" action="{{ isset($context['site']) && $context['site'] !== null ? route('portal.external.device.confirm', ['site' => $context['site']]) : route('portal.device.confirm') }}">
            @csrf
            <button type="submit">{{ __('portal.confirm_device_action') }}</button>
        </form>
        <form method="POST" action="{{ isset($context['site']) && $context['site'] !== null ? route('portal.external.logout', ['site' => $context['site']]) : route('portal.logout') }}">
            @csrf
            <button type="submit" class="secondary-button">{{ __('portal.logout_action') }}</button>
        </form>
    @else
        <p>{{ __('portal.connected_device') }} <strong>{{ $device->name ?: __('portal.unknown_device') }}</strong> <span class="muted">({{ $device->mac_address }})</span></p>
        <p>{{ __('portal.balance') }} <strong>{{ auth()->user()->points_balance }} {{ __('portal.points') }}</strong></p>

        @if ($activeRedemption)
            @php($accessEndsAt = $activeDeviceGrant?->access_expires_at ?? $activeRedemption->access_expires_at)
            <p class="notice">
                {{ __('portal.access_active_until') }}
                <time class="local-time" data-local-time datetime="{{ $accessEndsAt->copy()->utc()->toIso8601String() }}">{{ $accessEndsAt->copy()->utc()->format('H:i') }} UTC</time>.
            </p>
            @unless (session('portal_return_url'))
                <a class="continue-link" href="{{ $context['return_url'] ?? 'http://captive.apple.com/hotspot-detect.html' }}">{{ __('portal.continue_to_internet') }}</a>
            @endunless
            <h2>{{ __('portal.extend_title') }}</h2>
        @else
            <p class="notice">{{ __('portal.choose_reward_prompt') }}</p>
            <h2>{{ __('portal.choose_reward_title') }}</h2>
        @endif

        @forelse ($rewards as $reward)
            <section class="reward">
                <h2>
                    @if (is_string($reward->emoji) && str_starts_with($reward->emoji, 'mi:'))
                        <span class="material-symbols-rounded" aria-hidden="true">{{ substr($reward->emoji, 3) }}</span>
                    @else
                        {{ $reward->emoji }}
                    @endif
                    {{ $reward->name }}
                </h2>
                <p class="muted">{{ __('portal.reward_cost_duration', ['points' => $reward->points_cost, 'duration' => $reward->duration_minutes]) }}</p>
                <form method="POST" action="{{ isset($context['site']) && $context['site'] !== null ? route('portal.external.redeem', ['site' => $context['site']]) : route('portal.redeem') }}">
                    @csrf
                    <input type="hidden" name="reward_id" value="{{ $reward->id }}">
                    <input type="hidden" name="request_key" value="{{ (string) \Illuminate\Support\Str::uuid() }}">
                    @if ($activeRedemption)
                        {{-- Without a script: captive portal browsers may not show JavaScript dialogs. --}}
                        <details>
                            <summary>{{ __('portal.extend_action', ['duration' => $reward->duration_minutes]) }}</summary>
                            <p class="notice">{{ __('portal.extend_confirm_prompt', ['points' => $reward->points_cost, 'duration' => $reward->duration_minutes]) }}</p>
                            <button type="submit" class="secondary-button">{{ __('portal.extend_confirm_action') }}</button>
                        </details>
                    @else
                        <button type="submit">{{ __('portal.redeem_action') }}</button>
                    @endif
                </form>
            </section>
        @empty
            <p class="muted">{{ __('portal.no_rewards') }}</p>
        @endforelse
    @endif
</main>
@if ($state === 'client_pending')
    <script>
        (() => {
            const countdown = document.getElementById('portal-retry-countdown');
            let secondsRemaining = 10;

            window.setInterval(() => {
                secondsRemaining = Math.max(0, secondsRemaining - 1);
                countdown.textContent = String(secondsRemaining);
            }, 1000);
        })();
    </script>
@endif
<script>
    document.querySelectorAll('[data-local-time]').forEach((timeElement) => {
        const expiry = new Date(timeElement.dateTime);
        if (!Number.isNaN(expiry.getTime())) {
            timeElement.textContent = new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
                hour: '2-digit',
                minute: '2-digit',
            }).format(expiry);
            timeElement.title = new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                timeZoneName: 'short',
            }).format(expiry);
        }
    });

    const portalReturnUrl = {{ \Illuminate\Support\Js::from(session('portal_return_url')) }};
    if (portalReturnUrl) {
        window.setTimeout(() => window.location.replace(portalReturnUrl), 4000);
    }
</script>
</body>
</html>
