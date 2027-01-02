import type { FormEvent } from 'react';

export type Role = 'parent' | 'teen';
export type AppPage = 'home' | 'approvals' | 'tasks' | 'shop' | 'teens' | 'devices' | 'settings' | 'activity';

export type Device = {
    id: number;
    macAddress: string;
    name: string | null;
    status: 'pending_approval' | 'active' | 'rejected' | 'inactive';
    createdAt: string | null;
    user?: { id: number; name: string } | null;
};

export type User = {
    id: number;
    name: string;
    email: string;
    role: Role;
    pointsBalance: number;
    /** The ban in effect, for a teen. */
    ban?: TeenBanPeriod | null;
};

export type Chore = {
    id: number;
    title: string;
    description: string | null;
    pointsValue: number;
    category: 'quick' | 'fun' | 'big';
    emoji: string;
    active?: boolean;
    currentClaimStatus?: ClaimStatus | null;
    /** Why the parent rejected the teen's latest claim. */
    rejectionReason?: string | null;
    recurrenceType?: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
    recurrenceInterval?: number | null;
    recurrenceUnit?: 'days' | 'weeks' | 'months' | null;
};

export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export type Claim = {
    id: number;
    status: ClaimStatus;
    rejectionReason?: string | null;
    createdAt?: string | null;
    user?: {
        id: number;
        name: string;
    } | null;
    chore: {
        id: number;
        title: string;
        pointsValue: number;
        emoji?: string;
    } | null;
};

export type Redemption = {
    id: number;
    status: string;
    /** Null for redemptions older than the record of their price. */
    pointsSpent?: number | null;
    voucherCode: string | null;
    redeemedAt: string | null;
    user: { id: number; name: string } | null;
    reward: { id: number; name: string } | null;
};

export type HistoryPage<T> = {
    data: T[];
    nextCursor: string | null;
};

export type RewardType = 'physical' | 'wifi';

export type RewardFrequency = 'none' | 'daily' | 'twice_weekly' | 'weekly' | 'monthly';

export type Reward = {
    id: number;
    name: string;
    pointsCost: number;
    durationMinutes: number;
    emoji: string;
    type: RewardType;
    /** How often each teen can redeem it. */
    frequency: RewardFrequency;
    /** First day of the next period (YYYY-MM-DD), or null without a limit. */
    nextPeriodOn: string | null;
    /** Ids of the teens who must wait for the next period: at most their own id for a teen. */
    limitReachedBy: number[];
    portalOnly?: boolean;
};

export type TeenBanPeriod = {
    id: number;
    startsAt: string;
    endsAt: string;
    startsAtIso: string;
    endsAtIso: string;
    timeZone: string;
    active: boolean;
    revokeStatus: string | null;
};

export type Teen = {
    id: number;
    name: string;
    /** Null when a parent manages the account and the teen cannot sign in. */
    email: string | null;
    pointsBalance: number;
    ban: TeenBanPeriod | null;
};

/** One per teen: rewards redeemed to extend the access belong to the same session. */
export type WifiSession = {
    teen: { id: number; name: string };
    startedAt: string;
    endsAt: string;
};

export type TeenDraft = {
    name: string;
    email: string;
    pointsBalance: number;
    password: string;
    passwordConfirmation: string;
};

export type BootstrapPayload = {
    user: User | null;
    passkeys: Array<{ id: number; name: string; lastUsedAt: string | null }>;
    teens: Teen[];
    devices: Device[];
    availableChoresByTeen?: Record<number, Chore[]>;
    chores: Chore[];
    claims: Claim[];
    /** Physical rewards teens paid for, oldest first. Empty for a teen. */
    redemptionsToDeliver: Redemption[];
    /** Wi-Fi access in progress, the next one to end first. Empty for a teen. */
    wifiSessions: WifiSession[];
    rewards: Reward[];
    stats: {
        availableChores: number;
        pendingClaims: number;
        rewardsRedeemed: number;
    };
};

export type ApiError = {
    message?: string;
    errors?: Record<string, string[]>;
};

export type ApiSuccessPayload = {
    message?: string;
    voucherCode?: string;
    wifiFailed?: boolean;
};

export type ChoreDraft = {
    title: string;
    description: string;
    pointsValue: number;
    category: 'quick' | 'fun' | 'big';
    emoji: string;
    recurrenceType: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
    recurrenceInterval: number;
    recurrenceUnit: 'days' | 'weeks' | 'months';
};

