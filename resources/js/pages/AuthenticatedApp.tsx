import { AnimatePresence, motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import AlertBanner from '../components/AlertBanner';
import BanBanner from '../components/BanBanner';
import Button from '../components/Button';
import Navbar from '../components/Navbar';
import type { SpaAppState } from '../hooks/useSpaAppState';
import Dashboard from './Dashboard';
import ParentDashboard from './ParentDashboard';
import Approvals from './Approvals';
import Activity from './Activity';
import Shop from './Shop';
import Settings from './Settings';
import Teens from './Teens';
import Tasks from './Tasks';
import Devices from './Devices';

type AuthenticatedAppProps = {
    app: SpaAppState;
};

export default function AuthenticatedApp({ app }: AuthenticatedAppProps) {
    const intl = useIntl();

    // `app.user` is guaranteed non-null here: SpaApp only renders AuthenticatedApp once authenticated.
    if (!app.user) {
        return null;
    }

    const pendingActionCount = app.payload.stats.pendingClaims
        + app.payload.devices.filter((device) => device.status === 'pending_approval').length;

    return (
        <>
            {(app.notice || app.panelError) && (
                <AlertBanner
                    message={app.panelError || app.notice}
                    variant={app.panelError ? 'error' : 'success'}
                    onDismiss={app.dismissAlert}
                />
            )}

            <div className="flex justify-end px-5 pt-3">
                <Button
                    variant="secondary"
                    onClick={() => void app.logout()}
                    disabled={app.busyKey === 'logout'}
                >
                    {intl.formatMessage({ id: 'auth.action.logout', defaultMessage: 'Log out' })}
                </Button>
            </div>

            {app.user.ban ? <BanBanner ban={app.user.ban} /> : null}

            <AnimatePresence mode="wait">
                <motion.div
                    key={app.page}
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -50 }}
                    transition={{ duration: 0.3 }}
                    className="flex flex-col gap-[15px] p-5 pb-20 min-[900px]:px-7.5 min-[900px]:pt-7 min-[900px]:pb-24"
                >
                    {app.page === 'home' && app.isParent && (
                        <ParentDashboard
                            userName={app.user.name}
                            teens={app.payload.teens}
                            pendingActionCount={pendingActionCount}
                            availableChores={app.payload.stats.availableChores}
                            rewardsRedeemed={app.payload.stats.rewardsRedeemed}
                            onNavigate={app.setPage}
                        />
                    )}

                    {app.page === 'home' && !app.isParent && (
                        <Dashboard
                            coins={app.coins}
                            userName={app.user.name}
                            userId={app.user.id}
                            rewards={app.payload.rewards}
                            onNavigate={app.setPage}
                            pendingClaims={app.payload.stats.pendingClaims}
                            availableChores={app.payload.stats.availableChores}
                            rewardsRedeemed={app.payload.stats.rewardsRedeemed}
                        />
                    )}

                    {app.page === 'approvals' && app.isParent && (
                        <Approvals
                            claims={app.payload.claims}
                            error={app.panelError}
                            devices={app.payload.devices}
                            busyKey={app.busyKey}
                            teens={app.payload.teens}
                            availableChoresByTeen={app.payload.availableChoresByTeen}
                            onClaimForTeen={app.claimChoreForTeen}
                            onApproveClaim={app.approveClaim}
                            onRejectClaim={app.rejectClaim}
                            onApproveDevice={app.approveDevice}
                            onRejectDevice={app.rejectDevice}
                        />
                    )}

                    {app.page === 'tasks' && (
                        <Tasks
                            chores={app.payload.chores}
                            error={app.panelError}
                            coins={app.coins}
                            busyKey={app.busyKey}
                            canClaim={app.isTeen}
                            canManage={app.isParent}
                            onClaim={app.claimChore}
                            onCreate={app.createChore}
                            onUpdate={app.updateChore}
                            onDelete={app.deleteChore}
                        />
                    )}

                    {app.page === 'shop' && (
                        <Shop
                            rewards={app.payload.rewards}
                            teens={app.payload.teens}
                            error={app.panelError}
                            coins={app.coins}
                            canRedeem={app.isTeen}
                            canManage={app.isParent}
                            busyKey={app.busyKey}
                            onRedeem={app.redeemReward}
                            onRedeemForTeen={app.redeemRewardForTeen}
                            onCreate={app.createReward}
                            onUpdate={app.updateReward}
                            onDelete={app.deleteReward}
                        />
                    )}

                    {app.page === 'settings' && (
                        <Settings
                            busyKey={app.busyKey}
                            isParent={app.isParent}
                            passkeys={app.payload.passkeys}
                            passkeyName={app.passkeyName}
                            passkeyPassword={app.passkeyPassword}
                            profileForm={app.profileForm}
                            passwordForm={app.passwordForm}
                            deletePassword={app.deletePassword}
                            onUpdateProfile={app.updateProfile}
                            onUpdatePassword={app.updatePassword}
                            onDeleteAccount={app.deleteAccount}
                            onTestUniFiConnection={app.testUniFiConnection}
                            onRegisterPasskey={app.registerPasskey}
                            onDeletePasskey={app.deletePasskey}
                            onChangePasskeyName={app.updatePasskeyName}
                            onChangePasskeyPassword={app.updatePasskeyPassword}
                            onChangeProfile={app.updateProfileField}
                            onChangePassword={app.updatePasswordField}
                            onChangeDeletePassword={app.setDeletePassword}
                        />
                    )}

                    {app.page === 'activity' && (
                        <Activity teens={app.payload.teens} isParent={app.isParent} />
                    )}

                    {app.page === 'devices' && !app.isParent && (
                        <Devices
                            devices={app.payload.devices}
                            isParent={false}
                            busyKey={app.busyKey}
                            onRegister={app.registerDevice}
                            onUnregister={app.unregisterDevice}
                        />
                    )}

                    {app.page === 'teens' && (
                        <>
                            <Teens
                                teens={app.payload.teens}
                                busyKey={app.busyKey}
                                canManage={app.isParent}
                                onCreateTeen={app.createTeen}
                                onUpdateTeen={app.updateTeen}
                                onDeleteTeen={app.deleteTeen}
                                onSaveBan={app.saveBan}
                                onCancelBan={app.cancelBan}
                                error={app.panelError}
                            />
                            {app.isParent && (
                                <Devices
                                    devices={app.payload.devices}
                                    isParent
                                    busyKey={app.busyKey}
                                    onApprove={app.approveDevice}
                                    onReject={app.rejectDevice}
                                />
                            )}
                        </>
                    )}
                </motion.div>
            </AnimatePresence>
            <Navbar
                setPage={app.setPage}
                activePage={app.page}
                isParent={app.isParent}
                pendingActionCount={pendingActionCount}
            />
        </>
    );
}
