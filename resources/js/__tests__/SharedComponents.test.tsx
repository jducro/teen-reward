import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CelebrationModal from '../components/CelebrationModal';
import AppIcon from '../components/AppIcon';
import Button from '../components/Button';
import { SelectField, TextField } from '../components/Field';
import StatusBadge from '../components/StatusBadge';

afterEach(cleanup);

describe('shared components', () => {
  it('does not submit the surrounding form unless asked to', () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
        <Button type="submit">Save</Button>
      </form>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('ignores clicks while disabled', () => {
    const onClick = vi.fn();
    render(<Button variant="danger" disabled onClick={onClick}>Delete</Button>);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('links each label to its control', () => {
    render(
      <>
        <TextField id="name" label="Name" defaultValue="Phone" />
        <SelectField id="teen" label="Teen" defaultValue="2">
          <option value="1">Alice</option>
          <option value="2">Bob</option>
        </SelectField>
      </>,
    );

    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Phone');
    expect(screen.getByLabelText<HTMLSelectElement>('Teen').value).toBe('2');
  });

  it.each([
    ['approved', 'text-success'],
    ['pending_approval', 'text-warning'],
    ['rejected', 'text-danger'],
    ['inactive', 'text-neutral'],
    ['unknown', 'text-neutral'],
  ])('colours the %s status', (status, className) => {
    render(<StatusBadge status={status}>Status</StatusBadge>);

    expect(screen.getByText('Status').classList.contains(className)).toBe(true);
  });
});

describe('CelebrationModal', () => {
    it('closes from the backdrop but not from its content', () => {
        const onDismiss = vi.fn();
        render(<CelebrationModal enterFrom={{ scale: 0 }} onDismiss={onDismiss}><p>Well done</p></CelebrationModal>);

        fireEvent.click(screen.getByText('Well done'));
        expect(onDismiss).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('celebration'));
        expect(onDismiss).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onDismiss).toHaveBeenCalledTimes(2);
    });
});

describe('AppIcon', () => {
    it('avoids the class Google styles outside any layer, so the requested size applies', () => {
        render(<AppIcon value="mi:wifi" className="text-5xl" />);

        const classes = screen.getByText('wifi').classList;
        expect(classes.contains('text-5xl')).toBe(true);
        expect(classes.contains('material-symbols-rounded')).toBe(false);
    });
});
