// p56a (user 2026-12-07): highlight diagnostics, log only. Nothing here changes what a key or a relaunch does.
// It answers: how many Left/Right presses were dropped by the speed thinning, how late the page got each key (a stalled page
// shows up as input delay), how many relaunches came in the last 10 minutes, and how often the highlight was reset and why.
// No timers: a key run is summed up when the next run starts (or when Hearth goes to the background).

import {RUN_END_MS} from './scrollspeed';

interface Run {n: number; moved: number; dropped: number; repeats: number; first: number; last: number; minGap: number; lagMax: number}

const LAG_NOTE_MS = 150;          // a run is logged when it dropped a press or the page was this late with a key
const RELAUNCH_WINDOW_MS = 600000;
let run: Run | null = null;
const relaunches: number[] = [];
const resets = {start: 0, back: 0, homekey: 0};

/** How long a key event waited before the page handled it (ms; 0 when the stamp cannot be read). Chrome 87 stamps in performance time, old web views in epoch time. */
export function inputDelay (stamp: number, perfNow: number, dateNow: number): number {
	if (typeof stamp !== 'number' || !isFinite(stamp) || stamp <= 0) return 0;
	const d = stamp > 1e11 ? dateNow - stamp : perfNow - stamp;
	return d >= 0 && d < 60000 ? Math.round(d) : 0;
}

function sum (r: Run, always: boolean = false): string | null {
	if (!always && r.dropped === 0 && r.lagMax < LAG_NOTE_MS) return null;
	return `keys: ${r.n} Left/Right presses in ${r.last - r.first} ms, ${r.moved} moved, ${r.dropped} dropped, ${r.repeats} auto-repeat, shortest gap ${r.minGap < 99999 ? r.minGap : '-'} ms, worst input delay ${r.lagMax} ms`;
}

/** One Left/Right press and what the thinning decided. Returns the line for the run that has just ended (or null). */
export function noteKey (now: number, repeat: boolean, moved: boolean, lag: number, always: boolean = false): string | null {
	let out: string | null = null;
	if (run && now - run.last > RUN_END_MS) { out = sum(run, always); run = null; }
	if (!run) run = {n: 0, moved: 0, dropped: 0, repeats: 0, first: now, last: now, minGap: 99999, lagMax: 0};
	else run.minGap = Math.min(run.minGap, now - run.last);
	run.n++;
	if (moved) run.moved++; else run.dropped++;
	if (repeat) run.repeats++;
	run.last = now;
	if (lag > run.lagMax) run.lagMax = lag;
	return out;
}

/** The open run summed up now (Hearth goes to the background); the run is closed. */
export function flushKeys (always: boolean = false): string | null {
	const out = run ? sum(run, always) : null;
	run = null;
	return out;
}

/** Milliseconds since the last Left/Right press, or -1 when none was seen. */
export function sinceKey (now: number): number {
	return run ? now - run.last : -1;
}

/** A relaunch event; returns how many came in the last 10 minutes (this one included). */
export function noteRelaunch (now: number): number {
	relaunches.push(now);
	while (relaunches.length && now - relaunches[0] > RELAUNCH_WINDOW_MS) relaunches.shift();
	return relaunches.length;
}

/** A highlight reset and its cause; returns the totals of this page life for the log line. */
export function noteReset (cause: 'start' | 'back' | 'homekey'): string {
	resets[cause]++;
	return `resets this page life: TV start ${resets.start}, back from another app ${resets.back}, Home key ${resets.homekey}`;
}

export function resetHlStats (): void {
	run = null; relaunches.length = 0; resets.start = 0; resets.back = 0; resets.homekey = 0;
}
