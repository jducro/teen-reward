<?php

namespace Tests\Feature;

use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class RewardFrequencyTest extends TestCase
{
    /**
     * Times are in the family's time zone, Europe/Paris. The last date is the first one of the next period.
     *
     * @return array<string, array{string, array<int, string>, string, string}>
     */
    public static function frequencies(): array
    {
        return [
            'daily' => ['daily', ['2026-12-23 00:10'], '2026-12-23 23:50', '2026-12-24 00:10'],
            'twice a week' => ['twice_weekly', ['2026-12-21 00:10', '2026-12-21 09:00'], '2026-12-27 23:50', '2026-12-28 00:10'],
            'weekly across the new year' => ['weekly', ['2026-12-28 00:10'], '2027-01-03 23:50', '2027-01-04 00:10'],
            'monthly' => ['monthly', ['2027-01-31 12:00'], '2027-01-31 23:50', '2027-02-01 00:10'],
        ];
    }

    /** @param  array<int, string>  $allowed */
    #[DataProvider('frequencies')]
    public function test_a_teen_waits_for_the_next_period_once_the_limit_is_reached(string $frequency, array $allowed, string $refused, string $next): void
    {
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->physical()->create(['points_cost' => 10, 'frequency' => $frequency]);
        $this->actingAs($teen);

        foreach ($allowed as $date) {
            $this->travelToParis($date);
            $this->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();
        }

        $pointsLeft = 100 - 10 * count($allowed);
        $this->travelToParis($refused);
        $this->postJson("/api/rewards/{$reward->id}/redeem")
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.reward.limit_reached', ['date' => CarbonImmutable::parse($next)->format('d/m/Y')]));
        $this->assertSame($pointsLeft, $teen->fresh()->points_balance);
        $this->getJson('/api/bootstrap')
            ->assertJsonPath('rewards.0.frequency', $frequency)
            ->assertJsonPath('rewards.0.nextPeriodOn', substr($next, 0, 10))
            ->assertJsonPath('rewards.0.limitReachedBy', [$teen->id]);

        $this->travelToParis($next);
        $this->getJson('/api/bootstrap')->assertJsonPath('rewards.0.limitReachedBy', []);
        $this->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();
    }

    public function test_a_reward_without_a_frequency_has_no_limit(): void
    {
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->physical()->create(['points_cost' => 10]);
        $this->actingAs($teen);

        $this->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();
        $this->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();

        $this->getJson('/api/bootstrap')
            ->assertJsonPath('rewards.0.frequency', 'none')
            ->assertJsonPath('rewards.0.nextPeriodOn', null)
            ->assertJsonPath('rewards.0.limitReachedBy', []);
    }

    public function test_the_limit_is_per_teen_and_per_reward_and_also_binds_parents(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        [$alice, $bob] = User::factory()->count(2)->create(['role' => 'teen', 'points_balance' => 100]);
        [$cinema, $pizza] = Reward::factory()->physical()->count(2)->create(['points_cost' => 10, 'frequency' => 'weekly']);
        $this->actingAs($parent);

        $this->postJson("/api/rewards/{$cinema->id}/redeem-for-teen", ['teen_id' => $alice->id])->assertCreated();
        $this->postJson("/api/rewards/{$cinema->id}/redeem-for-teen", ['teen_id' => $alice->id])->assertUnprocessable();
        $this->postJson("/api/rewards/{$cinema->id}/redeem-for-teen", ['teen_id' => $bob->id])->assertCreated();
        $this->postJson("/api/rewards/{$pizza->id}/redeem-for-teen", ['teen_id' => $alice->id])->assertCreated();

        $this->assertSame(80, $alice->fresh()->points_balance);
        $rewards = collect($this->getJson('/api/bootstrap')->json('rewards'))->pluck('limitReachedBy', 'id');
        $this->assertEqualsCanonicalizing([$alice->id, $bob->id], $rewards[$cinema->id]);
        $this->assertSame([$alice->id], $rewards[$pizza->id]);

        $this->actingAs($bob)->getJson('/api/bootstrap')->assertJsonMissing(['limitReachedBy' => [$alice->id]]);
    }

    public function test_a_failed_redemption_does_not_count(): void
    {
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->physical()->create(['points_cost' => 10, 'frequency' => 'monthly']);
        RewardRedemption::query()->create(['user_id' => $teen->id, 'reward_id' => $reward->id, 'status' => 'failed', 'redeemed_at' => now()]);

        $this->actingAs($teen)->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();
    }

    public function test_parent_sets_the_frequency(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $data = ['name' => 'Cinema', 'type' => 'physical', 'points_cost' => 10];
        $this->actingAs($parent);

        $this->postJson('/api/rewards', [...$data, 'frequency' => 'hourly'])->assertJsonValidationErrors('frequency');
        $this->postJson('/api/rewards', [...$data, 'frequency' => 'twice_weekly'])->assertCreated();
        $reward = Reward::query()->sole();
        $this->assertSame('twice_weekly', $reward->frequency);

        $this->putJson("/api/rewards/{$reward->id}", $data)->assertOk();
        $this->assertSame('twice_weekly', $reward->fresh()->frequency);
        $this->putJson("/api/rewards/{$reward->id}", [...$data, 'frequency' => 'none'])->assertOk();
        $this->assertSame('none', $reward->fresh()->frequency);
    }

    public function test_a_wifi_reward_never_has_a_limit(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'parent']));
        $reward = Reward::factory()->physical()->create(['frequency' => 'weekly']);

        $this->putJson("/api/rewards/{$reward->id}", ['name' => 'Wi-Fi', 'type' => 'wifi', 'points_cost' => 10, 'duration_minutes' => 60, 'frequency' => 'weekly'])->assertOk();

        $this->assertSame('none', $reward->fresh()->frequency);
    }

    private function travelToParis(string $date): void
    {
        $this->travelTo(CarbonImmutable::parse($date, 'Europe/Paris')->utc());
    }
}
