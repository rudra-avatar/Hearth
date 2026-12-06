// Tests 100-104 (p14, 2.2.1): cold-boot timeline and early-start run record. Pure commands and parsers (scripts/test-probetimeline.mjs);
// probetimeline.ts runs them from the Tests tab (rooted TV). No memory figures: CPU ticks and percentages only.
// The logger starts when Homebrew runs its start-up folder (about up=45 s) and reads CUMULATIVE CPU ticks per process, so the first
// sample already shows what each process used since the TV switched on. Samples come every 20 s until up=300 s.

import {detached} from './fdclean';

export const TL_DIR = '/media/developer/launcher-probe';
export const TL_SCRIPT = `${TL_DIR}/boottimeline.sh`;
export const TL_LOG = `${TL_DIR}/timeline.log`;
export const TL_PREV = `${TL_DIR}/timeline-prev.log`;
export const TL_PID = `${TL_DIR}/timeline.pid`;
export const TL_LINK = '/var/lib/webosbrew/init.d/52-launcher-boottimeline';
export const TL_RUNS = `${TL_DIR}/early-runs.txt`;
export const TL_GAP_S = 20;
export const TL_END_UP = 300;
const SQ = String.fromCharCode(39);

/** The logger. Each line: up, CPU busy % since the last line, the 8 processes with the most CPU ticks (ticks:pid:name). */
export const TL_SCRIPT_TEXT = [
	'#!/bin/sh',
	'# Hearth probe 100: cold-boot timeline. Counts and CPU only. Ends by itself at up=' + TL_END_UP + ' s.',
	`D='${TL_DIR}'; LOG='${TL_LOG}'; PREV='${TL_PREV}'; PIDF='${TL_PID}'`,
	'mkdir -p "$D"',
	'if [ -f "$PIDF" ] && kill -0 $(cat "$PIDF") 2>/dev/null; then exit 0; fi',
	'[ -f "$LOG" ] && mv -f "$LOG" "$PREV"',
	'echo $$ > "$PIDF"',
	'echo "start up=$(cut -d. -f1 /proc/uptime) date=$(date ' + SQ + '+%F %T' + SQ + ')" > "$LOG"',
	'LAST_T=0; LAST_I=0; i=0',
	'while [ "$i" -lt 40 ]; do',
	'  up=$(cut -d. -f1 /proc/uptime)',
	'  read -r _c u n s idl w q sq _ < /proc/stat',
	'  T=$((u + n + s + idl + w + q + sq)); I=$((idl + w))',
	'  cpu=-; if [ "$LAST_T" -gt 0 ] && [ "$T" -gt "$LAST_T" ]; then cpu=$(( (100 * ((T - LAST_T) - (I - LAST_I))) / (T - LAST_T) )); fi',
	'  LAST_T=$T; LAST_I=$I',
	'  top=$(for d in /proc/[0-9]*; do { read -r st < "$d/stat"; } 2>/dev/null || continue; c=${st#*(}; c=${c%)*}; r=${st##*) }; set -- $r; shift 11; echo "$(($1 + $2)) ${d#/proc/} $c"; done | sort -rn | head -n 8 | tr ' + SQ + ' ' + SQ + ' ' + SQ + ':' + SQ + ' | tr ' + SQ + '\\n' + SQ + ' ' + SQ + ',' + SQ + ')',
	'  echo "up=$up cpu=$cpu top=$top" >> "$LOG"',
	'  if [ "$up" -ge ' + TL_END_UP + ' ]; then break; fi',
	'  i=$((i + 1)); sleep ' + TL_GAP_S,
	'done',
	'rm -f "$PIDF"',
	'echo "end up=$(cut -d. -f1 /proc/uptime)" >> "$LOG"',
	''
].join('\n');

/** The start-up file Homebrew runs at every boot until test 102 removes it (detached, low priority). */
export const TL_LINK_TEXT = ['#!/bin/sh', `nice -n 19 sh '${TL_SCRIPT}' >/dev/null 2>&1 </dev/null &`, ''].join('\n');

