import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Activity from '../pages/Activity';
import { apiRequest } from '../spa/api';
import type { Claim, HistoryPage, Teen } from '../type';

vi.mock('../spa/api', () => ({ apiRequest: vi.fn() }));

const teens = [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }] as Teen[];
const emptyPage = { data: [], nextCursor: null };
let claimPages: Record<string, () => Promise<HistoryPage<Claim>>>;

function claimPage(titles: string[], nextCursor: string | null = null): HistoryPage<Claim> {
    return {
        data: titles.map((title, index) => ({
            id: Number(`${title.length}${index}`),
            status: 'approved',
            createdAt: null,
            user: { id: 1, name: 'Alice' },
            chore: { id: 1, title, pointsValue: 5 },
        })),
        nextCursor,
    };
}

function renderActivity(isParent = true) {
    render(
        <IntlProvider locale="en">
            <Activity teens={isParent ? teens : []} isParent={isParent} />
        </IntlProvider>,
    );

    return within(screen.getByRole('region', { name: 'Claim history' }));
}

beforeEach(() => {
    claimPages = {};
    vi.mocked(apiRequest).mockImplementation((url: string) => claimPages[url]?.() ?? Promise.resolve(emptyPage));
});

afterEach(() => {
    cleanup();
    vi.mocked(apiRequest).mockReset();
});

it('appends the next page and hides the button once everything is shown', async () => {
    claimPages['/api/claims'] = async () => claimPage(['Dishes'], 'abc');
    claimPages['/api/claims?cursor=abc'] = async () => claimPage(['Laundry']);
    const claims = renderActivity();

    fireEvent.click(await claims.findByRole('button', { name: 'Show more' }));

    expect(await claims.findByText('Laundry')).toBeTruthy();
    expect(claims.getByText('Dishes')).toBeTruthy();
    expect(claims.queryByRole('button')).toBeNull();
});

it('keeps the loaded items and retries the same page after an error', async () => {
    let attempts = 0;
    claimPages['/api/claims'] = async () => claimPage(['Dishes'], 'abc');
    claimPages['/api/claims?cursor=abc'] = async () => {
        attempts++;

        if (attempts === 1) {
            throw { message: 'Server down' };
        }

        return claimPage(['Laundry']);
    };
    const claims = renderActivity();

    fireEvent.click(await claims.findByRole('button', { name: 'Show more' }));
    expect((await claims.findByRole('alert')).textContent).toBe('Server down');
    expect(claims.getByText('Dishes')).toBeTruthy();

    fireEvent.click(claims.getByRole('button', { name: 'Try again' }));
    expect(await claims.findByText('Laundry')).toBeTruthy();
    expect(claims.queryByRole('alert')).toBeNull();
});

it('ignores a late response for a teen that is no longer selected', async () => {
    let resolveAlice: (page: HistoryPage<Claim>) => void = () => undefined;
    claimPages['/api/claims?teen_id=1'] = () => new Promise((resolve) => { resolveAlice = resolve; });
    claimPages['/api/claims?teen_id=2'] = async () => claimPage(['Bob task']);
    const claims = renderActivity();
    const filter = screen.getByLabelText('Show activity of');

    fireEvent.change(filter, { target: { value: '1' } });
    fireEvent.change(filter, { target: { value: '2' } });
    expect(await claims.findByText('Bob task')).toBeTruthy();
    resolveAlice(claimPage(['Alice task']));

    await waitFor(() => expect(claims.queryByText('Alice task')).toBeNull());
    expect(claims.getByText('Bob task')).toBeTruthy();
});

it('shows a teen neither the filter nor their own name', async () => {
    claimPages['/api/claims'] = async () => claimPage(['Dishes']);
    const claims = renderActivity(false);

    expect(await claims.findByText('Dishes')).toBeTruthy();
    expect(screen.queryByLabelText('Show activity of')).toBeNull();
    expect(claims.queryByText(/Alice/)).toBeNull();
});

it('lists redeemed vouchers with their code and status', async () => {
    claimPages['/api/redemptions'] = async () => ({
        data: [{ id: 1, status: 'fulfilled', redeemedAt: null, voucherCode: 'WIFI-123', user: { id: 1, name: 'Alice' }, reward: { id: 1, name: 'Movie night' } }],
        nextCursor: null,
    } as unknown as HistoryPage<Claim>);
    renderActivity();
    const vouchers = within(screen.getByRole('region', { name: 'Voucher history' }));

    expect(await vouchers.findByText('Movie night')).toBeTruthy();
    expect(vouchers.getByText('WIFI-123')).toBeTruthy();
    expect(vouchers.getByText('fulfilled')).toBeTruthy();
});

it('says who gave a reward', async () => {
    claimPages['/api/redemptions'] = async () => ({
        data: [{ id: 2, status: 'fulfilled', redeemedAt: null, voucherCode: null, user: { id: 1, name: 'Alice' }, reward: { id: 1, name: 'Cinema' }, givenBy: { id: 9, name: 'Dad' } }],
        nextCursor: null,
    } as unknown as HistoryPage<Claim>);
    renderActivity(false);

    expect(await screen.findByText('🎁 Given by Dad')).toBeTruthy();
});
