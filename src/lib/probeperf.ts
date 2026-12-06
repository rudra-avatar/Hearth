// Test 14 (Tests tab): start-up marks of this TV. Nothing is changed; it only reads the marks. (The frame-timer and 60 FPS tests were removed in p54.)

import {markList} from './perfmarks';
import type {ProbeResult, ProbeTest} from './probe';

const clip = (text: string, n = 230): string => (text.length > n ? text.slice(0, n - 1) + '…' : text);
function startup (): Promise<ProbeResult> {
	const marks = markList().map((m) => `${m[0]} ${m[1]} ms`).join(', ');
	const mem = performance as unknown as {memory?: {usedJSHeapSize?: number}};
	const heap = mem.memory && mem.memory.usedJSHeapSize ? `, JS memory ${Math.round(mem.memory.usedJSHeapSize / 1048576)} MB` : '';
	return Promise.resolve({
		ok: marks.length > 0,
		text: clip(`Since the page began loading: ${marks || 'no marks'}${heap}`)
	});
}

export const PERF_TESTS: ProbeTest[] = [
	{
		id: 'startup', label: '14. Start-up times and memory',
		description: 'Shows when the script started, the first picture was drawn and the app list arrived (ms since the page began loading), plus memory. Best read right after Hearth was started.',
		run: startup
	},
];