export type RewardDraft = {
    name: string;
    pointsCost: number;
    durationMinutes: number;
    emoji: string;
    type: RewardType;
    frequency: RewardFrequency;
};

export type RedeemResult = {
    ok: boolean;
    voucherCode: string;
};

export type AuthForm = {
    email: string;
    password: string;
    remember: boolean;
};

export type LoginProps = {
    authForm: AuthForm;
    busy: boolean;
    error: string;
    onChange: <Field extends keyof AuthForm>(field: Field, value: AuthForm[Field]) => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export type LoginHandler = (event: FormEvent<HTMLFormElement>) => Promise<void>;
export type LogoutHandler = () => Promise<void>;

export type DashboardProps = {
    coins: number;
    userName: string;
    userId: number;
    rewards: Reward[];
    pendingClaims: number;
    availableChores: number;
    rewardsRedeemed: number;
    onNavigate: (page: AppPage) => void;
};

export type ParentDashboardProps = {
    userName: string;
    teens: Teen[];
    wifiSessions: WifiSession[];
    pendingActionCount: number;
    availableChores: number;
    rewardsRedeemed: number;
    onNavigate: (page: AppPage) => void;
};

export type ApprovalsProps = {
    error?: string;
    claims: Claim[];
    redemptionsToDeliver: Redemption[];
    devices: Device[];
    busyKey: string;
    teens: Teen[];
    availableChoresByTeen?: Record<number, Chore[]>;
    onClaimForTeen: (choreId: number, teenId: number) => Promise<boolean>;
    onApproveClaim: (claimId: number) => Promise<boolean>;
    onRejectClaim: (claimId: number, reason: string) => Promise<boolean>;
    onDeliverRedemption: (redemptionId: number) => Promise<boolean>;
    onCancelRedemption: (redemptionId: number) => Promise<boolean>;
    onApproveDevice: (deviceId: number) => Promise<unknown>;
    onRejectDevice: (deviceId: number) => Promise<unknown>;
};

export type SettingsProps = {
    busyKey: string;
    isParent: boolean;
    passkeys: Array<{ id: number; name: string; lastUsedAt: string | null }>;
    passkeyName: string;
    passkeyPassword: string;
    profileForm: {
        name: string;
        email: string;
    };
    passwordForm: {
        currentPassword: string;
        password: string;
        passwordConfirmation: string;
    };
    deletePassword: string;
    onLogout: LogoutHandler;
    onUpdateProfile: (event: FormEvent<HTMLFormElement>) => Promise<void>;
    onUpdatePassword: (event: FormEvent<HTMLFormElement>) => Promise<void>;
    onDeleteAccount: (event: FormEvent<HTMLFormElement>) => Promise<void>;
    onTestUniFiConnection: () => Promise<void>;
    onRegisterPasskey: () => Promise<void>;
    onDeletePasskey: (passkeyId: number) => Promise<void>;
    onChangePasskeyName: (name: string) => void;
    onChangePasskeyPassword: (password: string) => void;
    onChangeProfile: (field: 'name' | 'email', value: string) => void;
    onChangePassword: (field: 'currentPassword' | 'password' | 'passwordConfirmation', value: string) => void;
    onChangeDeletePassword: (value: string) => void;
};

export type ActivityProps = {
    teens: Teen[];
    isParent: boolean;
};

export type TasksProps = {
    chores: Chore[];
    error?: string;
    coins: number;
    busyKey: string;
    canClaim: boolean;
    canManage: boolean;
    onClaim: (choreId: number) => Promise<boolean>;
    onCreate: (input: ChoreDraft) => Promise<boolean>;
    onUpdate: (choreId: number, input: ChoreDraft) => Promise<boolean>;
    onDelete: (choreId: number) => Promise<boolean>;
};

export type ShopProps = {
    rewards: Reward[];
    teens: Teen[];
    error?: string;
    coins: number;
    canRedeem: boolean;
    canManage: boolean;
    busyKey: string;
    onRedeem: (rewardId: number) => Promise<RedeemResult>;
    onRedeemForTeen: (rewardId: number, teenId: number) => Promise<boolean>;
    onCreate: (input: RewardDraft) => Promise<boolean>;
    onUpdate: (rewardId: number, input: RewardDraft) => Promise<boolean>;
    onDelete: (rewardId: number) => Promise<boolean>;
};

export type DoneTask = {
    id: number;
    name: string;
    coins: number;
};

export type PurchasedReward = {
    name: string;
    emoji: string;
    voucherCode: string;
};
