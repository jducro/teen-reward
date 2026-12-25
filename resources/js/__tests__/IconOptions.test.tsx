import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import IconPicker from '../components/IconPicker';
import { choreIconOptions, rewardIconOptions } from '../spa/iconOptions';

describe('Material Symbols catalog', () => {
  afterEach(cleanup);

  it('makes the complete catalog available for chores and rewards', () => {
    expect(choreIconOptions.length).toBeGreaterThan(4000);
    expect(rewardIconOptions.length).toBe(choreIconOptions.length);
    expect(choreIconOptions).toContainEqual(expect.objectContaining({ value: 'mi:cleaning_services' }));
    expect(choreIconOptions).toContainEqual(expect.objectContaining({ value: 'mi:10k' }));
    expect(rewardIconOptions).toContainEqual(expect.objectContaining({ value: 'mi:card_giftcard' }));
  });

  it('finds icons through aliases and ignores accents in the search', () => {
    render(
      <IntlProvider locale="fr" messages={{}}>
        <IconPicker
          value="mi:cleaning_services"
          options={choreIconOptions}
          onChange={() => undefined}
        />
      </IntlProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /open gallery/i }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'menage' } });

    expect(screen.getByRole('radio', { name: 'Nettoyage' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Lessive' })).toBeNull();
  });

  it('picks an icon without submitting the surrounding form, then closes', () => {
    const onChange = vi.fn();
    render(
      <IntlProvider locale="en">
        <IconPicker value="mi:cleaning_services" options={choreIconOptions.slice(0, 3)} onChange={onChange} />
      </IntlProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /open gallery/i }));

    // fireEvent returns false when the default action, here submitting, was prevented.
    expect(fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' })).toBe(false);
    fireEvent.click(screen.getAllByRole('radio')[1]);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
