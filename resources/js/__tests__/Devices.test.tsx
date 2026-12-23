import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntlProvider } from 'react-intl';
import Devices from '../pages/Devices';

afterEach(cleanup);

describe('Devices', () => {
    it('lets a teen submit a device MAC and explains private address settings', () => {
        const onRegister = vi.fn().mockResolvedValue(true);
        render(
            <IntlProvider locale="en">
                <Devices devices={[]} isParent={false} busyKey="" onRegister={onRegister} onUnregister={vi.fn()} />
            </IntlProvider>,
        );

        fireEvent.change(screen.getByLabelText('Device name'), { target: { value: 'Phone' } });
        fireEvent.change(screen.getByLabelText('MAC address'), { target: { value: 'aa:bb:cc:dd:ee:ff' } });
        fireEvent.click(screen.getByRole('button', { name: 'Request registration' }));

        expect(onRegister).toHaveBeenCalledWith('aa:bb:cc:dd:ee:ff', 'Phone');
        expect(screen.getByText(/turn off private or randomized MAC addresses/i)).toBeTruthy();
    });

    it('shows pending device approvals to parents', () => {
        const onApprove = vi.fn();
        render(
            <IntlProvider locale="en">
                <Devices
                    devices={[{ id: 1, macAddress: 'aa:bb:cc:dd:ee:ff', name: 'Phone', status: 'pending_approval', createdAt: null, user: { id: 2, name: 'Teen' } }]}
                    isParent
                    busyKey=""
                    onApprove={onApprove}
                    onReject={vi.fn()}
                />
            </IntlProvider>,
        );

        expect(screen.getByText(/Teen/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        expect(onApprove).toHaveBeenCalledWith(1);
    });

    it('shows parents every device with its status, and decisions only for pending ones', () => {
        const device = { macAddress: 'aa:bb:cc:dd:ee:ff', createdAt: null, user: { id: 2, name: 'Teen' } };
        render(
            <IntlProvider locale="en">
                <Devices
                    devices={[
                        { ...device, id: 1, name: 'Phone', status: 'active' },
                        { ...device, id: 2, name: 'Tablet', status: 'rejected' },
                        { ...device, id: 3, name: 'Console', status: 'pending_approval' },
                    ]}
                    isParent
                    busyKey=""
                    onApprove={vi.fn()}
                    onReject={vi.fn()}
                />
            </IntlProvider>,
        );

        expect(screen.getByText('active')).toBeTruthy();
        expect(screen.getByText('rejected')).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(1);
    });

    it.each([
        [true, ''],
        [false, 'Phone'],
    ])('clears the registration form only when the request succeeds (%s)', async (succeeded, expectedName) => {
        const onRegister = vi.fn().mockResolvedValue(succeeded);
        render(
            <IntlProvider locale="en">
                <Devices devices={[]} isParent={false} busyKey="" onRegister={onRegister} onUnregister={vi.fn()} />
            </IntlProvider>,
        );
        const name = screen.getByLabelText<HTMLInputElement>('Device name');

        fireEvent.change(name, { target: { value: 'Phone' } });
        fireEvent.change(screen.getByLabelText('MAC address'), { target: { value: 'aa:bb:cc:dd:ee:ff' } });
        fireEvent.click(screen.getByRole('button', { name: 'Request registration' }));

        await waitFor(() => expect(onRegister).toHaveBeenCalled());
        await waitFor(() => expect(name.value).toBe(expectedName));
    });

    it('lets a parent reject a pending device', () => {
        const onReject = vi.fn();
        render(
            <IntlProvider locale="en">
                <Devices
                    devices={[{ id: 4, macAddress: 'aa:bb:cc:dd:ee:ff', name: 'Phone', status: 'pending_approval', createdAt: null }]}
                    isParent
                    busyKey=""
                    onApprove={vi.fn()}
                    onReject={onReject}
                />
            </IntlProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

        expect(onReject).toHaveBeenCalledWith(4);
    });

    it('unregisters a teen device only once confirmed', () => {
        const onUnregister = vi.fn();
        const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
        render(
            <IntlProvider locale="en">
                <Devices
                    devices={[{ id: 7, macAddress: 'aa:bb:cc:dd:ee:ff', name: 'Phone', status: 'active', createdAt: null }]}
                    isParent={false}
                    busyKey=""
                    onRegister={vi.fn()}
                    onUnregister={onUnregister}
                />
            </IntlProvider>,
        );
        const button = screen.getByRole('button', { name: 'Unregister' });

        fireEvent.click(button);
        expect(onUnregister).not.toHaveBeenCalled();

        fireEvent.click(button);
        expect(onUnregister).toHaveBeenCalledWith(7);
        confirm.mockRestore();
    });
});