/** Starts one run now (same script as at boot). Prints started, already or noscript. */
export const TL_RUN_COMMAND = [
	`mkdir -p '${TL_DIR}'`,
	`if [ ! -f '${TL_SCRIPT}' ]; then echo noscript; exit 0; fi`,
	`if [ -f '${TL_PID}' ] && kill -0 $(cat '${TL_PID}') 2>/dev/null; then echo already; exit 0; fi`,
	detached(`sh '${TL_SCRIPT}'`),
	'echo started'
].join('; ');

/** Makes the start-up file executable (after the app wrote it). Prints armed. */
export const TL_ARM_COMMAND = `mkdir -p '${TL_DIR}'; chmod 755 '${TL_SCRIPT}' '${TL_LINK}' 2>/dev/null; if [ -x '${TL_LINK}' ]; then echo armed; else echo failed; fi`;
export const TL_DISARM_COMMAND = `rm -f '${TL_LINK}'; if [ -f '${TL_PID}' ]; then kill $(cat '${TL_PID}') 2>/dev/null; rm -f '${TL_PID}'; fi; echo disarmed`;

const M_ARMED = '@@armed';
const M_LOG = '@@log';
const M_PREV = '@@prev';
const M_SCRIPTS = '@@scripts';
const M_RUN = '@@running';
/** Reads: armed or not, the latest and the earlier log, the first line of each Hearth log file, whether a run is going. */
export const TL_READ_COMMAND = [
	`echo ${M_ARMED}; if [ -f '${TL_LINK}' ]; then echo yes; else echo no; fi`,
	`echo ${M_RUN}; if [ -f '${TL_PID}' ] && kill -0 $(cat '${TL_PID}') 2>/dev/null; then echo yes; else echo no; fi`,
	`echo ${M_LOG}; tail -n 24 '${TL_LOG}' 2>/dev/null`,
	`echo ${M_PREV}; tail -n 24 '${TL_PREV}' 2>/dev/null`,
	`echo ${M_SCRIPTS}; for f in /tmp/launcher-*.log /tmp/hearth-*.log; do [ -f "$f" ] && echo "$(basename "$f"): $(head -n 1 "$f" | cut -c1-90)"; done 2>/dev/null`
].join('; ');

export interface TlProc {ticks: number; pid: string; name: string}
export interface TlSample {up: number; cpu: number; top: TlProc[]}
export interface TlRead {armed: boolean; running: boolean; log: TlSample[]; prev: TlSample[]; scripts: string[]; startUp: number; prevStartUp: number}

function section (out: string, marker: string): string[] {
	const lines = out.split('\n').map((l) => l.replace(/\r$/, ''));
	const at = lines.indexOf(marker);
	if (at < 0) return [];
	const rest: string[] = [];
	for (let i = at + 1; i < lines.length; i++) { if (/^@@[a-z]+$/.test(lines[i])) break; rest.push(lines[i]); }
	return rest;
}

export function parseTlLines (lines: string[]): {samples: TlSample[]; startUp: number} {
	const samples: TlSample[] = [];
	let startUp = -1;
	lines.forEach((line) => {
		const st = /^start up=(\d+)/.exec(line);
		if (st) { startUp = parseInt(st[1], 10); return; }
		const m = /^up=(\d+) cpu=(-|\d+) top=(.*)$/.exec(line);
		if (!m) return;
		const top: TlProc[] = m[3].split(',').filter(Boolean).map((p) => {
			const f = p.split(':');
			return {ticks: parseInt(f[0], 10) || 0, pid: f[1] || '', name: f.slice(2).join(':') || '?'};
		});
		samples.push({up: parseInt(m[1], 10), cpu: m[2] === '-' ? -1 : parseInt(m[2], 10), top});
	});
	return {samples, startUp};
}

