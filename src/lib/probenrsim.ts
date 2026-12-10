// Test 51: "Non-root simulation: switch on / off". Flips the flag of nrsim.ts and reloads the page so every start-up path runs as on a TV without root.
// Nothing on the TV is changed; the flag is the only thing saved. Run it again to switch back (while it is on, the Tests tab itself still works).

import {log} from './log';
import {nrSimOn, setNrSim} from './nrsim';
import type {ProbeResult, ProbeTest} from './probe';

function run (): Promise<ProbeResult> {
	const next = !nrSimOn();
	setNrSim(next);
	log(`nrsim: simulation ${next ? 'ON (root calls fail)' : 'OFF'}, page reloads`);
	window.setTimeout(() => { try { window.location.reload(); } catch { /* ignore */ } }, 1200);
	return Promise.resolve({ok: true, text: next
		? 'Simulation is now ON: the page reloads, root calls fail as on a TV without root. Run this test again to switch it off.'
		: 'Simulation is now OFF: the page reloads, root calls work again.'});
}

export const NRSIM_TESTS: ProbeTest[] = [
	{
		id: 'nrsim', manual: true, label: '51. Non-root simulation: switch on or off (about 2 s)',
		description: 'Makes this rooted TV behave as a TV without root: every root command fails, root rows turn grey, downloads use the web view only. Use it to try the online wallpaper slideshow, weather and Settings as a non-rooted user sees them. The page reloads; run the test again to switch it off. Changes only this flag.',
		run
	}
];
