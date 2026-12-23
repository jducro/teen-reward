import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import { useSpaAppState } from '../hooks/useSpaAppState';
import { apiRequest } from '../spa/api';
import { EMPTY_PAYLOAD } from '../spa/utils';

vi.mock('../spa/api', () => ({ apiRequest: vi.fn() }));

afterEach(cleanup);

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
