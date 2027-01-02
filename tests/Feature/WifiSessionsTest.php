<?php

namespace Tests\Feature;

use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class WifiSessionsTest extends TestCase
{
    use RefreshDatabase;

    private User $parent;

    private User $teen;

    private Reward $wifi;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2027-01-02 12:00:00', 'UTC'));
        $this->parent = User::factory()->create(['role' => 'parent']);
        $this->teen = User::factory()->create(['role' => 'teen', 'name' => 'Alice']);
        $this->wifi = Reward::factory()->create(['type' => 'wifi']);
    }

    public function test_parent_sees_the_sessions_in_progress_with_the_next_one_to_end_first(): void
    {
        $otherTeen = User::factory()->create(['role' => 'teen', 'name' => 'Bob']);
        $this->redeem($this->teen, '11:00', '14:00');
        $this->redeem($otherTeen, '11:30', '12:30');

        $this->assertSessions([
            ['teen' => ['id' => $otherTeen->id, 'name' => 'Bob'], 'startedAt' => '2027-01-02T11:30:00+00:00', 'endsAt' => '2027-01-02T12:30:00+00:00'],
            ['teen' => ['id' => $this->teen->id, 'name' => 'Alice'], 'startedAt' => '2027-01-02T11:00:00+00:00', 'endsAt' => '2027-01-02T14:00:00+00:00'],
        ]);
    }

    public function test_extensions_belong_to_one_session_that_starts_with_the_first_reward(): void
    {
        $this->redeem($this->teen, '08:00', '09:00');
        $this->redeem($this->teen, '10:00', '11:00');
        $this->redeem($this->teen, '10:30', '12:00');
        $this->redeem($this->teen, '11:45', '13:00');

        $this->assertSessions([
            ['teen' => ['id' => $this->teen->id, 'name' => 'Alice'], 'startedAt' => '2027-01-02T10:00:00+00:00', 'endsAt' => '2027-01-02T13:00:00+00:00'],
        ]);
    }

    public function test_ended_failed_and_physical_redemptions_are_not_sessions(): void
    {
        $this->redeem($this->teen, '10:00', '12:00');
        $this->redeem($this->teen, '11:00', '13:00', ['status' => 'failed', 'unifi_sync_status' => 'failed']);
        $this->redeem($this->teen, '11:00', '13:00', ['reward_id' => Reward::factory()->create(['type' => 'physical'])->id]);

        $this->assertSessions([]);
    }

    public function test_a_ban_hides_the_session_and_a_coming_ban_shortens_it(): void
    {
        $this->redeem($this->teen, '11:00', '15:00');
        $ban = TeenBan::query()->create([
            'user_id' => $this->teen->id,
            'created_by' => $this->parent->id,
            'starts_at' => now()->addHour(),
            'ends_at' => now()->addHours(5),
        ]);

        $this->actingAs($this->parent)->getJson('/api/bootstrap')->assertJsonPath('wifiSessions.0.endsAt', '2027-01-02T13:00:00+00:00');

        $ban->update(['starts_at' => now()->subMinute()]);
        $this->assertSessions([]);
    }

    public function test_teen_does_not_receive_the_sessions(): void
    {
        $this->redeem($this->teen, '11:00', '14:00');

        $this->actingAs($this->teen)->getJson('/api/bootstrap')->assertOk()->assertJsonPath('wifiSessions', []);
    }

    /** @param list<array<string, mixed>> $expected */
    private function assertSessions(array $expected): void
    {
        $this->actingAs($this->parent)->getJson('/api/bootstrap')->assertOk()->assertJsonPath('wifiSessions', $expected);
    }

    /** @param array<string, mixed> $attributes */
    private function redeem(User $teen, string $redeemedAt, string $expiresAt, array $attributes = []): void
    {
        RewardRedemption::query()->create([
            'user_id' => $teen->id,
            'reward_id' => $this->wifi->id,
            'status' => 'fulfilled',
            'unifi_sync_status' => 'synced',
            'redeemed_at' => now()->setTimeFromTimeString($redeemedAt),
            'access_expires_at' => now()->setTimeFromTimeString($expiresAt),
            ...$attributes,
        ]);
    }
}
