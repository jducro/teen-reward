import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Dashboard from '../pages/Dashboard';
import type { Reward } from '../type';

afterEach(cleanup);

const movie: Reward = { id: 1, name: 'Movie', pointsCost: 80, durationMinutes: 60, emoji: '🎬', type: 'physical', frequency: 'none', nextPeriodOn: null, limitReachedBy: [] };
const pizza: Reward = { ...movie, id: 2, name: 'Pizza', pointsCost: 200 };
const park: Reward = { ...movie, id: 3, name: 'Park', pointsCost: 600 };

function renderDashboard(props: Partial<Parameters<typeof Dashboard>[0]> = {}) {
    const onNavigate = vi.fn();
    render(
        <IntlProvider locale="en">
            <Dashboard userName="Alice" userId={7} coins={175} rewards={[park, movie, pizza]} pendingClaims={2} availableChores={4} rewardsRedeemed={7} onNavigate={onNavigate} {...props} />
        </IntlProvider>,
    );

    return onNavigate;
}

it('shows a teen their points and the next reward, without any level', () => {
    const onNavigate = renderDashboard();

    expect(screen.getByRole('heading', { name: 'Alice' })).toBeTruthy();
    expect(screen.getByText('175')).toBeTruthy();
    expect(screen.queryByText(/level/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Next reward.*Pizza.*25 more points to go/ }));
    expect(onNavigate).toHaveBeenCalledWith('shop');
});

it('skips a reward the teen must wait for', () => {
    renderDashboard({ rewards: [movie, { ...pizza, limitReachedBy: [7] }, park] });

    expect(screen.getByText('Park')).toBeTruthy();
});

it('shows the best reward within reach when none is out of reach', () => {
    renderDashboard({ coins: 900 });

    expect(screen.getByText('Park')).toBeTruthy();
    expect(screen.getByText(/You have enough points/)).toBeTruthy();
});

it('shows no goal without rewards', () => {
    renderDashboard({ rewards: [] });

    expect(screen.queryByText('Next reward')).toBeNull();
});

it('leads to the available missions', () => {
    const onNavigate = renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: /Available missions: 4/ }));

    expect(onNavigate).toHaveBeenCalledWith('tasks');
});

it('says so when there is no mission to do', () => {
    renderDashboard({ availableChores: 0 });

    expect(screen.getByText(/No mission to do right now/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /missions/ })).toBeNull();
});
