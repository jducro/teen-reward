import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoadingPage from '../components/LoadingPage';
import type { SpaAppState } from '../hooks/useSpaAppState';
import AuthenticatedApp from '../pages/AuthenticatedApp';

vi.mock('../pages/Activity', () => ({ default: () => <div>activity-page</div> }));

function renderApp(overrides: Record<string, unknown> = {}) {
    const logout = vi.fn();
    const app = {
        user: { id: 1, name: 'Alice', role: 'teen' },
        page: 'activity',
        busyKey: null,
        notice: '',
        panelError: '',
        isParent: false,
        payload: { stats: { pendingClaims: 0 }, devices: [], teens: [] },
        logout,
        setPage: vi.fn(),
        dismissAlert: vi.fn(),
        ...overrides,
    } as unknown as SpaAppState;

    render(
        <IntlProvider locale="en" messages={{}}>
            <AuthenticatedApp app={app} />
        </IntlProvider>,
    );

    return { logout };
}

afterEach(cleanup);

describe('App shell', () => {
    it('announces that the app is loading', () => {
        render(
            <IntlProvider locale="en" messages={{}}>
                <LoadingPage />
            </IntlProvider>,
        );

        expect(screen.getByRole('status').textContent).toContain('Loading');
    });

    it('logs out from the header button', () => {
        const { logout } = renderApp();

        fireEvent.click(screen.getByRole('button', { name: 'Log out' }));

        expect(logout).toHaveBeenCalledTimes(1);
    });

    it('disables the button while logging out', () => {
        renderApp({ busyKey: 'logout' });

        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Log out' }).disabled).toBe(true);
    });
});
