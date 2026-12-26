import { expect, it } from 'vitest';

const sources = Object.entries(import.meta.glob<string>(['../**/*.tsx', '!./**'], { query: '?raw', import: 'default', eager: true }));

it('keeps the text of every field at 16px, so that iOS does not zoom in on it', () => {
    const fields = sources.flatMap(([path, source]) => [
        ...source.matchAll(/const controlClassName = '([^']*)'/g),
        ...source.matchAll(/<(?:input|select|textarea)\b[^]*?className="([^"]*)"/g),
    ].map((match) => ({ path, className: match[1] })))
        // Checkboxes and radios hold no text to type.
        .filter(({ className }) => !className.includes('accent-'));

    expect(fields.length).toBeGreaterThanOrEqual(3);
    expect(fields.filter(({ className }) => !/(^|\s)text-base(\s|$)/.test(className))).toEqual([]);
});
