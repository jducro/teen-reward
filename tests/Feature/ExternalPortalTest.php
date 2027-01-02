<?php

namespace Tests\Feature;

use App\Models\DeviceAccessGrant;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\User;
use App\Models\UserDevice;
use App\Services\UniFiService;
use App\Services\WifiAccessService;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\FakePortalUniFiService;
use Tests\TestCase;

class ExternalPortalTest extends TestCase
{
    use RefreshDatabase;

    private const MAC = 'aa:bb:cc:dd:ee:ff';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $this->app->instance(UniFiService::class, $this->fakeUniFiService());
    }

    public function test_external_redirect_context_must_match_configured_ssid_and_connected_client(): void
    {
        $this->get('/portal?id='.self::MAC.'&ssid=Wrong%20Network')
            ->assertOk()
            ->assertSee('n’avons pas pu vérifier cette connexion');

        $this->get('/portal?id=not-a-mac&ssid=Family%20Guest')
            ->assertOk()
            ->assertSee('n’avons pas pu vérifier cette connexion');

        $this->get('/portal?id='.self::MAC.'&ssid=Family%20Guest')
            ->assertRedirect(route('portal.show', ['device' => self::MAC]));

        $this->get('/portal')
            ->assertOk()
            ->assertSee('Connectez-vous avec votre compte ado')
            ->assertSee('<html lang="fr">', false);
    }

    public function test_unifi_generated_site_path_is_served_and_keeps_the_portal_path_for_login(): void
    {
        $externalPortalUrl = '/guest/s/default/?id='.self::MAC.'&ssid=Family%20Guest&ap=11:22:33:44:55:66&t=1742398732&url=http%3A%2F%2Fexample.com';

        $this->get($externalPortalUrl)->assertRedirect(route('portal.external.show', ['site' => 'default', 'device' => self::MAC]));
        $this->get(route('portal.external.show', ['site' => 'default']))
            ->assertOk()
            ->assertSee(route('portal.external.login', ['site' => 'default']), false)
            ->assertDontSee('Face ID');

        $this->get('/guest/s/other-site/?id='.self::MAC.'&ssid=Family%20Guest')
            ->assertOk()
            ->assertSee('n’avons pas pu vérifier cette connexion');
    }

    public function test_portal_pages_load_nothing_from_the_internet(): void
    {
        // The device has no Internet access yet: an external style sheet that never answers leaves the page blank.
        $assertSelfContained = function (string $url): void {
            $html = (string) $this->get($url)->assertOk()->getContent();
            preg_match_all('/(?:<link[^>]+href=|<(?:script|img|iframe)[^>]+src=|url\(|@import\s+)["\']?((?:https?:)?\/\/[^"\'\s)>]+)/i', $html, $matches);
            $external = array_filter($matches[1], fn (string $resource): bool => ! str_starts_with($resource, url('/').'/'));

            $this->assertNotEmpty($matches[1]);
            $this->assertSame([], array_values($external));
        };

        $assertSelfContained('/portal');
        $assertSelfContained('/portal?device='.self::MAC);

        $this->enterPortal();
        $assertSelfContained('/portal');

        $teen = User::factory()->create(['role' => 'teen']);
        UserDevice::query()->create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour', 'emoji' => 'mi:wifi']);
        $this->actingAs($teen);
        $assertSelfContained('/portal');
    }

    public function test_reward_icons_are_shown_without_an_icon_font(): void
    {
        foreach (['mi:sports_esports' => '🎮', 'mi:an_unknown_icon' => '📶', '🚀' => '🚀'] as $icon => $shown) {
            $this->blade('<x-reward-icon :value="$value" />', ['value' => $icon])
                ->assertSee($shown)
                ->assertDontSee('mi:');
        }

        $this->blade('<x-reward-icon :value="$value" />', ['value' => null])->assertSee('<span aria-hidden="true"></span>', false);
    }

    public function test_device_that_loses_the_session_is_connected_from_a_phone(): void
    {
        $landingUrl = (string) $this->get('/guest/s/default/?id=AA-BB-CC-DD-EE-FF&ssid=Family%20Guest&ap=11:22:33:44:55:66')
            ->headers->get('Location');

        // A game console comes back without the session cookie.
        $this->flushSession();
        $phoneUrl = route('portal.external.show', ['site' => 'default', 'ssid' => 'Family Guest', 'id' => self::MAC]);
        $this->get($landingUrl)
            ->assertOk()
            ->assertSee(__('portal.phone_handoff_intro'))
            ->assertSee(self::MAC)
            ->assertSee($phoneUrl)
            ->assertSee('<svg', false)
            ->assertDontSee('<?xml', false)
            ->assertDontSee(__('portal.invalid_context'));

        // The phone opens the link of the QR code and keeps its session.
        $teen = User::factory()->create(['role' => 'teen', 'password' => 'teen-password', 'points_balance' => 40]);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour']);
        $this->get((string) $this->get($phoneUrl)->headers->get('Location'))
            ->assertOk()
            ->assertSee(route('portal.external.login', ['site' => 'default']), false)
            ->assertDontSee(__('portal.phone_handoff_intro'));
        $this->post('/guest/s/default/login', ['email' => $teen->email, 'password' => 'teen-password']);
        $this->get('/guest/s/default/')->assertOk()->assertSee('One hour')->assertSee(self::MAC);

        $this->assertDatabaseHas('user_devices', ['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
    }

    public function test_phone_link_is_only_offered_for_a_valid_device_on_the_configured_network(): void
    {
        foreach (['/portal', '/portal?device=not-a-mac', '/portal?device[]='.self::MAC, '/guest/s/other-site/?device='.self::MAC] as $url) {
            $this->get($url)
                ->assertOk()
                ->assertSee(__('portal.invalid_context'))
                ->assertDontSee(__('portal.phone_handoff_intro'));
        }

        foreach ([null, ''] as $ssid) {
            config(['services.unifi.portal_ssid' => $ssid]);
            $this->get('/portal?device='.self::MAC)
                ->assertOk()
                ->assertSee(__('portal.invalid_context'));
        }
    }

    public function test_portal_does_not_claim_a_device_registered_to_another_teen(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $otherTeen = User::factory()->create(['role' => 'teen']);
        $reward = Reward::factory()->create(['name' => 'One hour', 'points_cost' => 20]);
        UserDevice::create(['user_id' => $otherTeen->id, 'mac_address' => self::MAC, 'status' => 'active']);

        $this->actingAs($teen)->get('/portal')
            ->assertOk()
            ->assertSee('déjà associé à un autre compte');

        UserDevice::query()->where('mac_address', self::MAC)->update(['user_id' => $teen->id]);
        $this->get('/portal')->assertOk()->assertSee($reward->name)->assertSee('100 jetons');
    }

    public function test_authenticated_teen_must_confirm_before_the_verified_portal_device_is_registered(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 40]);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour']);

        $this->actingAs($teen)->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.current_account', ['email' => $teen->email]))
            ->assertSee(__('portal.confirm_device_action'))
            ->assertSee(__('portal.logout_action'))
            ->assertSee(self::MAC);

        $this->assertDatabaseMissing('user_devices', ['mac_address' => self::MAC]);

        $this->post('/portal/device/confirm')->assertRedirect(route('portal.show'));
        $this->get('/portal')->assertOk()->assertSee('One hour')->assertSee(self::MAC);

        $this->assertDatabaseHas('user_devices', [
            'user_id' => $teen->id,
            'mac_address' => self::MAC,
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('device_events', [
            'user_id' => $teen->id,
            'actor_id' => $teen->id,
            'mac_address' => self::MAC,
            'action' => 'portal_registered',
        ]);
    }

    public function test_portal_keeps_a_teen_signed_in_for_thirty_days(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'password' => 'teen-password']);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour']);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);

        $this->get('/portal')->assertSee(__('portal.remember'));
        $cookie = $this->post('/portal/login', ['email' => $teen->email, 'password' => 'teen-password', 'remember' => '1'])
            ->getCookie(Auth::guard('web')->getRecallerName());

        $this->assertNotNull($cookie);
        $this->assertEqualsWithDelta(now()->addDays(30)->getTimestamp(), $cookie->getExpiresTime(), 5);

        // Back later on the Wi-Fi, with a new session.
        $this->flushSession();
        Auth::forgetGuards();
        $this->withCookie($cookie->getName(), (string) $cookie->getValue());
        $this->enterPortal();
        $this->get('/portal')->assertOk()->assertSee('One hour')->assertDontSee(__('portal.password'));
        $this->assertAuthenticatedAs($teen);
    }

    public function test_portal_does_not_remember_a_teen_who_opted_out(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'password' => 'teen-password']);

        $this->post('/portal/login', ['email' => $teen->email, 'password' => 'teen-password'])
            ->assertRedirect(route('portal.show'))
            ->assertCookieMissing(Auth::guard('web')->getRecallerName());
    }

    public function test_teen_who_just_signed_in_from_the_portal_is_registered_without_a_second_confirmation(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create([
            'role' => 'teen',
            'email' => 'portal-teen@example.com',
            'password' => 'teen-password',
        ]);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour']);

        $this->post('/portal/login', ['email' => $teen->email, 'password' => 'teen-password'])
            ->assertRedirect(route('portal.show'));
        $this->get('/portal')
            ->assertOk()
            ->assertSee('One hour')
            ->assertSee(__('portal.choose_reward_prompt'))
            ->assertDontSee(__('portal.confirm_device_action'));

        $this->assertDatabaseHas('user_devices', [
            'user_id' => $teen->id,
            'mac_address' => self::MAC,
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('device_events', [
            'user_id' => $teen->id,
            'mac_address' => self::MAC,
            'action' => 'portal_registered',
        ]);
    }

    public function test_portal_waits_for_unifi_to_index_the_guest_client_before_registering_it(): void
    {
        $service = $this->fakeUniFiService();
        $service->clientAvailable = false;
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen']);
        Reward::factory()->create(['type' => 'wifi', 'name' => 'One hour']);

        $this->actingAs($teen)->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.client_pending'))
            ->assertSee(__('portal.retry_in'))
            ->assertSee('id="portal-retry-countdown">10', false)
            ->assertSee('http-equiv="refresh" content="10"', false);

        $this->assertDatabaseMissing('user_devices', ['mac_address' => self::MAC]);

        $service->clientAvailable = true;
        $this->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.confirm_device_action'))
            ->assertSee(self::MAC);

        $this->assertDatabaseMissing('user_devices', ['mac_address' => self::MAC]);

        $this->post('/portal/device/confirm')->assertRedirect(route('portal.show'));

        $this->assertDatabaseHas('user_devices', [
            'user_id' => $teen->id,
            'mac_address' => self::MAC,
            'status' => 'active',
        ]);
    }

    public function test_teen_can_sign_out_before_confirming_and_portal_context_is_preserved(): void
    {
        $this->enterPortal();
        $firstTeen = User::factory()->create([
            'role' => 'teen',
            'email' => 'first-teen@example.com',
            'password' => 'teen-password',
        ]);
        $secondTeen = User::factory()->create([
            'role' => 'teen',
            'email' => 'second-teen@example.com',
            'password' => 'teen-password',
        ]);

        $this->actingAs($firstTeen)->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.current_account', ['email' => $firstTeen->email]))
            ->assertSee(__('portal.logout_action'));

        $this->post('/portal/logout')->assertRedirect(route('portal.show'));
        $this->get('/portal')->assertOk()->assertSee(__('portal.sign_in_intro', ['ssid' => 'Family Guest']));
        $this->assertDatabaseMissing('user_devices', ['mac_address' => self::MAC]);

        $this->post('/portal/login', ['email' => $secondTeen->email, 'password' => 'teen-password'])
            ->assertRedirect(route('portal.show'));
        $this->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.connected_device'))
            ->assertDontSee(__('portal.confirm_device_action'));
        $this->assertDatabaseHas('user_devices', [
            'user_id' => $secondTeen->id,
            'mac_address' => self::MAC,
            'status' => 'active',
        ]);
    }

    public function test_portal_login_keeps_the_captive_context_and_rejects_parent_accounts(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create([
            'role' => 'teen',
            'password' => 'teen-password',
            'points_balance' => 30,
        ]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        Reward::factory()->create(['name' => 'Wi-Fi reward']);

        $parent = User::factory()->create(['role' => 'parent', 'password' => 'parent-password']);
        $this->post('/portal/login', ['email' => $parent->email, 'password' => 'parent-password'])
            ->assertRedirect(route('portal.show'));
        $this->get('/portal')->assertOk()->assertSee('réservé aux comptes ado');

        $this->post('/portal/login', ['email' => $teen->email, 'password' => 'teen-password'])
            ->assertRedirect(route('portal.show'));
        $this->get('/portal')->assertOk()->assertSee('Wi-Fi reward')->assertSee('30 jetons');
    }

    public function test_portal_keeps_the_email_but_not_the_password_after_a_failed_login(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'password' => 'teen-password']);

        $this->from('/portal')
            ->followingRedirects()
            ->post('/portal/login', ['email' => $teen->email, 'password' => 'wrong-password'])
            ->assertOk()
            ->assertSee(__('auth.failed'))
            ->assertSee('value="'.$teen->email.'"', false)
            ->assertDontSee('wrong-password');

        $this->assertGuest();
    }

    public function test_portal_login_route_allows_more_than_six_attempts_per_minute_from_a_shared_ip(): void
    {
        for ($attempt = 1; $attempt <= 7; $attempt++) {
            $response = $this->post('/portal/login', [
                'email' => "unknown-{$attempt}@example.com",
                'password' => 'incorrect-password',
            ]);

            $this->assertNotSame(429, $response->getStatusCode());
        }
    }

    public function test_portal_page_uses_the_selected_application_locale(): void
    {
        config(['app.locale' => 'en']);

        $this->get('/portal?id='.self::MAC.'&ssid=Wrong%20Network')
            ->assertOk()
            ->assertSee('<html lang="en">', false)
            ->assertSee('We could not verify this connection');
    }

    public function test_teen_can_redeem_wifi_reward_for_a_finite_device_grant(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $returnUrl = 'https://example.com/teen/rewards?source=unifi';
        $this->enterPortal($returnUrl);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60, 'emoji' => 'mi:wifi']);
        $requestKey = (string) Str::uuid();

        $this->actingAs($teen)->get('/portal')->assertOk()->assertSee(__('portal.confirm_device_action'));
        $this->post('/portal/device/confirm')->assertRedirect(route('portal.show'));

        $this->actingAs($teen)->post('/portal/redeem', [
            'reward_id' => $reward->id,
            'request_key' => $requestKey,
        ])->assertRedirect(route('portal.show'))
            ->assertSessionHas('status', __('portal.access_granted'))
            ->assertSessionHas('portal_return_url', $returnUrl);

        $this->assertSame(75, $teen->fresh()->points_balance);
        $device = UserDevice::query()->where('user_id', $teen->id)->where('mac_address', self::MAC)->sole();
        $redemption = RewardRedemption::query()->sole();
        $this->assertSame($device->id, $redemption->user_device_id);
        $this->assertSame(self::MAC, $redemption->device_mac);
        $this->assertSame('fulfilled', $redemption->status);
        $this->assertSame('synced', $redemption->unifi_sync_status);
        $this->assertTrue($redemption->access_expires_at->between(now()->addMinutes(59), now()->addMinutes(61)));
        $this->assertSame([[self::MAC, 60, null]], $service->authorizations);
        $this->assertDatabaseHas('unifi_sync_logs', ['redemption_id' => $redemption->id, 'status' => 'success']);
        $this->assertDatabaseHas('device_events', [
            'user_id' => $teen->id,
            'mac_address' => self::MAC,
            'action' => 'portal_registered',
        ]);

        $this->get('/portal')
            ->assertOk()
            ->assertSee('data-local-time datetime="'.$redemption->access_expires_at->copy()->utc()->toIso8601String().'"', false)
            ->assertSee('<span aria-hidden="true">📶</span>', false)
            ->assertDontSee('mi:wifi')
            ->assertSee(__('portal.redirecting_to_internet'))
            ->assertSee(__('portal.continue_to_internet'))
            ->assertSee('window.location.replace(portalReturnUrl)', false);
    }

    public function test_one_wifi_redemption_authorizes_all_approved_devices_to_the_same_expiry(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:01', 'status' => 'active', 'bandwidth_limit' => 1024]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:02', 'status' => 'pending_approval']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);

        $this->actingAs($teen)->post('/portal/redeem', [
            'reward_id' => $reward->id,
            'request_key' => (string) Str::uuid(),
        ])->assertRedirect(route('portal.show'));

        $redemption = RewardRedemption::query()->sole();
        $this->assertSame(75, $teen->fresh()->points_balance);
        $this->assertEqualsCanonicalizing([
            [self::MAC, 60, null],
            ['aa:bb:cc:dd:ee:01', 60, 1024],
        ], $service->authorizations);
        $this->assertSame(2, DeviceAccessGrant::query()->where('reward_redemption_id', $redemption->id)->where('status', 'synced')->count());
        $this->assertSame(0, DeviceAccessGrant::query()->where('mac_address', 'aa:bb:cc:dd:ee:02')->count());
        $this->assertEquals($redemption->access_expires_at, DeviceAccessGrant::query()->where('mac_address', 'aa:bb:cc:dd:ee:01')->sole()->access_expires_at);
    }

    public function test_partial_shared_device_authorization_is_reported_to_the_teen(): void
    {
        $service = $this->fakeUniFiService();
        $service->failAuthorizationMac = 'aa:bb:cc:dd:ee:14';
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:14', 'status' => 'active']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);

        $this->actingAs($teen)->post('/portal/redeem', [
            'reward_id' => $reward->id,
            'request_key' => (string) Str::uuid(),
        ])->assertRedirect(route('portal.show'))->assertSessionHas('status', __('portal.partial_access_granted'));

        $this->assertSame(75, $teen->fresh()->points_balance);
        $this->assertDatabaseHas('device_access_grants', ['mac_address' => self::MAC, 'status' => 'synced']);
        $this->assertDatabaseHas('device_access_grants', ['mac_address' => 'aa:bb:cc:dd:ee:14', 'status' => 'failed']);
    }

    public function test_approved_device_can_reuse_active_teen_session_without_another_charge(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $secondDevice = UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:03', 'status' => 'active']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);
        $this->actingAs($teen)->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);
        $initialBalance = $teen->fresh()->points_balance;
        $countAfterPurchase = count($service->authorizations);

        $this->get('/portal?id='.$secondDevice->mac_address.'&ssid=Family%20Guest')->assertRedirect(route('portal.show', ['device' => $secondDevice->mac_address]));
        $this->get('/portal')->assertOk()->assertSee('L’accès Wi-Fi est actif');

        $this->assertSame($initialBalance, $teen->fresh()->points_balance);
        $this->assertCount($countAfterPurchase + 1, $service->authorizations);
        $this->assertSame($secondDevice->mac_address, $service->authorizations[$countAfterPurchase][0]);
        $this->assertDatabaseHas('device_access_grants', [
            'user_id' => $teen->id,
            'mac_address' => $secondDevice->mac_address,
            'source' => 'portal_session_reuse',
            'status' => 'synced',
        ]);
    }

    public function test_device_sent_back_by_unifi_is_authorized_again_for_the_remaining_time_without_another_charge(): void
    {
        $this->freezeSecond();
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);
        $this->actingAs($teen)->get('/portal');
        $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);
        $this->get('/portal')->assertOk();
        $this->assertSame([60], array_column($service->authorizations, 1));

        // The access is removed in UniFi, which sends the device back to the portal.
        $this->travel(20)->minutes();
        $this->enterPortal();
        $this->get('/portal')->assertOk()->assertSee('L’accès Wi-Fi est actif');
        $this->get('/portal')->assertOk();

        $this->assertSame([60, 40], array_column($service->authorizations, 1));
        $this->assertSame(75, $teen->fresh()->points_balance);
        $this->assertSame(1, RewardRedemption::query()->count());
        $this->assertSame('synced', DeviceAccessGrant::query()->sole()->status);
    }

    public function test_newly_approved_device_receives_remaining_time_of_active_session(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $teen = User::factory()->create(['role' => 'teen']);
        $parent = User::factory()->create(['role' => 'parent']);
        $device = UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:04', 'status' => 'pending_approval']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'duration_minutes' => 60]);
        $redemption = RewardRedemption::create([
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now()->subMinutes(20),
            'access_expires_at' => now()->addMinutes(40),
        ]);

        $this->actingAs($parent)->putJson("/api/devices/{$device->id}/approve")->assertOk();

        $this->assertCount(1, $service->authorizations);
        $this->assertSame('aa:bb:cc:dd:ee:04', $service->authorizations[0][0]);
        $this->assertLessThanOrEqual(40, $service->authorizations[0][1]);
        $this->assertGreaterThanOrEqual(39, $service->authorizations[0][1]);
        $this->assertDatabaseHas('device_access_grants', [
            'reward_redemption_id' => $redemption->id,
            'device_id' => $device->id,
            'source' => 'device_approval',
            'status' => 'synced',
        ]);
    }

    public function test_repeated_request_key_does_not_charge_points_or_authorize_twice(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 50]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $reward = Reward::factory()->create(['points_cost' => 20]);
        $requestKey = (string) Str::uuid();
        $payload = ['reward_id' => $reward->id, 'request_key' => $requestKey];

        $this->actingAs($teen)->post('/portal/redeem', $payload)->assertRedirect(route('portal.show'));
        $this->post('/portal/redeem', $payload)->assertRedirect(route('portal.show'));

        $this->assertSame(30, $teen->fresh()->points_balance);
        $this->assertSame(1, RewardRedemption::query()->count());
        $this->assertCount(1, $service->authorizations);
    }

    public function test_insufficient_points_and_non_wifi_rewards_never_authorize_a_device(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 2]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $wifiReward = Reward::factory()->create(['points_cost' => 20]);
        $physicalReward = Reward::factory()->physical()->create();

        $this->actingAs($teen)->post('/portal/redeem', ['reward_id' => $wifiReward->id, 'request_key' => (string) Str::uuid()])
            ->assertRedirect(route('portal.show'))->assertSessionHasErrors('reward');
        $this->post('/portal/redeem', ['reward_id' => $physicalReward->id, 'request_key' => (string) Str::uuid()])
            ->assertNotFound();

        $this->assertSame(2, $teen->fresh()->points_balance);
        $this->assertSame(0, RewardRedemption::query()->count());
        $this->assertCount(0, $service->authorizations);
    }

    public function test_failed_unifi_authorization_marks_redemption_failed_and_refunds_points(): void
    {
        $service = $this->fakeUniFiService();
        $service->failAuthorization = true;
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 50]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $reward = Reward::factory()->create(['points_cost' => 20]);

        $this->actingAs($teen)->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()])
            ->assertRedirect(route('portal.show'))->assertSessionHasErrors('portal');

        $this->assertSame(50, $teen->fresh()->points_balance);
        $this->assertDatabaseHas('reward_redemptions', ['user_id' => $teen->id, 'status' => 'failed', 'unifi_sync_status' => 'failed']);
        $this->assertDatabaseHas('unifi_sync_logs', ['status' => 'failure']);
    }

    public function test_banned_teen_sees_portal_error_instead_of_server_error(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        TeenBan::query()->create([
            'user_id' => $teen->id,
            'created_by' => User::factory()->create(['role' => 'parent'])->id,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addHour(),
        ]);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25]);

        $this->actingAs($teen)->post('/portal/device/confirm')->assertRedirect(route('portal.show'))->assertSessionHasErrors('device');
        $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()])
            ->assertRedirect(route('portal.show'))
            ->assertSessionHasErrors('reward');

        $this->assertSame(100, $teen->fresh()->points_balance);
        $this->assertDatabaseCount('reward_redemptions', 0);
    }

    public function test_ban_added_after_initial_check_is_caught_inside_the_redemption_transaction(): void
    {
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        $parent = User::factory()->create(['role' => 'parent']);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25]);
        $banInserted = false;
        DB::listen(function (QueryExecuted $query) use (&$banInserted, $teen, $parent): void {
            $sql = strtolower($query->sql);
            $queryBindings = array_map('strval', $query->bindings);
            if ($banInserted || ! str_starts_with(trim($sql), 'select') || ! str_contains($sql, 'users') || ! in_array((string) $teen->id, $queryBindings, true)) {
                return;
            }

            $banInserted = true;
            TeenBan::query()->create([
                'user_id' => $teen->id,
                'created_by' => $parent->id,
                'starts_at' => now()->subMinute(),
                'ends_at' => now()->addHour(),
            ]);
        });

        $this->actingAs($teen)->post('/portal/redeem', [
            'reward_id' => $reward->id,
            'request_key' => (string) Str::uuid(),
        ])->assertRedirect(route('portal.show'))->assertSessionHasErrors('reward');

        $this->assertTrue($banInserted);
        $this->assertSame(100, $teen->fresh()->points_balance);
        $this->assertDatabaseCount('reward_redemptions', 0);
    }

    public function test_portal_shows_failure_when_active_session_reauthorization_returns_false(): void
    {
        $unifiService = $this->fakeUniFiService();
        $unifiService->failAuthorization = true;
        $this->app->instance(UniFiService::class, $unifiService);
        $this->app->instance(WifiAccessService::class, new WifiAccessService($unifiService));
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen']);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => self::MAC, 'status' => 'active']);
        RewardRedemption::query()->create([
            'user_id' => $teen->id,
            'reward_id' => Reward::factory()->create(['type' => 'wifi'])->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now()->subMinute(),
            'access_expires_at' => now()->addHour(),
        ]);
        $this->actingAs($teen)->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.authorization_failed'));
    }

    private function enterPortal(?string $returnUrl = null): void
    {
        $urlParameter = $returnUrl === null ? '' : '&url='.urlencode($returnUrl);
        $this->get('/portal?id='.self::MAC.'&ssid=Family%20Guest'.$urlParameter)->assertRedirect(route('portal.show', ['device' => self::MAC]));
    }

    private function fakeUniFiService(): FakePortalUniFiService
    {
        return new FakePortalUniFiService;
    }

    public function test_redeeming_during_an_active_access_extends_it(): void
    {
        $service = $this->fakeUniFiService();
        $this->app->instance(UniFiService::class, $service);
        $this->enterPortal('https://example.com/');
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);
        $this->actingAs($teen)->get('/portal');
        $this->post('/portal/device/confirm');

        $this->get('/portal')
            ->assertSee(__('portal.redeem_action'))
            ->assertDontSee(__('portal.extend_title'));

        $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);

        $this->get('/portal')
            ->assertSee(__('portal.extend_title'))
            ->assertSee(__('portal.extend_action', ['duration' => 60]))
            ->assertDontSee(__('portal.redeem_action'))
            ->assertSee('<details>', false)
            ->assertSee(__('portal.extend_confirm_prompt', ['points' => 25, 'duration' => 60]));

        $this->get('/portal')
            ->assertSee('href="https://example.com/"', false)
            ->assertSee(__('portal.continue_to_internet'));

        $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);

        $this->assertSame([60, 120], array_column($service->authorizations, 1));
        $this->assertSame(50, $teen->fresh()->points_balance);
    }

    public function test_active_access_without_a_return_page_still_offers_to_continue(): void
    {
        $this->app->instance(UniFiService::class, $this->fakeUniFiService());
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 25, 'duration_minutes' => 60]);
        $this->actingAs($teen)->get('/portal');
        $this->post('/portal/device/confirm');

        $this->get('/portal')->assertDontSee(__('portal.continue_to_internet'));
        $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);

        $this->get('/portal')
            ->assertSee('href="http://captive.apple.com/hotspot-detect.html"', false)
            ->assertSee(__('portal.continue_to_internet'));
    }

    public function test_page_views_do_not_count_towards_the_redemption_limit(): void
    {
        $this->app->instance(UniFiService::class, $this->fakeUniFiService());
        $this->enterPortal();
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->create(['type' => 'wifi', 'points_cost' => 1, 'duration_minutes' => 10]);
        $this->actingAs($teen)->get('/portal');
        $this->post('/portal/device/confirm');
        for ($view = 1; $view <= 6; $view++) {
            $this->get('/portal')->assertOk();
        }
        $redeem = fn () => $this->post('/portal/redeem', ['reward_id' => $reward->id, 'request_key' => (string) Str::uuid()]);

        for ($redemption = 1; $redemption <= 5; $redemption++) {
            $redeem()->assertRedirect(route('portal.show'));
        }

        $redeem()->assertTooManyRequests();
        $this->assertSame(95, $teen->fresh()->points_balance);
    }
}
