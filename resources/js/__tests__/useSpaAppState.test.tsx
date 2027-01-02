import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSpaAppState } from '../hooks/useSpaAppState';
import { apiRequest } from '../spa/api';
import { EMPTY_PAYLOAD } from '../spa/utils';

vi.mock('../spa/api', () => ({ apiRequest: vi.fn() }));

beforeEach(() => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(cleanup);

type AppState = ReturnType<typeof useSpaAppState>;

async function renderAppState(role: 'teen' | 'parent') {
    vi.mocked(apiRequest).mockResolvedValue({ ...EMPTY_PAYLOAD, user: { id: 1, name: 'Sam', email: 'sam@example.com', role, pointsBalance: 0 } });
    const { result } = renderHook(() => useSpaAppState(), {
        wrapper: ({ children }: { children: ReactNode }) => <IntlProvider locale="en">{children}</IntlProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    return result;
}

it('opens the screen named by the address', async () => {
    window.history.replaceState(null, '', '/shop');

    expect((await renderAppState('teen')).current.page).toBe('shop');
});

it.each([
    ['/approvals', 'teen'],
    ['/devices', 'parent'],
    ['/unknown', 'parent'],
] as const)('falls back to the home screen for %s as a %s', async (path, role) => {
    window.history.replaceState(null, '', path);

    expect((await renderAppState(role)).current.page).toBe('home');
});

it('goes back to the previous screen, and starts each new one from its top', async () => {
    const app = await renderAppState('teen');

    act(() => app.current.setPage('tasks'));
    expect(window.location.pathname).toBe('/tasks');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    act(() => app.current.setPage('shop'));
    act(() => window.history.back());

    await waitFor(() => expect(app.current.page).toBe('tasks'));
    act(() => app.current.setPage('home'));
    expect(window.location.pathname).toBe('/');
});

it('updates the data when a parent comes back to the home screen, and keeps it when offline', async () => {
    const app = await renderAppState('parent');
    const loads = () => vi.mocked(apiRequest).mock.calls.filter(([url]) => url === '/api/bootstrap').length;
    const initialLoads = loads();

    act(() => app.current.setPage('tasks'));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(loads()).toBe(initialLoads);

    await act(async () => app.current.setPage('home'));
    expect(loads()).toBe(initialLoads + 1);

    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('offline'));
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(loads()).toBe(initialLoads + 2);
    expect(app.current.panelError).toBe('');
    expect(app.current.user?.name).toBe('Sam');
});

/** Starts two loads at once, and lets the test answer them in any order. */
async function renderWithTwoPendingLoads() {
    const app = await renderAppState('parent');
    const loads: Array<{ answer: (points: number) => void; fail: () => void }> = [];
    vi.mocked(apiRequest).mockImplementation(() => new Promise((resolve, reject) => {
        loads.push({
            answer: (pointsBalance) => resolve({ ...EMPTY_PAYLOAD, user: { id: 1, name: 'Sam', email: 'sam@example.com', role: 'parent', pointsBalance } }),
            fail: () => reject(new Error('offline')),
        });
    }));

    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(loads).toHaveLength(2);

    return { app, first: loads[0], second: loads[1] };
}

it('ignores a response that arrives after the one of a later load', async () => {
    const { app, first, second } = await renderWithTwoPendingLoads();

    await act(async () => second.answer(20));
    await act(async () => first.answer(10));

    expect(app.current.coins).toBe(20);
});

it('shows each response as it arrives when they come in order', async () => {
    const { app, first, second } = await renderWithTwoPendingLoads();

    await act(async () => first.answer(10));
    expect(app.current.coins).toBe(10);
    await act(async () => second.answer(20));

    expect(app.current.coins).toBe(20);
});

it('keeps the response of an earlier load when the later one fails', async () => {
    const { app, first, second } = await renderWithTwoPendingLoads();

    await act(async () => second.fail());
    await act(async () => first.answer(10));

    expect(app.current.coins).toBe(10);
});

it('keeps the page mounted while data is refreshed after an action', async () => {
    const payload = { ...EMPTY_PAYLOAD, user: { id: 1, name: 'Teen', email: 'teen@example.com', role: 'teen', pointsBalance: 0 } };
    vi.mocked(apiRequest).mockResolvedValue(payload);
    const loadingStates: boolean[] = [];
    const { result } = renderHook(() => {
        const state = useSpaAppState();
        loadingStates.push(state.loading);
        return state;
    }, {
        wrapper: ({ children }: { children: ReactNode }) => <IntlProvider locale="en">{children}</IntlProvider>,
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    loadingStates.length = 0;

    await act(async () => {
        await result.current.claimChore(1);
    });

    expect(vi.mocked(apiRequest).mock.calls.filter(([url]) => url === '/api/bootstrap')).toHaveLength(2);
    expect(loadingStates).not.toContain(true);
});

it.each([
    ['saving a ban', (app: AppState) => app.saveBan(2, '2026-12-29T10:00', '2026-12-29T12:00')],
    ['cancelling a ban', (app: AppState) => app.cancelBan(2, 7)],
    ['retrying', (app: AppState) => app.retryBanWifi(2, 7)],
])('shows a Wi-Fi failure as an error after %s, even once the data is refreshed', async (_name, runAction) => {
    const app = await renderAppState('parent');
    const bootstrap = await vi.mocked(apiRequest).mock.results[0].value;
    vi.mocked(apiRequest).mockImplementation(async (url) => (url === '/api/bootstrap' ? bootstrap : { message: 'Wi-Fi unchanged', wifiFailed: true }));

    await act(async () => {
        expect(await runAction(app.current)).toBe(true);
    });
    expect(app.current.panelError).toBe('Wi-Fi unchanged');
    expect(app.current.notice).toBe('');

    vi.mocked(apiRequest).mockImplementation(async (url) => (url === '/api/bootstrap' ? bootstrap : { message: 'Wi-Fi follows the ban', wifiFailed: false }));
    await act(async () => {
        await runAction(app.current);
    });
    expect(app.current.panelError).toBe('');
    expect(app.current.notice).toBe('Wi-Fi follows the ban');
});
