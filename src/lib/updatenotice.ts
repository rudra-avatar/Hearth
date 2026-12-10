// p4 (user 2026-11-13): the daily update notice. Pure helpers (no TV calls); the check itself is `checkUpdates` (lib/updates.ts) and runs
// from app.tsx only with the switch On, with Hearth in front on the home screen, never at start-up. State lives in its own key, not in the settings.

import {compareVersions, newerThan, type UpdateEntry} from './updatecore';

export const NOTICE_KEY = 'launcher-update-notice-v1';
// p56b (user 2026-12-07): aggressive. One successful read per calendar DATE (TV clock, local time); the first try comes about 30 s after the
// page started (5 s at the earliest, also when the switch was just turned on), a failed read is retried after 2, 10 and 30 minutes.
// Nothing about the screen, a menu or sleep stops the check; only the pop-up waits for the home screen (app.tsx).
export const NOTICE_DELAY_MS = 30000;
export const NOTICE_NOW_MS = 5000;
export const NOTICE_RETRY_MS: readonly number[] = [120000, 600000, 1800000];

export interface NoticeState {
	/** when the update list was last read successfully (ms) */
	checkedAt: number;
	/** the newest version a pop-up was shown for ('' = none yet) */
	notified: string;
}

export function parseNoticeState (text: string | null): NoticeState {
	try {
		const v = JSON.parse(text || '{}');
		return {
			checkedAt: typeof v.checkedAt === 'number' && isFinite(v.checkedAt) ? v.checkedAt : 0,
			notified: typeof v.notified === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v.notified) ? v.notified : ''
		};
	} catch (e) { return {checkedAt: 0, notified: ''}; }
}

function two (n: number): string { return n < 10 ? '0' + n : String(n); }

/** The local calendar date of a time, \"2026-12-07\". */
export function dayKey (ms: number): string {
	const d = new Date(ms);
	return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** A check is due when none was made yet, the last successful one was on another calendar date, or the clock went backwards. */
export function noticeDue (state: NoticeState, now: number): boolean {
	return state.checkedAt <= 0 || now < state.checkedAt || dayKey(now) !== dayKey(state.checkedAt);
}

/** Wait before try number `attempt` (0 = first of the day): first try 30 s after the page started (at least 5 s from now), then 2, 10, 30 minutes; -1 = no more tries today. */
export function noticeDelay (attempt: number, pageAgeMs: number): number {
	if (attempt <= 0) return Math.max(NOTICE_NOW_MS, NOTICE_DELAY_MS - Math.max(0, pageAgeMs));
	return attempt <= NOTICE_RETRY_MS.length ? NOTICE_RETRY_MS[attempt - 1] : -1;
}

/** What a read list means: the newest version above `current`, and whether a pop-up is due (a version not announced before). */
export function noticeVerdict (current: string, entries: UpdateEntry[], notified: string): {newest: string; announce: boolean} {
	const top = newerThan(current, entries)[0];
	if (!top) return {newest: '', announce: false};
	return {newest: top.version, announce: !notified || compareVersions(top.version, notified) > 0};
}

export function readNoticeState (): NoticeState {
	try { return parseNoticeState(localStorage.getItem(NOTICE_KEY)); } catch (e) { return {checkedAt: 0, notified: ''}; }
}

export function saveNoticeState (state: NoticeState): void {
	try { localStorage.setItem(NOTICE_KEY, JSON.stringify(state)); } catch (e) { /* no room: the next day's check just asks again */ }
}
