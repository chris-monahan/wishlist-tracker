// How large a list's words are set, which each reader chooses for themself.

export const TEXT_SIZES = ["small", "regular", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/**
 * Where the choice is kept. A cookie, not the browser's own storage, so that
 * the server can send the page at the size asked for and the words don't jump
 * a moment after they appear.
 */
export const TEXT_SIZE_COOKIE = "wishlist.text";

export const asTextSize = (value: unknown): TextSize => (TEXT_SIZES.includes(value as TextSize) ? (value as TextSize) : "regular");
