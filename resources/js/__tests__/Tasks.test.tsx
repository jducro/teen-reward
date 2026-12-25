import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntlProvider } from 'react-intl';
import Tasks from '../pages/Tasks';
import type { Chore } from '../type';
import frenchMessages from '../i18n/fr.json';

afterEach(cleanup);

const chores: Chore[] = [
    { id: 1, title: 'Quick mission', description: null, pointsValue: 50, category: 'quick', emoji: '🧹' },
    { id: 2, title: 'Big mission', description: null, pointsValue: 5, category: 'big', emoji: '🧹' },
];

function renderTasks(canManage = false, locale = 'en', messages: Record<string, string> = {}, tasks: Chore[] = chores) {
    const onCreate = vi.fn().mockResolvedValue(true);
    const onDelete = vi.fn().mockResolvedValue(true);
    render(
        <IntlProvider locale={locale} messages={messages}>
            <Tasks
                chores={tasks}
                coins={0}
                busyKey=""
                canClaim={!canManage}
                canManage={canManage}
                onClaim={vi.fn().mockResolvedValue(true)}
                onCreate={onCreate}
                onUpdate={vi.fn().mockResolvedValue(true)}
                onDelete={onDelete}
            />
        </IntlProvider>,
    );

    return { onCreate, onDelete };
}

describe('Tasks categories', () => {
    it('filters missions by their configured category instead of point value', async () => {
        renderTasks();

        fireEvent.click(screen.getByRole('button', { name: /Quick/ }));

        expect(screen.getByText('Quick mission')).toBeTruthy();
        await waitFor(() => expect(screen.queryByText('Big mission')).toBeNull());
    });

    it('lets a parent choose a category when creating a mission', () => {
        const { onCreate } = renderTasks(true);
        fireEvent.change(screen.getByLabelText('Mission title'), { target: { value: 'Vacuum room' } });
        fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'big' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add mission' }));

        expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: 'Vacuum room', category: 'big' }));
    });

    it('lets a parent set a custom recurrence interval', () => {
        const { onCreate } = renderTasks(true);
        fireEvent.change(screen.getByLabelText('Mission title'), { target: { value: 'Water plants' } });
        fireEvent.change(screen.getByLabelText('Frequency'), { target: { value: 'custom' } });
        fireEvent.change(screen.getByLabelText('Repeat every'), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'weeks' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add mission' }));

        expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
            title: 'Water plants',
            recurrenceType: 'custom',
            recurrenceInterval: 2,
            recurrenceUnit: 'weeks',
        }));
    });

    it('shows the no-limit recurrence choice in French', () => {
        renderTasks(true, 'fr', frenchMessages);

        expect(screen.getByRole('option', { name: 'Sans limite' })).toBeTruthy();
        expect(screen.getByText(frenchMessages['tasks.form.recurrenceHelp'])).toBeTruthy();
    });
});

describe('Tasks availability', () => {
    it.each([
        ['pending', true],
        ['approved', true],
        ['rejected', true],
        [null, false],
    ] as const)('uses the current period status %s to disable the claim button', (currentClaimStatus, disabled) => {
        renderTasks(false, 'en', {}, [{ ...chores[0], recurrenceType: 'daily', currentClaimStatus }]);

        const button = screen.getByRole('button', { name: /^[✓⏳]$/ }) as HTMLButtonElement;
        expect(button.disabled).toBe(disabled);
    });

    it('asks for confirmation before deleting a mission', () => {
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const { onDelete } = renderTasks(true, 'en', {}, [chores[0]]);

        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(onDelete).not.toHaveBeenCalled();

        confirm.mockReturnValue(true);
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(onDelete).toHaveBeenCalledWith(1);
        confirm.mockRestore();
    });
});

it('shows parents how often each mission comes back', () => {
    renderTasks(true, 'fr', frenchMessages, [
        { ...chores[0], id: 1, recurrenceType: 'daily' },
        { ...chores[0], id: 2, recurrenceType: 'custom', recurrenceInterval: 2, recurrenceUnit: 'weeks' },
        { ...chores[0], id: 3, recurrenceType: 'custom', recurrenceInterval: 1, recurrenceUnit: 'months' },
    ]);

    expect(screen.getAllByText(/^(Quotidienne|Toutes les 2 semaines|Chaque mois)$/, { selector: 'article span' }).map((label) => label.textContent))
        .toEqual(['Quotidienne', 'Toutes les 2 semaines', 'Chaque mois']);
});

it('pops the confirmation over the screen and closes it on a click', async () => {
    renderTasks(false, 'en', {}, [chores[0]]);

    fireEvent.click(screen.getByRole('button', { name: '✓' }));

    const celebration = await screen.findByTestId('celebration');
    expect(celebration.textContent).toContain('Request sent!');
    expect(celebration.textContent).toContain('Quick mission');

    fireEvent.click(celebration);
    await waitFor(() => expect(screen.queryByText('Request sent!')).toBeNull());
});
