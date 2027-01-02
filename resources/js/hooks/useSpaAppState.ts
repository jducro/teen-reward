import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../spa/api';
import type { BootstrapPayload } from '../type';
import { EMPTY_PAYLOAD, resolveErrorMessage } from '../spa/utils';
import { useAuthState } from './spa/useAuthState';
import { useChoreState } from './spa/useChoreState';
import { useClaimState } from './spa/useClaimState';
import { useProfileState } from './spa/useProfileState';
import { useRewardState } from './spa/useRewardState';
import { useTeenState } from './spa/useTeenState';
import { useDeviceState } from './spa/useDeviceState';
import { usePage } from './spa/usePage';
import { isPageAvailable } from '../spa/navigation';

const request = apiRequest as (url: string, options?: { method?: string; body?: unknown }) => Promise<unknown>;

export function useSpaAppState() {
    const { page: requestedPage, setPage } = usePage();
    const [loading, setLoading] = useState(true);
    const [busyKey, setBusyKey] = useState('');
    const [notice, setNotice] = useState('');
    const [panelError, setPanelError] = useState('');
    const [payload, setPayload] = useState<BootstrapPayload>(EMPTY_PAYLOAD);

    // `loading` only covers the first load: later refreshes must not unmount the current page.
    // Loads can overlap: a response must not replace the data of a load that started after it.
    const lastStartedLoad = useRef(0);
    const lastAppliedLoad = useRef(0);
    const loadPayload = useCallback(async () => {
        const load = ++lastStartedLoad.current;
        const nextPayload = (await request('/api/bootstrap')) as BootstrapPayload;
        if (load < lastAppliedLoad.current) {
            return;
        }

        lastAppliedLoad.current = load;
        setPayload({
            ...EMPTY_PAYLOAD,
            ...nextPayload,
        });
    }, []);
    const refresh = useCallback(async () => {
        try {
            await loadPayload();
            setPanelError('');
        } catch (error) {
            setPanelError(resolveErrorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [loadPayload]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const dismissAlert = useCallback(() => {
        setNotice('');
        setPanelError('');
    }, []);

    const user = payload.user;
    const isTeen = user?.role === 'teen';
    const isParent = user?.role === 'parent';
    // The address may name a screen of the other role.
    const page = isPageAvailable(requestedPage, isParent) ? requestedPage : 'home';
    const coins = user?.pointsBalance ?? 0;

    // The home screen shows what is in progress: bring it up to date when a parent comes back to it. Offline, keep the last data.
    const isParentHome = isParent && page === 'home';
    const wasParentHome = useRef(true);
    useEffect(() => {
        const wasAlreadyThere = wasParentHome.current;
        wasParentHome.current = isParentHome || !user;
        if (!isParentHome) {
            return;
        }

        const update = () => void loadPayload().catch(() => undefined);
        const updateWhenVisible = () => {
            if (document.visibilityState === 'visible') {
                update();
            }
        };

        if (!wasAlreadyThere) {
            update();
        }
        document.addEventListener('visibilitychange', updateWhenVisible);

        return () => document.removeEventListener('visibilitychange', updateWhenVisible);
    }, [isParentHome, loadPayload, user === null]);

    const auth = useAuthState({
        refresh,
        setPage,
        setBusyKey,
        setPanelError,
        setNotice,
    });
    const chores = useChoreState({
        refresh,
        setBusyKey,
        setPanelError,
        setNotice,
    });
    const claims = useClaimState({
        refresh,
        setBusyKey,
        setPanelError,
        setNotice,
    });
    const rewards = useRewardState({
        refresh,
        setBusyKey,
        setPanelError,
        setNotice,
    });
    const teens = useTeenState({
        refresh,
        setBusyKey,
        setPanelError,
        setNotice,
    });
    const devices = useDeviceState({ refresh, setBusyKey, setPanelError, setNotice });
    const profile = useProfileState({
        user,
        refresh,
        setBusyKey,
        setPanelError,
        setNotice,
    });

    return {
        page,
        setPage,
        loading,
        busyKey,
        notice,
        panelError,
        dismissAlert,
        payload,
        user,
        isTeen,
        isParent,
        coins,
        ...auth,
        ...chores,
        ...claims,
        ...rewards,
        ...teens,
        ...devices,
        ...profile,
    };
}

export type SpaAppState = ReturnType<typeof useSpaAppState>;
