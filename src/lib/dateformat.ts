// p3 (user 2026-11-13): the ids of the date formats (no imports, so storage.ts can use them). The text for each id: lib/clock.ts `formatDate`.
// `full` ("Friday, 13 November 2026") is the earlier look and the default; a saved setting without the key reads `full`.
export type DateFormat = 'full' | 'dayMonth' | 'dots' | 'dmy' | 'mdy' | 'iso' | 'short';
export const DATE_FORMATS: readonly DateFormat[] = ['full', 'dayMonth', 'dots', 'dmy', 'mdy', 'iso', 'short'];
