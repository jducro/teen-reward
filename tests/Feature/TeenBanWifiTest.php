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
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Mockery\MockInterface;
use Tests\TestCase;

class TeenBanWifiTest extends TestCase
{
    private const MAC = 'aa:bb:cc:dd:ee:01';

    private User $parent;

    private User $teen;

    private MockInterface $unifi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->travelTo(Carbon::parse('2026-12-06 11:00:00', 'UTC'));
        $this->parent = User::factory()->create(['role' => 'parent']);
        $this->teen = User::factory()->create(['role' => 'teen']);
        $this->unifi = $this->mock(UniFiService::class);
    }

    public function test_a_new_access_stops_at_the_start_of_the_next_ban(): void
    {
        $device = $this->createDevice();
        $redemption = $this->createRedemption(hours: 3);
        $this->createBan(startsInMinutes: 90);
        $this->createBan(startsInMinutes: 30)->update(['cancelled_at' => now()]);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 90, null)->andReturn(true);

        $this->assertTrue(app(WifiAccessService::class)->authorizeDeviceForRedemption($device, $redemption, 'portal_redemption'));

        $this->assertEquals(now()->addMinutes(90), DeviceAccessGrant::query()->sole()->access_expires_at);
        $this->assertEquals(now()->addHours(3), $redemption->fresh()->access_expires_at);
    }

    public function test_a_shortened_access_is_rounded_down_to_end_before_the_ban(): void
    {
        $device = $this->createDevice();
        $redemption = $this->createRedemption(hours: 3);
        $this->createBan(startsInMinutes: 30);
        $this->travel(30)->seconds();
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 29, null)->andReturn(true);

        $this->assertTrue(app(WifiAccessService::class)->authorizeDeviceForRedemption($device, $redemption, 'portal_redemption'));
    }

    public function test_an_access_that_ends_before_the_ban_is_left_alone(): void
    {
        $this->createGrantedAccess(hours: 1);
        $this->unifi->shouldNotReceive('isHealthy');
        $this->unifi->shouldNotReceive('authorizeDeviceForDuration');
        $this->unifi->shouldNotReceive('unauthorizeGuest');

        $this->saveBan('2026-12-06T14:00', '2026-12-06T18:00')
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved'))
            ->assertJsonPath('wifiFailed', false);

        $this->assertNull(TeenBan::query()->sole()->wifi_revoke_status);
    }

    public function test_saving_a_ban_shortens_the_access_in_progress_on_every_device(): void
    {
        $redemption = $this->createGrantedAccess(hours: 5);
        $this->createGrant($this->createDevice('aa:bb:cc:dd:ee:02'), $redemption);
        $this->createDevice('aa:bb:cc:dd:ee:03');
        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 60, null)->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with('aa:bb:cc:dd:ee:02', 60, null)->andReturn(true);
        $this->unifi->shouldNotReceive('unauthorizeGuest');

        $this->saveBan('2026-12-06T13:00', '2026-12-06T15:00')
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved'))
            ->assertJsonPath('wifiFailed', false);

        $this->assertSame('synced', TeenBan::query()->sole()->wifi_revoke_status);
        $this->assertSame(2, DeviceAccessGrant::query()->where('status', 'synced')->where('access_expires_at', now()->addHour())->count());
        $this->assertEquals(now()->addHours(5), $redemption->fresh()->access_expires_at);
    }

    public function test_an_older_purchase_still_running_is_shortened_too(): void
    {
        $olderRedemption = $this->createGrantedAccess(hours: 3);
        $this->createGrant(UserDevice::query()->sole(), $this->createRedemption(hours: 5));
        $this->unifi->shouldReceive('isHealthy')->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 60, null)->andReturn(true);

        $this->saveBan('2026-12-06T13:00', '2026-12-06T15:00')->assertOk();

        $this->assertEquals(now()->addHour(), $olderRedemption->deviceAccessGrants()->sole()->access_expires_at);
    }

    public function test_an_offline_device_is_revoked_then_gets_the_shorter_access_from_the_portal(): void
    {
        $redemption = $this->createGrantedAccess(hours: 5);
        $this->unifi->shouldReceive('isHealthy')->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 60, null)->andThrow(new \RuntimeException('Not connected'));
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->with(self::MAC)->andReturn(true);

        $this->saveBan('2026-12-06T13:00', '2026-12-06T15:00')
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved'))
            ->assertJsonPath('wifiFailed', false);

        $this->assertDatabaseHas('device_access_grants', ['mac_address' => self::MAC, 'status' => 'revoked', 'revoked_at' => now()]);

        $this->travel(20)->minutes();
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 40, null)->andReturn(true);
        $this->assertTrue(app(WifiAccessService::class)->authorizeDeviceForRedemption(UserDevice::query()->sole(), $redemption, 'portal_session_reuse'));
        $this->assertDatabaseHas('device_access_grants', ['mac_address' => self::MAC, 'status' => 'synced', 'revoked_at' => null]);
    }

    public function test_the_parent_is_warned_and_can_retry_when_unifi_is_unreachable(): void
    {
        $this->createGrantedAccess(hours: 5);
        $this->createGrant($this->createDevice('aa:bb:cc:dd:ee:02'), RewardRedemption::query()->sole());
        $this->unifi->shouldReceive('isHealthy')->once()->andThrow(new \RuntimeException('Controller unavailable'));

        $this->saveBan('2026-12-06T13:00', '2026-12-06T15:00')
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved_wifi_failed'))
            ->assertJsonPath('wifiFailed', true);

        $ban = TeenBan::query()->sole();
        $this->assertSame('failed', $ban->wifi_revoke_status);
        $this->assertStringContainsString('Controller unavailable', $ban->wifi_revoke_error);
        $this->getJson('/api/bootstrap')->assertJsonPath('teens.0.ban.revokeStatus', 'failed');

        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->twice()->andReturn(true);
        $this->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.wifi_synced'))
            ->assertJsonPath('wifiFailed', false);

        $this->assertSame('synced', $ban->fresh()->wifi_revoke_status);
        $this->assertNull($ban->fresh()->wifi_revoke_error);
    }

    public function test_a_device_that_unifi_refuses_to_shorten_and_revoke_is_tried_again(): void
    {
        $this->createGrantedAccess(hours: 5);
        $this->unifi->shouldReceive('isHealthy')->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->twice()->andThrow(new \RuntimeException('Not connected'));
        $this->unifi->shouldReceive('unauthorizeGuest')->twice()->andReturn(false, true);

        $this->saveBan('2026-12-06T13:00', '2026-12-06T15:00')
            ->assertJsonPath('message', __('messages.teen_ban.saved_wifi_failed'))
            ->assertJsonPath('wifiFailed', true);
        $this->assertEquals(now()->addHours(5), DeviceAccessGrant::query()->sole()->access_expires_at);

        $ban = TeenBan::query()->sole();
        $this->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")
            ->assertJsonPath('message', __('messages.teen_ban.wifi_synced'))
            ->assertJsonPath('wifiFailed', false);
        $this->assertSame('revoked', DeviceAccessGrant::query()->sole()->status);
    }

    public function test_retrying_during_the_ban_revokes_the_devices_that_reached_the_attempt_limit(): void
    {
        $this->createGrantedAccess(hours: 5);
        $ban = $this->createBan(startsInMinutes: -10);
        $ban->update(['wifi_revoke_status' => 'failed']);
        $ban->wifiRevocations()->create(['mac_address' => self::MAC, 'status' => 'failed', 'attempts' => 5]);
        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->with(self::MAC)->andReturn(true);

        $this->actingAs($this->parent)
            ->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.wifi_synced'))
            ->assertJsonPath('wifiFailed', false);

        $this->assertSame('synced', $ban->fresh()->wifi_revoke_status);
        $this->assertSame('revoked', DeviceAccessGrant::query()->sole()->status);
    }

    public function test_retrying_during_the_ban_keeps_the_failure_when_unifi_is_unreachable(): void
    {
        $this->createGrantedAccess(hours: 5);
        $ban = $this->createBan(startsInMinutes: -10);
        $this->unifi->shouldReceive('isHealthy')->once()->andThrow(new \RuntimeException('Controller unavailable'));

        $this->actingAs($this->parent)
            ->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")
            ->assertJsonPath('message', __('messages.teen_ban.wifi_failed'))
            ->assertJsonPath('wifiFailed', true);

        $this->assertSame('failed', $ban->fresh()->wifi_revoke_status);
    }

    public function test_cancelling_a_ban_gives_the_remaining_time_back(): void
    {
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $ban = $this->createBan(startsInMinutes: 60);
        $this->travel(30)->minutes();
        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 270, null)->andReturn(true);

        $this->actingAs($this->parent)->deleteJson("/api/teens/{$this->teen->id}/ban/{$ban->id}")->assertOk();

        $this->assertEquals(now()->addMinutes(270), DeviceAccessGrant::query()->sole()->access_expires_at);
    }

    public function test_postponing_a_ban_extends_the_access_to_its_new_start(): void
    {
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 120, null)->andReturn(true);

        $this->saveBan('2026-12-06T14:00', '2026-12-06T15:00')->assertOk();
    }

    public function test_a_ban_is_still_cancelled_when_unifi_is_unreachable(): void
    {
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $ban = $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('isHealthy')->once()->andThrow(new \RuntimeException('Controller unavailable'));

        $this->actingAs($this->parent)->deleteJson("/api/teens/{$this->teen->id}/ban/{$ban->id}")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.cancelled_wifi_not_extended'))
            ->assertJsonPath('wifiFailed', true);

        $this->assertNotNull($ban->fresh()->cancelled_at);
        $this->assertEquals(now()->addHour(), DeviceAccessGrant::query()->sole()->access_expires_at);
    }

    public function test_the_parent_is_told_when_unifi_refuses_to_give_the_time_back_and_the_portal_gives_it(): void
    {
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $ban = $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('isHealthy')->once()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 300, null)->andThrow(new \RuntimeException('Not connected'));

        $this->actingAs($this->parent)->deleteJson("/api/teens/{$this->teen->id}/ban/{$ban->id}")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.cancelled_wifi_not_extended'))
            ->assertJsonPath('wifiFailed', true);

        $grant = DeviceAccessGrant::query()->sole();
        $this->assertSame('failed', $grant->status);
        $this->assertSame('Not connected', $grant->error_message);
        $this->assertEquals(now()->addHour(), $grant->access_expires_at);

        $this->travel(60)->minutes();
        $this->unifi->shouldReceive('getConnectedClient')->andReturn(['id' => 'client', 'mac' => self::MAC, 'ssid' => 'Family Guest', 'ap_mac' => null]);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 240, null)->andReturn(true);
        $this->get('/portal?id='.self::MAC.'&ssid=Family%20Guest');
        $this->actingAs($this->teen)->get('/portal')->assertOk()->assertViewHas('state', 'ready');
    }

    public function test_a_refused_extension_is_tried_again_and_is_not_reported_as_access_during_the_ban(): void
    {
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('isHealthy')->twice()->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 120, null)->andThrow(new \RuntimeException('Not connected'));

        $this->saveBan('2026-12-06T14:00', '2026-12-06T15:00')
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved_wifi_not_extended'))
            ->assertJsonPath('wifiFailed', true);
        $this->assertNull(TeenBan::query()->sole()->wifi_revoke_status);

        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 120, null)->andReturn(true);
        $this->saveBan('2026-12-06T14:00', '2026-12-06T15:00')
            ->assertJsonPath('message', __('messages.teen_ban.saved'))
            ->assertJsonPath('wifiFailed', false);
        $this->assertEquals(now()->addHours(2), DeviceAccessGrant::query()->sole()->access_expires_at);
    }

    public function test_a_revoked_device_stays_revoked_when_its_time_cannot_be_given_back(): void
    {
        $this->createGrantedAccess(hours: 5);
        DeviceAccessGrant::query()->update(['status' => 'revoked', 'revoked_at' => now()]);
        $ban = $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('isHealthy')->andReturn(true);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->andThrow(new \RuntimeException('Not connected'));

        $this->actingAs($this->parent)->deleteJson("/api/teens/{$this->teen->id}/ban/{$ban->id}")
            ->assertJsonPath('wifiFailed', true);

        $grant = DeviceAccessGrant::query()->sole();
        $this->assertSame('revoked', $grant->status);
        $this->assertNotNull($grant->revoked_at);
    }

    public function test_the_portal_gives_the_remaining_time_back_once_the_ban_is_over(): void
    {
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $this->createBan(startsInMinutes: 60);
        $this->travel(150)->minutes();
        $this->unifi->shouldReceive('getConnectedClient')->andReturn(['id' => 'client', 'mac' => self::MAC, 'ssid' => 'Family Guest', 'ap_mac' => null]);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 150, null)->andReturn(true);

        $this->get('/portal?id='.self::MAC.'&ssid=Family%20Guest');
        $this->actingAs($this->teen)->get('/portal')->assertOk()->assertViewHas('state', 'ready');
        $this->get('/portal')->assertOk()->assertViewHas('state', 'ready');
    }

    public function test_the_portal_shows_the_shortened_end_time(): void
    {
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $this->createGrantedAccess(hours: 5, grantedMinutes: 60);
        $this->createBan(startsInMinutes: 60);
        $this->unifi->shouldReceive('getConnectedClient')->andReturn(['id' => 'client', 'mac' => self::MAC, 'ssid' => 'Family Guest', 'ap_mac' => null]);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 60, null)->andReturn(true);

        $this->get('/portal?id='.self::MAC.'&ssid=Family%20Guest');
        $this->actingAs($this->teen)->get('/portal')->assertOk()->assertSee('12:00 UTC')->assertDontSee('16:00 UTC');
    }

    public function test_only_a_parent_can_retry_and_only_for_a_current_ban_of_that_teen(): void
    {
        $ban = $this->createBan(startsInMinutes: 60);
        $otherTeen = User::factory()->create(['role' => 'teen']);

        $this->actingAs($this->teen)->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")->assertForbidden();
        $this->actingAs($this->parent)->postJson("/api/teens/{$otherTeen->id}/ban/{$ban->id}/wifi")->assertNotFound();

        $ban->update(['cancelled_at' => now()]);
        $this->postJson("/api/teens/{$this->teen->id}/ban/{$ban->id}/wifi")->assertUnprocessable();
    }

    private function saveBan(string $startsAt, string $endsAt): TestResponse
    {
        return $this->actingAs($this->parent)->postJson("/api/teens/{$this->teen->id}/ban", [
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
        ]);
    }

    private function createBan(int $startsInMinutes): TeenBan
    {
        return TeenBan::query()->create([
            'user_id' => $this->teen->id,
            'created_by' => $this->parent->id,
            'starts_at' => now()->addMinutes($startsInMinutes),
            'ends_at' => now()->addMinutes($startsInMinutes + 60),
        ]);
    }

    private function createDevice(string $mac = self::MAC): UserDevice
    {
        return UserDevice::create(['user_id' => $this->teen->id, 'mac_address' => $mac, 'status' => 'active']);
    }

    private function createRedemption(int $hours): RewardRedemption
    {
        return RewardRedemption::query()->create([
            'user_id' => $this->teen->id,
            'reward_id' => Reward::factory()->create(['type' => 'wifi'])->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now(),
            'access_expires_at' => now()->addHours($hours),
        ]);
    }

    private function createGrant(UserDevice $device, RewardRedemption $redemption, ?int $grantedMinutes = null): void
    {
        DeviceAccessGrant::query()->create([
            'user_id' => $this->teen->id,
            'reward_redemption_id' => $redemption->id,
            'device_id' => $device->id,
            'mac_address' => $device->mac_address,
            'source' => 'portal_redemption',
            'status' => 'synced',
            'authorized_at' => now(),
            'access_expires_at' => $grantedMinutes === null ? $redemption->access_expires_at : now()->addMinutes($grantedMinutes),
        ]);
    }

    private function createGrantedAccess(int $hours, ?int $grantedMinutes = null): RewardRedemption
    {
        $redemption = $this->createRedemption($hours);
        $this->createGrant($this->createDevice(), $redemption, $grantedMinutes);

        return $redemption;
    }
}
