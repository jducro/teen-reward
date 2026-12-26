import { useIntl } from 'react-intl';
import { Passkeys } from '@laravel/passkeys';
import Button from '../components/Button';
import { TextField } from '../components/Field';
import Panel from '../components/Panel';
import type { SettingsProps } from '../type';

export default function Settings({
  busyKey,
  passkeys,
  isParent,
  profileForm,
  passwordForm,
  deletePassword,
  onLogout,
  onUpdateProfile,
  onUpdatePassword,
  onDeleteAccount,
  onTestUniFiConnection,
  onRegisterPasskey,
  onDeletePasskey,
  passkeyName,
  passkeyPassword,
  onChangePasskeyName,
  onChangePasskeyPassword,
  onChangeProfile,
  onChangePassword,
  onChangeDeletePassword,
}: SettingsProps) {
  const intl = useIntl();
  const passkeySupported = Passkeys.isSupported();

  return (
    <div className="grid grid-cols-1 gap-4">
      <h2 className="text-center text-[28px] font-black text-ink">⚙️ {intl.formatMessage({ id: 'account.title', defaultMessage: 'Account settings' })}</h2>

      <Button variant="secondary" className="justify-self-center" disabled={busyKey === 'logout'} onClick={() => void onLogout()}>
        {intl.formatMessage({ id: 'auth.action.logout', defaultMessage: 'Log out' })}
      </Button>

      <Panel>
        <form className="grid grid-cols-1 gap-3" onSubmit={onUpdateProfile}>
          <TextField
            id="account-name"
            label={intl.formatMessage({ id: 'auth.label.name', defaultMessage: 'Name' })}
            value={profileForm.name}
            onChange={(event) => onChangeProfile('name', event.target.value)}
            required
          />
          <TextField
            id="account-email"
            label={intl.formatMessage({ id: 'auth.label.email', defaultMessage: 'Email' })}
            type="email"
            value={profileForm.email}
            onChange={(event) => onChangeProfile('email', event.target.value)}
            required
          />
          <Button type="submit" className="justify-self-start" disabled={busyKey === 'profile:update'}>
            {intl.formatMessage({ id: 'account.action.saveProfile', defaultMessage: 'Save profile' })}
          </Button>
        </form>
      </Panel>

      <Panel>
        <form className="grid grid-cols-1 gap-3" onSubmit={onUpdatePassword}>
          <TextField
            id="current-password"
            label={intl.formatMessage({ id: 'account.label.currentPassword', defaultMessage: 'Current password' })}
            type="password"
            value={passwordForm.currentPassword}
            onChange={(event) => onChangePassword('currentPassword', event.target.value)}
            required
          />
          <TextField
            id="new-password"
            label={intl.formatMessage({ id: 'account.label.newPassword', defaultMessage: 'New password' })}
            type="password"
            value={passwordForm.password}
            onChange={(event) => onChangePassword('password', event.target.value)}
            required
          />
          <TextField
            id="confirm-password"
            label={intl.formatMessage({ id: 'account.label.confirmPassword', defaultMessage: 'Confirm password' })}
            type="password"
            value={passwordForm.passwordConfirmation}
            onChange={(event) => onChangePassword('passwordConfirmation', event.target.value)}
            required
          />
          <Button type="submit" className="justify-self-start" disabled={busyKey === 'profile:password'}>
            {intl.formatMessage({ id: 'account.action.updatePassword', defaultMessage: 'Update password' })}
          </Button>
        </form>
      </Panel>

      <Panel title={intl.formatMessage({ id: 'account.passkeys.title', defaultMessage: 'Face ID and passkeys' })}>
        <p>{intl.formatMessage({ id: 'account.passkeys.description', defaultMessage: 'Add a passkey to sign in with Face ID on this device. Keep your password as a fallback.' })}</p>
        {!passkeySupported ? <p className="text-sm text-muted">{intl.formatMessage({ id: 'account.passkeys.secureContextRequired', defaultMessage: 'Passkeys require a supported browser and a secure HTTPS connection.' })}</p> : null}
        <TextField
          id="passkey-name"
          label={intl.formatMessage({ id: 'account.passkeys.name', defaultMessage: 'Device name' })}
          value={passkeyName}
          onChange={(event) => onChangePasskeyName(event.target.value)}
        />
        <TextField
          id="passkey-current-password"
          label={intl.formatMessage({ id: 'account.passkeys.password', defaultMessage: 'Confirm your current password' })}
          type="password"
          autoComplete="current-password"
          value={passkeyPassword}
          onChange={(event) => onChangePasskeyPassword(event.target.value)}
        />
        <Button className="justify-self-start" disabled={!passkeySupported || busyKey === 'passkey:register' || !passkeyName.trim() || !passkeyPassword} onClick={() => void onRegisterPasskey()}>
          {intl.formatMessage({ id: 'account.passkeys.add', defaultMessage: 'Add passkey' })}
        </Button>
        {passkeys.map((passkey) => (
          <div className="flex items-center justify-between gap-3" key={passkey.id}>
            <span className="min-w-0 wrap-anywhere">{passkey.name}</span>
            <Button variant="danger" className="shrink-0" disabled={busyKey === `passkey:delete:${passkey.id}`} onClick={() => void onDeletePasskey(passkey.id)}>
              {intl.formatMessage({ id: 'account.passkeys.remove', defaultMessage: 'Remove' })}
            </Button>
          </div>
        ))}
      </Panel>

      <Panel>
        <form className="grid grid-cols-1 gap-3" onSubmit={onDeleteAccount}>
          <TextField
            id="delete-password"
            label={intl.formatMessage({ id: 'account.label.deletePassword', defaultMessage: 'Confirm password to delete account' })}
            type="password"
            value={deletePassword}
            onChange={(event) => onChangeDeletePassword(event.target.value)}
            required
          />
          <Button type="submit" variant="danger" className="justify-self-start" disabled={busyKey === 'profile:delete'}>
            {intl.formatMessage({ id: 'account.action.deleteAccount', defaultMessage: 'Delete account' })}
          </Button>
        </form>
      </Panel>

      {isParent ? (
        <Panel title={intl.formatMessage({ id: 'account.unifi.title', defaultMessage: 'UniFi integration' })}>
          <p>{intl.formatMessage({ id: 'account.unifi.description', defaultMessage: 'Test UniFi controller credentials and connectivity.' })}</p>
          <Button className="justify-self-start" disabled={busyKey === 'unifi:test-connection'} onClick={() => void onTestUniFiConnection()}>
            {intl.formatMessage({ id: 'account.unifi.testConnection', defaultMessage: 'Test UniFi connection' })}
          </Button>
        </Panel>
      ) : null}
    </div>
  );
}
