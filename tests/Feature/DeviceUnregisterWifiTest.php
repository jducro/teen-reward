<?php

namespace Tests\Feature;

use App\Models\DeviceAccessGrant;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use App\Models\UserDevice;
use App\Services\UniFiService;
use App\Services\WifiAccessService;
use Illuminate\Testing\TestResponse;
use Mockery\MockInterface;
use Tests\TestCase;

class DeviceUnregisterWifiTest extends TestCase
{
    private const MAC = 'aa:bb:cc:dd:ee:01';

    private User $teen;

    private UserDevice $device;

    private MockInterface $unifi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeSecond();
        $this->teen = User::factory()->create(['role' => 'teen']);
        $this->device = $this->createDevice(self::MAC);
        $this->unifi = $this->mock(UniFiService::class);
    }

    public function test_unregistering_a_device_ends_its_wifi_access_only(): void
    {
        $otherDevice = $this->createDevice('aa:bb:cc:dd:ee:02');
        $redemption = $this->createRedemption();
        $grant = $this->createGrant($redemption, $this->device);
        $otherGrant = $this->createGrant($redemption, $otherDevice);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->with(self::MAC)->andReturn(true);

        $this->unregister()->assertOk();

        $this->assertModelMissing($this->device);
        $this->assertSame('revoked', $grant->fresh()->status);
        $this->assertNotNull($grant->fresh()->revoked_at);
        $this->assertSame('synced', $otherGrant->fresh()->status);
        $this->assertTrue($redemption->fresh()->access_expires_at->isFuture());
    }

    public function test_a_device_stays_registered_when_unifi_is_unreachable(): void
    {
        $grant = $this->createGrant($this->createRedemption(), $this->device);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->andThrow(new \RuntimeException('Controller unavailable'));

        $this->assertRemovalIsRefused($grant);
    }

    public function test_a_device_stays_registered_when_unifi_does_not_confirm(): void
    {
        $grant = $this->createGrant($this->createRedemption(), $this->device);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->andReturn(false);

        $this->assertRemovalIsRefused($grant);
    }

    public function test_an_access_left_open_by_a_failed_change_is_ended_too(): void
    {
        $this->createGrant($this->createRedemption(), $this->device)->update(['status' => 'failed']);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->with(self::MAC)->andReturn(true);

        $this->unregister()->assertOk();

        $this->assertModelMissing($this->device);
    }

    public function test_an_access_that_unifi_rounded_up_is_ended_after_its_recorded_end(): void
    {
        $redemption = $this->createRedemption();
        $redemption->update(['access_expires_at' => now()->addSeconds(61)]);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 2, null)->andReturn(true);
        app(WifiAccessService::class)->authorizeDeviceForRedemption($this->device, $redemption, 'portal_redemption');
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->with(self::MAC)->andReturn(true);

        $this->travel(119)->seconds();
        $this->unregister()->assertOk();

        $this->assertModelMissing($this->device);
        $this->assertSame('revoked', DeviceAccessGrant::query()->sole()->status);
    }

    public function test_unifi_is_not_needed_when_the_device_has_no_access_left(): void
    {
        $this->createGrant($this->createRedemption(), $this->device)->update(['access_expires_at' => now()->subMinutes(2)]);
        $this->createGrant($this->createRedemption(), $this->device)->update(['status' => 'revoked', 'revoked_at' => now()]);
        $this->createGrant($this->createRedemption(), $this->device)->update(['status' => 'failed', 'authorized_at' => null]);
        $this->unifi->shouldNotReceive('unauthorizeGuest');

        $this->unregister()->assertOk();

        $this->assertModelMissing($this->device);
    }

    public function test_a_teen_cannot_end_the_access_of_someone_else(): void
    {
        $this->createGrant($this->createRedemption(), $this->device);
        $this->unifi->shouldNotReceive('unauthorizeGuest');

        $this->actingAs(User::factory()->create(['role' => 'teen']))
            ->deleteJson("/api/devices/{$this->device->id}")
            ->assertForbidden();

        $this->assertModelExists($this->device);
    }

    public function test_a_device_registered_again_gets_its_remaining_time_back(): void
    {
        $redemption = $this->createRedemption();
        $grant = $this->createGrant($redemption, $this->device);
        $this->unifi->shouldReceive('unauthorizeGuest')->once()->andReturn(true);
        $this->unregister()->assertOk();

        $registeredAgain = $this->createDevice(self::MAC);
        $this->unifi->shouldReceive('authorizeDeviceForDuration')->once()->with(self::MAC, 180, null)->andReturn(true);

        $this->assertTrue(app(WifiAccessService::class)->authorizeDeviceForRedemption($registeredAgain, $redemption, 'device_approval'));
        $this->assertSame('synced', $grant->fresh()->status);
        $this->assertNull($grant->fresh()->revoked_at);
    }

    private function assertRemovalIsRefused(DeviceAccessGrant $grant): void
    {
        $this->unregister()
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.device.unregister_wifi_failed'));

        $this->assertModelExists($this->device);
        $this->assertSame('synced', $grant->fresh()->status);
        $this->assertDatabaseMissing('device_events', ['action' => 'unregistered']);
    }

    private function unregister(): TestResponse
    {
        return $this->actingAs($this->teen)->deleteJson("/api/devices/{$this->device->id}");
    }

    private function createDevice(string $mac): UserDevice
    {
        return UserDevice::create(['user_id' => $this->teen->id, 'mac_address' => $mac, 'status' => 'active']);
    }

    private function createRedemption(): RewardRedemption
    {
        return RewardRedemption::query()->create([
            'user_id' => $this->teen->id,
            'reward_id' => Reward::factory()->create(['type' => 'wifi'])->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now(),
            'access_expires_at' => now()->addHours(3),
        ]);
    }

    private function createGrant(RewardRedemption $redemption, UserDevice $device): DeviceAccessGrant
    {
        return DeviceAccessGrant::query()->create([
            'user_id' => $this->teen->id,
            'reward_redemption_id' => $redemption->id,
            'device_id' => $device->id,
            'mac_address' => $device->mac_address,
            'source' => 'portal_redemption',
            'status' => 'synced',
            'authorized_at' => now(),
            'access_expires_at' => $redemption->access_expires_at,
        ]);
    }
}
