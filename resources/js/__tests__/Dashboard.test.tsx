import { cleanup, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it } from 'vitest';
import Dashboard from '../pages/Dashboard';

afterEach(cleanup);

function renderDashboard(props: Partial<Parameters<typeof Dashboard>[0]> = {}) {
    render(
        <IntlProvider locale="en">
            <Dashboard userName="Alice" coins={175} level={2} pendingClaims={2} availableChores={4} rewardsRedeemed={7} {...props} />
        </IntlProvider>,
    );
}

it('shows a teen their points, level and the way to the next one', () => {
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Alice' })).toBeTruthy();
    expect(screen.getByText('175')).toBeTruthy();
    expect(screen.getByText(/Vacuum Apprentice/)).toBeTruthy();
    expect(screen.getByText('Next level in 75 coins')).toBeTruthy();
    expect(screen.getByText('50% toward level 3')).toBeTruthy();
});

it('announces the maximum level instead of a next one', () => {
    renderDashboard({ coins: 2500, level: 6 });

    expect(screen.getByText(/Maximum level reached/)).toBeTruthy();
    expect(screen.queryByText(/Next level in/)).toBeNull();
});

it('summarises missions, approvals and rewards without making them clickable', () => {
    renderDashboard();

    expect(screen.getByText('Available chores')).toBeTruthy();
    expect(screen.getByText('Pending approvals')).toBeTruthy();
    expect(screen.getByText('Rewards redeemed')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
});
