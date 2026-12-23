<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\User;
use App\Services\ClaimService;
use Carbon\Carbon;
use Illuminate\Support\Carbon as SupportCarbon;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CustomRecurrenceTest extends TestCase
{
    public function test_a_monthly_chore_created_on_the_31st_can_be_claimed_once_every_calendar_month(): void
    {
        $chore = $this->customChore('2027-01-31 10:00:00', 1, 'months');
        $teen = User::factory()->create(['role' => 'teen']);

        $attempts = [
            '2027-01-31 12:00:00' => 201,
            '2027-02-01 08:00:00' => 201,
            '2027-02-28 20:00:00' => 422,
            '2027-03-01 08:00:00' => 201,
            '2027-03-31 20:00:00' => 422,
            '2027-04-01 08:00:00' => 201,
        ];

        foreach ($attempts as $date => $expectedStatus) {
            $this->travelTo(SupportCarbon::parse($date));

            $status = $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->status();

            $this->assertSame($expectedStatus, $status, "Unexpected response on {$date}.");
        }

        $this->assertSame(
            ['2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01'],
            ChoreClaim::query()->orderBy('id')->get()
                ->map(fn (ChoreClaim $claim): string => Carbon::parse($claim->period_start)->toDateString())
                ->all(),
        );
    }

    #[DataProvider('monthlyPeriods')]
    public function test_custom_monthly_periods_follow_calendar_months(
        string $createdAt,
        int $interval,
        string $now,
        string $expectedPeriodStart,
    ): void {
        $periodStart = app(ClaimService::class)
            ->calculatePeriodStart($this->customChore($createdAt, $interval, 'months'), Carbon::parse($now));

        $this->assertSame($expectedPeriodStart, $periodStart->toDateString());
    }

    /**
     * @return array<string, array{string, int, string, string}>
     */
    public static function monthlyPeriods(): array
    {
        return [
            'mid-month creation, start of next month' => ['2027-01-15', 1, '2027-02-01 00:00:00', '2027-02-01'],
            'leap year' => ['2028-01-31', 1, '2028-02-29 12:00:00', '2028-02-01'],
            'across a year' => ['2027-12-31', 1, '2028-01-01 00:00:00', '2028-01-01'],
            'every two months, still in first period' => ['2026-12-31', 2, '2027-01-31 23:59:59', '2026-12-01'],
            'every two months, second period' => ['2026-12-31', 2, '2027-02-01 00:00:00', '2027-02-01'],
            'every two months, end of second period' => ['2026-12-31', 2, '2027-03-31 23:59:59', '2027-02-01'],
        ];
    }

    public function test_a_weekly_chore_created_midweek_can_be_claimed_again_on_monday(): void
    {
        $chore = $this->customChore('2027-01-06 10:00:00', 1, 'weeks');
        $teen = User::factory()->create(['role' => 'teen']);

        $attempts = [
            '2027-01-06 12:00:00' => 201,
            '2027-01-10 23:59:59' => 422,
            '2027-01-11 00:00:00' => 201,
            '2027-01-13 12:00:00' => 422,
            '2027-01-18 08:00:00' => 201,
        ];

        foreach ($attempts as $date => $expectedStatus) {
            $this->travelTo(SupportCarbon::parse($date));

            $status = $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->status();

            $this->assertSame($expectedStatus, $status, "Unexpected response on {$date}.");
        }
    }

    #[DataProvider('weeklyPeriods')]
    public function test_custom_weekly_periods_start_on_monday(
        string $createdAt,
        int $interval,
        string $now,
        string $expectedPeriodStart,
    ): void {
        $periodStart = app(ClaimService::class)
            ->calculatePeriodStart($this->customChore($createdAt, $interval, 'weeks'), Carbon::parse($now));

        $this->assertSame($expectedPeriodStart, $periodStart->toDateString());
    }

    /**
     * @return array<string, array{string, int, string, string}>
     */
    public static function weeklyPeriods(): array
    {
        return [
            'created on a Monday' => ['2027-01-04', 1, '2027-01-11 00:00:00', '2027-01-11'],
            'created on a Sunday' => ['2027-01-10', 1, '2027-01-11 00:00:00', '2027-01-11'],
            'every two weeks, still in first period' => ['2027-01-06', 2, '2027-01-17 23:59:59', '2027-01-04'],
            'every two weeks, second period' => ['2027-01-06', 2, '2027-01-18 00:00:00', '2027-01-18'],
        ];
    }

    private function customChore(string $createdAt, int $interval, string $unit): Chore
    {
        return Chore::factory()->create([
            'recurrence_type' => 'custom',
            'recurrence_interval' => $interval,
            'recurrence_unit' => $unit,
            'created_at' => $createdAt,
        ]);
    }
}
