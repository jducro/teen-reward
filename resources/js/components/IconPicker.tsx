import { useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { firstEmoji } from '../utils/emoji';
import AppIcon, { isMaterialIcon } from './AppIcon';
import Button from './Button';
import Dialog from './Dialog';
import { TextField } from './Field';

export type IconOption = {
  value: string;
  label: string;
  aliases?: string[];
};

type IconPickerProps = {
  value: string;
  options: IconOption[];
  onChange: (value: string) => void;
};

export default function IconPicker({ value, options, onChange }: IconPickerProps) {
  const intl = useIntl();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [emojiText, setEmojiText] = useState('');
  const typedEmoji = firstEmoji(emojiText);

  const localizedOptions = useMemo(
    () => options.map((option) => {
      const messageId = `icon.${option.value.replace('mi:', '').replaceAll('_', '.')}`;

      return {
        ...option,
        label: intl.messages[messageId]
          ? intl.formatMessage({ id: messageId, defaultMessage: option.label })
          : option.label,
      };
    }),
    [intl, options],
  );

  const displayedOptions = useMemo(() => {
    if (!value || localizedOptions.some((option) => option.value === value)) {
      return localizedOptions;
    }

    return [{
      value,
      label: isMaterialIcon(value)
        ? intl.formatMessage({ id: 'iconPicker.currentIcon', defaultMessage: 'Current icon' })
        : intl.formatMessage({ id: 'iconPicker.emoji', defaultMessage: 'Emoji' }),
    }, ...localizedOptions];
  }, [intl, localizedOptions, value]);

  const selectedOption = useMemo(
    () => displayedOptions.find((option) => option.value === value) ?? null,
    [displayedOptions, value],
  );

  const normalizeSearchText = (text: string) => text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const queryTerms = normalizeSearchText(query.trim()).split(/\s+/).filter(Boolean);

  const filteredOptions = useMemo(() => {
    if (queryTerms.length === 0) {
      return displayedOptions;
    }

    return displayedOptions.filter((option) => {
      const searchableText = normalizeSearchText([
        option.label,
        option.value.replace('mi:', '').replaceAll('_', ' '),
        ...(option.aliases ?? []),
      ].join(' '));

      return queryTerms.every((term) => searchableText.includes(term));
    });
  }, [displayedOptions, queryTerms.join(' ')]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  function closeModal() {
    setIsOpen(false);
  }

  function openModal() {
    setQuery('');
    setEmojiText('');
    setIsOpen(true);
  }

  function selectIcon(iconValue: string) {
    onChange(iconValue);
    closeModal();
  }

  return (
    <>
      <button
        type="button"
        className="grid w-full cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-2.5 rounded-xl border-2 border-solid border-cream-dark bg-white p-3 text-left font-sans text-ink hover:border-sun"
        onClick={openModal}
      >
        <span className="inline-flex size-10.5 items-center justify-center rounded-xl bg-cream">
          <AppIcon value={value} className="text-2xl" />
        </span>
        <span className="text-sm font-bold">
          {selectedOption?.label ?? intl.formatMessage({ id: 'iconPicker.selectIcon', defaultMessage: 'Choose an icon' })}
        </span>
        <span className="text-xs font-bold whitespace-nowrap text-muted">
          {intl.formatMessage({ id: 'iconPicker.openGallery', defaultMessage: 'Open gallery' })}
        </span>
      </button>

      {isOpen ? (
        <Dialog wide title={intl.formatMessage({ id: 'iconPicker.title', defaultMessage: 'Icon gallery' })} onClose={closeModal}>
          <div className="grid grid-cols-1 gap-3">
            <TextField
              id="icon-picker-search"
              type="search"
              label={intl.formatMessage({ id: 'iconPicker.search', defaultMessage: 'Search' })}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // The picker sits inside a form, which Enter would otherwise submit.
              onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
              placeholder={intl.formatMessage({
                id: 'iconPicker.searchPlaceholder',
                defaultMessage: 'E.g. sport, gift, cooking...',
              })}
              autoFocus
            />
            <p className="text-xs font-bold text-muted">
              {intl.formatMessage(
                { id: 'iconPicker.resultCount', defaultMessage: '{count} icon(s)' },
                { count: filteredOptions.length },
              )}
            </p>

            <div
              className="grid max-h-[50dvh] grid-cols-[repeat(auto-fill,minmax(56px,1fr))] content-start gap-2 overflow-auto p-1"
              role="radiogroup"
              aria-label={intl.formatMessage({ id: 'iconPicker.choice', defaultMessage: 'Icon choice' })}
            >
              {filteredOptions.map((option) => {
                const active = option.value === value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`flex h-13 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-solid text-ink hover:border-sun ${active ? 'border-brand-warm bg-cream' : 'border-cream-dark bg-white'}`}
                    title={option.label}
                    aria-label={option.label}
                    aria-checked={active}
                    role="radio"
                    onClick={() => selectIcon(option.value)}
                  >
                    <AppIcon value={option.value} className="text-[28px]" />
                  </button>
                );
              })}
            </div>

            {filteredOptions.length === 0 ? (
              <p className="text-center text-[13px] font-bold text-muted">
                {intl.formatMessage({
                  id: 'iconPicker.noResults',
                  defaultMessage: 'No icons match this search.',
                })}
              </p>
            ) : null}

            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <TextField
                id="icon-picker-emoji"
                label={intl.formatMessage({ id: 'iconPicker.ownEmoji', defaultMessage: 'Or an emoji from your keyboard' })}
                value={emojiText}
                onChange={(event) => setEmojiText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (typedEmoji) selectIcon(typedEmoji);
                }}
                placeholder="🍕"
                autoComplete="off"
              />
              <Button disabled={!typedEmoji} onClick={() => { if (typedEmoji) selectIcon(typedEmoji); }}>
                {intl.formatMessage({ id: 'iconPicker.useEmoji', defaultMessage: 'Use {emoji}' }, { emoji: typedEmoji ?? '' })}
              </Button>
            </div>

            <Button variant="secondary" onClick={closeModal}>
              {intl.formatMessage({ id: 'common.action.close', defaultMessage: 'Close' })}
            </Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
