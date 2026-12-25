const emojiPattern = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/u;

/** The first whole emoji of a text (skin tones, flags and families included), or null when there is none. */
export function firstEmoji(text: string): string | null {
    const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text);

    for (const { segment } of characters) {
        if (emojiPattern.test(segment)) {
            return segment;
        }
    }

    return null;
}
