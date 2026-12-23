/** Pod lifecycle rules (SCOPE 3.3). The lifecycle job and the endpoints share them. */

/** A pod with fewer than MIN_INTROS intros this long after it formed dissolves. */
export const INTRO_WINDOW_MS = 48 * 60 * 60 * 1000;
export const MIN_INTROS = 2;
/** A pod with fewer members than this (after leaves) dissolves. */
export const MIN_MEMBERS = 3;

export const introDeadlineFor = (formedAt: Date) => new Date(formedAt.getTime() + INTRO_WINDOW_MS);
