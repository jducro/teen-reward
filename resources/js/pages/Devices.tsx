import { useState } from 'react';
import { useIntl } from 'react-intl';
import Button from '../components/Button';
import { TextField } from '../components/Field';
import ItemCard from '../components/ItemCard';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
import type { Device } from '../type';

type DevicesProps = {
  devices: Device[];
  busyKey: string;
} & (
  | {
    isParent: false;
    onRegister: (macAddress: string, name: string) => Promise<unknown>;
    onUnregister: (deviceId: number) => Promise<unknown>;
  }
  | {
    isParent: true;
    /** `devices` only holds the ones waiting for a decision. */
    pendingOnly?: boolean;
    onApprove: (deviceId: number) => Promise<unknown>;
    onReject: (deviceId: number) => Promise<unknown>;
  }
);

export default function Devices(props: DevicesProps) {
  const { devices, busyKey, isParent } = props;
  const intl = useIntl();
  const pendingOnly = props.isParent && props.pendingOnly === true;
  const [macAddress, setMacAddress] = useState('');
  const [name, setName] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (props.isParent) {
      return;
    }

    const succeeded = await props.onRegister(macAddress.trim(), name.trim());
    if (succeeded) {
      setMacAddress('');
      setName('');
    }
  }

  return (
    <Panel
      title={<>📱 {pendingOnly
        ? intl.formatMessage({ id: 'devices.pendingTitle', defaultMessage: 'Devices to approve' })
        : intl.formatMessage({ id: 'devices.title', defaultMessage: 'Devices' })}</>}
    >
      {!isParent ? (
        <>
          <p>{intl.formatMessage({ id: 'devices.instructions', defaultMessage: 'Register a device to request direct Wi-Fi access. Use the MAC address for this Wi-Fi network and turn off private or randomized MAC addresses for it.' })}</p>
          <form className="mb-3 grid grid-cols-1 gap-3" onSubmit={(event) => void submit(event)}>
            <TextField
              id="device-name"
              label={intl.formatMessage({ id: 'devices.name', defaultMessage: 'Device name' })}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="My phone"
            />
            <TextField
              id="device-mac"
              label={intl.formatMessage({ id: 'devices.mac', defaultMessage: 'MAC address' })}
              value={macAddress}
              onChange={(event) => setMacAddress(event.target.value)}
              placeholder="AA:BB:CC:DD:EE:FF"
              pattern="^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$"
              required
            />
            <Button type="submit" className="justify-self-start" disabled={busyKey === 'device:create'}>
              {intl.formatMessage({ id: 'devices.register', defaultMessage: 'Request registration' })}
            </Button>
          </form>
        </>
      ) : null}

      {devices.length === 0 ? (
        <p className="text-sm text-muted">
          {pendingOnly
            ? intl.formatMessage({ id: 'devices.noPending', defaultMessage: 'No devices are waiting for approval.' })
            : intl.formatMessage({ id: 'devices.empty', defaultMessage: 'No registered devices yet.' })}
        </p>
      ) : devices.map((device) => (
        <ItemCard
          key={device.id}
          stacked={isParent}
          title={device.name || intl.formatMessage({ id: 'devices.unnamed', defaultMessage: 'Device' })}
          meta={<>{device.user ? `${device.user.name} · ` : ''}<code>{device.macAddress}</code></>}
          badge={pendingOnly ? null : (
            <StatusBadge status={device.status}>
              {intl.formatMessage({ id: `devices.status.${device.status}`, defaultMessage: device.status.replaceAll('_', ' ') })}
            </StatusBadge>
          )}
        >
          {props.isParent && device.status === 'pending_approval' ? (
            <div className="flex gap-2.5">
              <Button variant="approve" disabled={busyKey === `device:approve:${device.id}`} onClick={() => void props.onApprove(device.id)}>
                {intl.formatMessage({ id: 'devices.approve', defaultMessage: 'Approve' })}
              </Button>
              <Button variant="reject" disabled={busyKey === `device:reject:${device.id}`} onClick={() => void props.onReject(device.id)}>
                {intl.formatMessage({ id: 'devices.reject', defaultMessage: 'Reject' })}
              </Button>
            </div>
          ) : null}
          {!props.isParent ? (
            <Button
              variant="danger"
              disabled={busyKey === `device:delete:${device.id}`}
              onClick={() => {
                if (window.confirm(intl.formatMessage({ id: 'devices.confirmRemove', defaultMessage: 'Unregister this device and revoke its Wi-Fi access?' }))) {
                  void props.onUnregister(device.id);
                }
              }}
            >
              {intl.formatMessage({ id: 'devices.unregister', defaultMessage: 'Unregister' })}
            </Button>
          ) : null}
        </ItemCard>
      ))}
    </Panel>
  );
}
