// F5: Recent apps lists no app from before a reboot. The TV's list survives a restart and carries no time, so Hearth keeps
// its own set of app ids seen since this boot: opened through Hearth, or seen running (read when Hearth comes back to the
// front and when the panel opens). The set is saved with the kernel's boot id, so a new boot starts it empty. Pure functions
// plus one small storage key; the TV calls are in recents.ts.

export const BOOT_KEY = 'hearth-recents-boot-v1';
export const BOOT_MAX = 80;

export interface BootSeen {
	boot: string;
	ids: string[];
}

/** The set for `boot`: the saved ids of the same boot, plus `more` (no doubles, the oldest dropped past BOOT_MAX). */
export function mergeSeen (saved: BootSeen | null, boot: string, more: string[]): BootSeen {
	const ids = saved && saved.boot === boot ? saved.ids.slice() : [];
	more.forEach((id) => { if (ids.indexOf(id) === -1) ids.push(id); });
	return {boot, ids: ids.slice(-BOOT_MAX)};
}

export function readSeen (): BootSeen | null {
	try {
		const v = JSON.parse(localStorage.getItem(BOOT_KEY) || 'null');
		return v && typeof v.boot === 'string' && Array.isArray(v.ids) ? {boot: v.boot, ids: v.ids.filter((k: unknown) => typeof k === 'string')} : null;
	} catch { return null; }
}

export function writeSeen (seen: BootSeen): void {
	try { localStorage.setItem(BOOT_KEY, JSON.stringify(seen)); }
	catch { /* no storage: the set then lasts as long as the page */ }
}
