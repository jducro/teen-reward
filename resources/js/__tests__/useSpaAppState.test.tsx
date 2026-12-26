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
