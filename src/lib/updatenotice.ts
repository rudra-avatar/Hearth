// p4 (user 2026-11-13): the daily update notice. Pure helpers (no TV calls); the check itself is `checkUpdates` (lib/updates.ts) and runs
// from app.tsx only with the switch On, with Hearth in front on the home screen, never at start-up. State lives in its own key, not in the settings.

export const NOTICE_KEY = 'launcher-update-notice-v1';
export const NOTICE_EVERY_MS = 24 * 3600 * 1000;
export const NOTICE_DELAY_MS = 30000;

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

/** A check is due when none was made yet, the last one is a day old, or the clock went backwards. */
export function noticeDue (state: NoticeState, now: number): boolean {
	return state.checkedAt <= 0 || now - state.checkedAt >= NOTICE_EVERY_MS || now < state.checkedAt;
}

export function readNoticeState (): NoticeState {
	try { return parseNoticeState(localStorage.getItem(NOTICE_KEY)); } catch (e) { return {checkedAt: 0, notified: ''}; }
}

export function saveNoticeState (state: NoticeState): void {
	try { localStorage.setItem(NOTICE_KEY, JSON.stringify(state)); } catch (e) { /* no room: the next day's check just asks again */ }
}
