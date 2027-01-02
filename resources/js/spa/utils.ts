import type { ApiError, AuthForm, BootstrapPayload } from '../type';

export const EMPTY_PAYLOAD: BootstrapPayload = {
    user: null,
    passkeys: [],
    teens: [],
    devices: [],
    chores: [],
    claims: [],
    redemptionsToDeliver: [],
    wifiSessions: [],
    rewards: [],
    stats: {
        availableChores: 0,
        pendingClaims: 0,
        rewardsRedeemed: 0,
    },
};

export const INITIAL_AUTH_FORM: AuthForm = {
    email: '',
    password: '',
    remember: true,
};

export function resolveErrorMessage(error: unknown) {
    const apiError = error as ApiError | undefined;

    if (apiError?.errors) {
        const firstKey = Object.keys(apiError.errors)[0];
        const firstMessage = firstKey ? apiError.errors[firstKey]?.[0] : '';

        if (firstMessage) {
            return firstMessage;
        }
    }

    return apiError?.message ?? 'Une erreur est survenue.';
}
