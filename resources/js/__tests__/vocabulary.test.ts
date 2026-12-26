import { createIntl } from 'react-intl';
import { expect, it } from 'vitest';
import frMessages from '../i18n/fr.json';

const sources = Object.entries(import.meta.glob<string>(['../**/*.{ts,tsx}', '!./**'], { query: '?raw', import: 'default', eager: true }));

it('calls the currency "jetons" everywhere in French', () => {
    const texts = Object.values(frMessages).map((text) => text.replace(/\{\w+/g, ''));

    expect(texts.filter((text) => /\b(points?|pts|chorecoins?)\b/i.test(text))).toEqual([]);
});

it('translates every text of the components, so that no English fallback shows in French', () => {
    const ids = sources.flatMap(([, source]) => [...source.matchAll(/\b(?:id|labelId): '([^']+)',\s*default(?:Message|Label)/g)].map((match) => match[1]));

    expect(ids.length).toBeGreaterThan(200);
    expect(ids.filter((id) => !(id in frMessages))).toEqual([]);
});

it('never writes the former currency names in a component', () => {
    expect(sources.filter(([, source]) => /ChoreCoin|\bpts\b/i.test(source)).map(([path]) => path)).toEqual([]);
});

it.each([
    [1, 'Donner 1 jeton'],
    [10, 'Donner 10 jetons'],
])('agrees the button with the number of jetons (%i)', (points, label) => {
    const intl = createIntl({ locale: 'fr', messages: frMessages });

    expect(intl.formatMessage({ id: 'claims.action.givePoints' }, { points })).toBe(label);
});
