<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\User;
use App\Models\UserDevice;
use App\Services\UniFiService;
use App\Services\WifiAccessService;
use Carbon\Carbon;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Tests\TestCase;

class TeenBanTest extends TestCase
{
    private Carbon $frozenTime;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->frozenTime = Carbon::parse('2026-12-06 11:00:00', 'UTC');
        $this->travelTo($this->frozenTime);
        config(['services.unifi.portal_ssid' => null]);
    }

    public function test_parent_can_schedule_update_and_cancel_a_future_ban(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);

        $this->actingAs($parent)
            ->postJson("/api/teens/{$teen->id}/ban", [
                'starts_at' => '2026-12-06T14:00',
                'ends_at' => '2026-12-06T15:00',
            ])
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.saved'));

        $ban = TeenBan::query()->sole();
        $this->assertSame('2026-12-06 13:00:00', $ban->starts_at->format('Y-m-d H:i:s'));
        $this->assertSame('2026-12-06 14:00:00', $ban->ends_at->format('Y-m-d H:i:s'));

        $this->actingAs($parent)
            ->postJson("/api/teens/{$teen->id}/ban", [
                'starts_at' => '2026-12-06T14:30',
                'ends_at' => '2026-12-06T15:30',
            ])
            ->assertOk();

        $this->assertDatabaseCount('teen_bans', 1);
        $this->assertDatabaseHas('teen_bans', [
            'id' => $ban->id,
            'starts_at' => '2026-12-06 13:30:00',
            'ends_at' => '2026-12-06 14:30:00',
        ]);

        $this->actingAs($parent)
            ->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('teens.0.ban.startsAt', '2026-12-06T14:30')
            ->assertJsonPath('teens.0.ban.endsAt', '2026-12-06T15:30')
            ->assertJsonPath('teens.0.ban.timeZone', 'Europe/Paris');

        $this->actingAs($parent)
            ->deleteJson("/api/teens/{$teen->id}/ban/{$ban->id}")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen_ban.cancelled'));

        $this->assertDatabaseHas('teen_bans', ['id' => $ban->id, 'cancelled_at' => now()->toDateTimeString()]);
    }

    public function test_active_ban_blocks_point_awards_and_redemptions_with_the_end_time(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 50]);
        $ban = $this->createActiveBan($teen);
        $chore = Chore::factory()->create(['created_by' => $parent->id, 'recurrence_type' => 'none']);
        $reward = Reward::factory()->physical()->create(['points_cost' => 20]);
        $expectedMessage = __('messages.teen_ban.active_until', [
            'ends_at' => $ban->ends_at->copy()->setTimezone('Europe/Paris')->format('d/m/Y à H:i T'),
        ]);

        $this->actingAs($teen)
            ->postJson("/api/chores/{$chore->id}/claim")
            ->assertUnprocessable()
            ->assertJsonPath('message', $expectedMessage);

        $this->actingAs($teen)
            ->postJson("/api/rewards/{$reward->id}/redeem")
            ->assertUnprocessable()
            ->assertJsonPath('message', $expectedMessage);

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/redeem-for-teen", ['teen_id' => $teen->id])
            ->assertUnprocessable()
            ->assertJsonPath('message', $expectedMessage);

        $this->assertSame(50, $teen->fresh()->points_balance);
        $this->assertDatabaseMissing('chore_claims', ['user_id' => $teen->id]);
        $this->assertDatabaseMissing('reward_redemptions', ['user_id' => $teen->id]);
    }

    public function test_portal_shows_ban_end_time_in_the_teen_message(): void
    {
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);

        $this->get('/portal?id=aa:bb:cc:dd:ee:ff&ssid=Family%20Guest')
            ->assertRedirect(route('portal.show', ['device' => 'aa:bb:cc:dd:ee:ff']));

        $this->actingAs($teen)
            ->get('/portal')
            ->assertOk()
            ->assertSee(__('portal.banned', [
                'ends_at' => $ban->ends_at->copy()->setTimezone('Europe/Paris')->format('d/m/Y à H:i T'),
            ]));
    }

    public function test_english_ban_error_uses_an_english_date_and_time(): void
    {
        config(['app.locale' => 'en']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 50]);
        $this->createActiveBan($teen);
        $reward = Reward::factory()->physical()->create(['points_cost' => 20]);

        $this->actingAs($teen)
            ->postJson("/api/rewards/{$reward->id}/redeem")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'This action is unavailable until 12/06/2026 2:30 PM CET.');
    }

    public function test_scheduler_attempts_to_revoke_wifi_for_active_devices(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $this->createActiveBan($teen);
        UserDevice::create([
            'user_id' => $teen->id,
            'mac_address' => 'aa:bb:cc:dd:ee:ff',
            'status' => 'active',
        ]);

        $unifiService = $this->mock(UniFiService::class);
        $unifiService->shouldReceive('unauthorizeGuest')->once()->with('aa:bb:cc:dd:ee:ff')->andReturn(true);

        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_bans', [
            'user_id' => $teen->id,
            'wifi_revoke_status' => 'synced',
        ]);
    }

    public function test_active_ban_can_be_lifted_early(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);

        $this->actingAs($parent)
            ->deleteJson("/api/teens/{$teen->id}/ban/{$ban->id}")
            ->assertOk();

        $this->assertNotNull($ban->fresh()->cancelled_at);
        $this->assertFalse($teen->fresh()->isTemporarilyBanned());
    }

    public function test_deleting_ban_creator_preserves_ban_history(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = TeenBan::query()->create([
            'user_id' => $teen->id,
            'created_by' => $parent->id,
            'starts_at' => $this->frozenTime->copy()->addHour(),
            'ends_at' => $this->frozenTime->copy()->addHours(2),
        ]);

        $parent->delete();

        $this->assertDatabaseHas('teen_bans', ['id' => $ban->id, 'created_by' => null]);
    }

    public function test_ban_schedule_validates_dates_and_parent_access(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $payload = ['starts_at' => '2026-12-06T14:00', 'ends_at' => '2026-12-06T15:00'];

        $this->actingAs($teen)->postJson("/api/teens/{$teen->id}/ban", $payload)->assertForbidden();
        $this->actingAs($parent)->postJson("/api/teens/{$teen->id}/ban", [
            'starts_at' => '2026-12-06T11:00',
            'ends_at' => '2026-12-06T15:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('starts_at');
        $this->actingAs($parent)->postJson("/api/teens/{$teen->id}/ban", [
            'starts_at' => '2026-12-06T14:00',
            'ends_at' => '2026-12-06T13:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('ends_at');
    }

    public function test_future_ban_cannot_be_updated_to_start_in_the_past(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = TeenBan::query()->create([
            'user_id' => $teen->id,
            'created_by' => $parent->id,
            'starts_at' => $this->frozenTime->copy()->addHour(),
            'ends_at' => $this->frozenTime->copy()->addHours(2),
        ]);

        $this->actingAs($parent)->postJson("/api/teens/{$teen->id}/ban", [
            'starts_at' => '2026-12-06T11:00',
            'ends_at' => '2026-12-06T15:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('starts_at');

        $this->assertSame($this->frozenTime->copy()->addHour()->format('Y-m-d H:i:s'), $ban->fresh()->starts_at->format('Y-m-d H:i:s'));
    }

    public function test_editing_ban_period_resets_wifi_revocation_records(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);
        $ban->update(['wifi_revoke_status' => 'synced', 'wifi_revoke_attempted_at' => now()]);
        $ban->wifiRevocations()->create(['mac_address' => 'aa:bb:cc:dd:ee:10', 'status' => 'synced', 'attempts' => 1]);

        $this->actingAs($parent)->postJson("/api/teens/{$teen->id}/ban", [
            'starts_at' => '2026-12-06T11:30',
            'ends_at' => '2026-12-06T15:30',
        ])->assertOk();

        $this->assertDatabaseMissing('teen_ban_wifi_revocations', ['teen_ban_id' => $ban->id]);
        $this->assertNull($ban->fresh()->wifi_revoke_status);
        $this->assertNull($ban->fresh()->wifi_revoke_attempted_at);
    }

    public function test_bootstrap_includes_a_ban_for_each_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $firstTeen = User::factory()->create(['role' => 'teen', 'name' => 'A Teen']);
        $secondTeen = User::factory()->create(['role' => 'teen', 'name' => 'B Teen']);
        $firstBan = $this->createActiveBan($firstTeen);
        $secondBan = $this->createActiveBan($secondTeen);

        $this->actingAs($parent)->getJson('/api/bootstrap')->assertOk()
            ->assertJsonPath('teens.0.ban.id', $firstBan->id)
            ->assertJsonPath('teens.1.ban.id', $secondBan->id);
    }

    public function test_a_teen_is_told_about_their_ban_only_while_it_is_active(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $this->actingAs($teen)->getJson('/api/bootstrap')->assertOk()->assertJsonPath('user.ban', null);

        $ban = $this->createActiveBan($teen);
        $this->getJson('/api/bootstrap')
            ->assertJsonPath('user.ban.id', $ban->id)
            ->assertJsonPath('user.ban.active', true);

        $this->travelTo($ban->ends_at);
        $this->getJson('/api/bootstrap')->assertJsonPath('user.ban', null);
    }

    public function test_ban_ends_at_the_exact_end_instant(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);
        $this->travelTo($ban->ends_at);

        $this->assertFalse($teen->fresh()->isTemporarilyBanned());
    }

    public function test_wifi_access_service_does_not_authorize_a_banned_teen(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $device = UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:09', 'status' => 'active']);
        $this->createActiveBan($teen);
        $reward = Reward::factory()->create(['type' => 'wifi']);
        $redemption = RewardRedemption::query()->create([
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now()->subMinute(),
            'access_expires_at' => now()->addHour(),
        ]);
        $this->mock(UniFiService::class)->shouldNotReceive('authorizeDeviceForDuration');

        $this->assertFalse(app(WifiAccessService::class)->authorizeDeviceForRedemption($device, $redemption, 'device_approval'));
    }

    public function test_wifi_revocation_retries_only_failed_devices_and_stops_after_five_attempts(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);
        foreach (['aa:bb:cc:dd:ee:01', 'aa:bb:cc:dd:ee:02'] as $mac) {
            UserDevice::create(['user_id' => $teen->id, 'mac_address' => $mac, 'status' => 'active']);
        }

        $unifiService = $this->mock(UniFiService::class);
        $unifiService->shouldReceive('unauthorizeGuest')->with('aa:bb:cc:dd:ee:01')->once()->andReturn(true);
        $unifiService->shouldReceive('unauthorizeGuest')->with('aa:bb:cc:dd:ee:02')->times(5)->andThrow(new \RuntimeException('Controller unavailable'));

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->artisan('teens:apply-bans')->assertSuccessful();
        }

        $this->assertDatabaseHas('teen_ban_wifi_revocations', [
            'teen_ban_id' => $ban->id,
            'mac_address' => 'aa:bb:cc:dd:ee:01',
            'attempts' => 1,
            'status' => 'synced',
        ]);
        $this->assertDatabaseHas('teen_ban_wifi_revocations', [
            'teen_ban_id' => $ban->id,
            'mac_address' => 'aa:bb:cc:dd:ee:02',
            'attempts' => 5,
            'status' => 'failed',
        ]);
        $this->assertSame('failed', $ban->fresh()->wifi_revoke_status);
    }

    public function test_scheduler_revisits_active_bans_for_devices_added_after_the_first_pass(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $this->createActiveBan($teen);
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:11', 'status' => 'active']);
        $unifiService = $this->mock(UniFiService::class);
        $unifiService->shouldReceive('unauthorizeGuest')->once()->with('aa:bb:cc:dd:ee:11')->andReturn(true);
        $this->artisan('teens:apply-bans')->assertSuccessful();

        UserDevice::create(['user_id' => $teen->id, 'mac_address' => 'aa:bb:cc:dd:ee:12', 'status' => 'active']);
        $unifiService->shouldReceive('unauthorizeGuest')->once()->with('aa:bb:cc:dd:ee:12')->andReturn(true);
        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_ban_wifi_revocations', ['mac_address' => 'aa:bb:cc:dd:ee:12', 'status' => 'synced']);
    }

    public function test_scheduler_keeps_failed_voucher_revocation_failed_when_unifi_returns_false(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);
        $reward = Reward::factory()->create(['type' => 'wifi']);
        $redemption = RewardRedemption::query()->create([
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'status' => 'fulfilled',
            'voucher_code' => 'WIFI-VOUCHER-FAIL',
            'voucher_expires_at' => now()->addHour(),
        ]);
        $this->mock(UniFiService::class)->shouldReceive('revokeVoucher')->once()->with('WIFI-VOUCHER-FAIL')->andReturn(false);

        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_ban_wifi_revocations', [
            'teen_ban_id' => $ban->id,
            'mac_address' => 'voucher:'.$redemption->id,
            'status' => 'failed',
            'attempts' => 1,
        ]);
        $this->assertSame('failed', $ban->fresh()->wifi_revoke_status);
    }

    public function test_scheduler_keeps_device_revocation_failed_when_unifi_returns_false(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);
        $mac = 'aa:bb:cc:dd:ee:13';
        UserDevice::create(['user_id' => $teen->id, 'mac_address' => $mac, 'status' => 'active']);
        $this->mock(UniFiService::class)->shouldReceive('unauthorizeGuest')->once()->with($mac)->andReturn(false);

        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_ban_wifi_revocations', [
            'teen_ban_id' => $ban->id,
            'mac_address' => $mac,
            'status' => 'failed',
            'attempts' => 1,
            'error_message' => 'UniFi did not confirm guest access revocation.',
        ]);
        $this->assertStringContainsString('UniFi did not confirm guest access revocation.', $ban->fresh()->wifi_revoke_error);
    }

    public function test_scheduler_revokes_unexpired_wifi_vouchers(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $this->createActiveBan($teen);
        $reward = Reward::factory()->create(['type' => 'wifi']);
        $redemption = RewardRedemption::query()->create([
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'status' => 'fulfilled',
            'voucher_code' => 'WIFI-VOUCHER',
            'voucher_expires_at' => now()->addHour(),
        ]);
        $this->mock(UniFiService::class)->shouldReceive('revokeVoucher')->once()->with('WIFI-VOUCHER')->andReturn(true);

        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_ban_wifi_revocations', [
            'mac_address' => 'voucher:'.$redemption->id,
            'status' => 'synced',
            'attempts' => 1,
        ]);
    }

    private function createActiveBan(User $teen): TeenBan
    {
        return TeenBan::query()->create([
            'user_id' => $teen->id,
            'created_by' => User::factory()->create(['role' => 'parent'])->id,
            'starts_at' => $this->frozenTime->copy()->subHour(),
            'ends_at' => $this->frozenTime->copy()->addHours(2)->addMinutes(30),
        ]);
    }
}
