// Tests 26-28 (early start, p6, 2.2.1): one activitymanager activity that opens Hearth by itself at boot, found and cancelled by name. Run on the TV from the
// Tests tab (rooted TV). Commands and parsers: probebootcmd.ts. Nothing here changes a saved setting; Undo all and test 28 cancel the activity.
// (The Native Home category, preload log, LG Home files and reboot compare tests were removed in p54.)

import {exec} from './apps';
import {classifyFailure} from './failure';
import {launchParams} from './homehook';
import {
	ARM_COMMAND, CANCEL_COMMAND, EARLY_READ_COMMAND, pageStartUptime, parseEarlyRead, parseKeyed} from './probebootcmd';
import type {ProbeResult, ProbeTest} from './probe';

const clip = (text: string, n = 900): string => (text.length > n ? text.slice(0, n - 1) + '…' : text);
const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');
const fail = (e: unknown): ProbeResult => ({ok: false, text: clip(`FAILED (${classifyFailure(e)}): ${msg(e)}`)});

function pageNow (): number {
	return typeof performance !== 'undefined' && performance.now ? performance.now() : -1;
}

export const BOOT_TESTS: ProbeTest[] = [
	{
		id: 'early-arm', manual: true, label: '26. Early start: make the boot activity',
		description: 'Makes ONE persistent webOS activity that opens Hearth by itself when the TV reports its boot as done (about 17 s). It also fires once now (nothing visible, Hearth is in front). To measure: set Settings > System > When the TV starts to LG\'s choice, restart the TV, wait until Hearth shows, run test 27. Cancel with test 28. Needs a rooted TV.',
		run: () => exec(ARM_COMMAND, 20000).then((out): ProbeResult => {
			const armed = parseKeyed(out, 'armed');
			const already = parseKeyed(out, 'already');
			if (armed) return {ok: true, text: `Armed (activity ${armed}). Restart the TV with the power-on app set to LG's choice, then run test 27 once Hearth shows.`};
			if (already) return {ok: true, text: `Already armed (activity ${already}). Test 27 reads it, test 28 cancels it.`};
			return {ok: false, text: clip('FAILED: ' + (parseKeyed(out, 'failed') || out.trim() || 'no answer'), 300)};
		}, fail)
	},
	{
		id: 'early-read', label: '27. Early start: when did this page start?',
		description: 'Says when this Hearth page started (seconds after the TV switched on), how it was opened (the activity adds earlyProbe), whether the activity is armed, and the first line of the helper logs (when root commands first worked). Reads only. Needs a rooted TV.',
		run: () => exec(EARLY_READ_COMMAND, 15000).then((out): ProbeResult => {
			const r = parseEarlyRead(out);
			const start = pageStartUptime(r.uptime, pageNow());
			const lp = launchParams();
			const text = `This page started at about ${start < 0 ? 'an unknown time' : 'up=' + start + 's'} (TV up ${r.uptime < 0 ? '?' : Math.round(r.uptime) + 's'} now). Opened with: ${lp}${/earlyProbe/.test(lp) ? ' = the activity opened it' : ''}. `
				+ `Activity: ${r.ids.length ? 'armed (' + r.ids.join(', ') + ')' : 'not armed'}. First helper log line: ${r.helper || 'none'}. First keep-ready line: ${r.keep || 'none'}.`;
			return {ok: start >= 0, text: clip(text)};
		}, fail)
	},
	{
		id: 'early-cancel', label: '28. Early start: cancel the boot activity',
		description: 'Cancels every copy of the activity from test 26 (by id, from the list). Safe to run at any time. Undo all does the same. Needs a rooted TV.',
		run: () => exec(CANCEL_COMMAND, 20000).then((out): ProbeResult => ({ok: true, text: `Cancelled ${parseKeyed(out, 'cancelled') || '0'} activity.`}), fail)
	},
];
