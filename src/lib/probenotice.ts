// Test 48 (p56b, 2.3.1): "Update notice: pretend an older version". Reads the real update list, pretends Hearth is version 2.2.1, and asks for the
// real pop-up (it shows on the home screen: press Back until Home). Changes no saved notice state and no setting.

import {classifyFailure} from './failure';
import {log} from './log';
import {checkUpdates} from './updates';
import {dayKey, noticeVerdict, readNoticeState} from './updatenotice';
import {loadConfig} from './storage';
import type {ProbeResult, ProbeTest} from './probe';

export const NOTICE_TEST_VERSION = '2.2.1';

function run (): Promise<ProbeResult> {
	const state = readNoticeState();
	const head = `Switch ${loadConfig().updateNotify ? 'On' : 'Off (the real check does not run; this test does)'}. Last real read: ${state.checkedAt > 0 ? dayKey(state.checkedAt) : 'never'}. Last pop-up for: ${state.notified || 'none'}.`;
	return checkUpdates().then((result): ProbeResult => {
		if (!result.ok) return {ok: false, text: head + '\nNo readable answer from the update list (Debug lines "updates:").'};
		const v = noticeVerdict(NOTICE_TEST_VERSION, result.entries, '');
		log(`updates: test, pretending ${NOTICE_TEST_VERSION}: ${result.entries.length} versions, newest above it ${v.newest || 'none'}`);
		if (!v.announce) return {ok: true, text: head + `\nList read (${result.entries.length} versions), nothing newer than ${NOTICE_TEST_VERSION}: no pop-up.`};
		document.dispatchEvent(new CustomEvent('hearth-notice-test', {detail: v.newest}));
		return {ok: true, text: head + `\nList read (${result.entries.length} versions). Pretending ${NOTICE_TEST_VERSION}: version ${v.newest} is newer. The pop-up shows on the home screen: press Back until Home.`};
	});
}

export const NOTICE_TESTS: ProbeTest[] = [
	{
		id: 'updnotice', manual: true, label: '48. Update notice: pretend an older version (about 5 s)',
		description: 'Reads the real update list as if Hearth were version 2.2.1 and shows the real update pop-up on the home screen when something newer exists. Saves nothing.',
		run: () => run().catch((e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${String(e && (e as Error).message ? (e as Error).message : e)}`}))
	}
];
