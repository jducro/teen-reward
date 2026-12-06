<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\Reward;
use App\Models\TeenBan;
use App\Models\User;
use App\Models\UserDevice;
use App\Services\UniFiService;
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
            ->assertJsonPath('teens.0.ban.endsAt', '2026-12-06T15:30');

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
            ->assertCreated();

        $claimId = ChoreClaim::query()->sole()->id;
        $this->actingAs($parent)
            ->postJson("/api/claims/{$claimId}/approve")
            ->assertUnprocessable()
            ->assertJsonPath('message', $expectedMessage);

        $this->actingAs($teen)
            ->postJson("/api/rewards/{$reward->id}/redeem")
            ->assertUnprocessable()
            ->assertJsonPath('message', $expectedMessage);

        $this->assertSame(50, $teen->fresh()->points_balance);
        $this->assertDatabaseHas('chore_claims', ['id' => $claimId, 'status' => 'pending']);
        $this->assertDatabaseMissing('reward_redemptions', ['user_id' => $teen->id]);
    }

    public function test_portal_shows_ban_end_time_in_the_teen_message(): void
    {
        config(['services.unifi.portal_ssid' => 'Family Guest']);
        $teen = User::factory()->create(['role' => 'teen']);
        $ban = $this->createActiveBan($teen);

        $this->get('/portal?id=aa:bb:cc:dd:ee:ff&ssid=Family%20Guest')
            ->assertRedirect(route('portal.show'));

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
        $this->app->instance(UniFiService::class, $unifiService);

        $this->artisan('teens:apply-bans')->assertSuccessful();

        $this->assertDatabaseHas('teen_bans', [
            'user_id' => $teen->id,
            'wifi_revoke_status' => 'synced',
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