export function parseTlRead (out: string): TlRead {
	const a = parseTlLines(section(out, M_LOG));
	const b = parseTlLines(section(out, M_PREV));
	return {
		armed: section(out, M_ARMED)[0] === 'yes', running: section(out, M_RUN)[0] === 'yes',
		log: a.samples, prev: b.samples, startUp: a.startUp, prevStartUp: b.startUp,
		scripts: section(out, M_SCRIPTS).filter((l) => l.length > 0)
	};
}

/** Text for one run: CPU % per sample, the processes that used the most CPU before the first sample (since power-on) and while it ran. */
export function summarizeTimeline (samples: TlSample[], startUp: number): string {
	if (!samples.length) return 'no samples';
	const first = samples[0];
	const last = samples[samples.length - 1];
	const cpus = samples.filter((s) => s.cpu >= 0);
	const avg = cpus.length ? Math.round(cpus.reduce((t, s) => t + s.cpu, 0) / cpus.length) : -1;
	let peak = cpus[0];
	cpus.forEach((s) => { if (!peak || s.cpu > peak.cpu) peak = s; });
	const before = first.top.slice(0, 3).map((p) => `${p.name} ${p.ticks}`).join(', ');
	const gained: {name: string; d: number}[] = [];
	last.top.forEach((p) => {
		const f = first.top.filter((x) => x.pid === p.pid && x.name === p.name)[0];
		if (f && p.ticks > f.ticks) gained.push({name: p.name, d: p.ticks - f.ticks});
	});
	gained.sort((x, y) => y.d - x.d);
	const line = cpus.map((s) => `${s.up}s ${s.cpu}%`).join(', ');
	return `Started up=${startUp < 0 ? '?' : startUp}s, ${samples.length} samples up=${first.up}s to ${last.up}s. CPU busy average ${avg < 0 ? '?' : avg + '%'}${peak ? `, highest ${peak.cpu}% at up=${peak.up}s` : ''}. `
		+ `Most CPU ticks since power-on (at the first sample): ${before || 'none'}. Gained while logging: ${gained.slice(0, 3).map((g) => `${g.name} +${g.d}`).join(', ') || 'none'}. By sample: ${line}.`;
}

/** Appends one line to the early-start run record (test 103). `params` is cleaned to harmless characters. */
export function earlyRunCommand (route: string, startUp: number, params: string): string {
	const clean = (t: string, n: number): string => t.replace(/[^A-Za-z0-9:,_{}= .-]/g, '').slice(0, n);
	return `mkdir -p '${TL_DIR}'; echo "date=$(date ${SQ}+%F_%T${SQ}) route=${clean(route, 12)} start=${startUp} params=${clean(params, 80)}" >> '${TL_RUNS}'; tail -n 1 '${TL_RUNS}'`;
}
export const EARLY_RUNS_READ = `tail -n 40 '${TL_RUNS}' 2>/dev/null; true`;
export const EARLY_RUNS_CLEAR = `rm -f '${TL_RUNS}'; echo cleared`;

export interface EarlyRun {date: string; route: string; start: number}
export function parseEarlyRuns (out: string): EarlyRun[] {
	const runs: EarlyRun[] = [];
	out.split('\n').forEach((line) => {
		const m = /^date=(\S+) route=(\S+) start=(-?\d+)/.exec(line.trim());
		if (m) runs.push({date: m[1], route: m[2], start: parseInt(m[3], 10)});
	});
	return runs;
}
/** Per route: how many boots were noted and the page start times. */
export function summarizeEarlyRuns (runs: EarlyRun[]): string {
	if (!runs.length) return 'No boot noted yet.';
	const routes: string[] = [];
	runs.forEach((r) => { if (routes.indexOf(r.route) < 0) routes.push(r.route); });
	return routes.map((rt) => {
		const mine = runs.filter((r) => r.route === rt);
		const ups = mine.map((r) => (r.start < 0 ? '?' : r.start + 's'));
		return `${rt}: ${mine.length} boot(s), page start up=${ups.join(', ')}`;
	}).join('. ') + '.';
}
