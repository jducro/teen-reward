import { expect, it } from 'vitest';
import frMessages from '../i18n/fr.json';

it('calls the currency "jetons" everywhere in French', () => {
    const texts = Object.values(frMessages).map((text) => text.replace(/\{\w+/g, ''));

    expect(texts.filter((text) => /\b(points?|pts|chorecoins?)\b/i.test(text))).toEqual([]);
});
