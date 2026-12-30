// Tests for src/lib/hlstats.ts (p56a highlight diagnostics: key runs, input delay, relaunch count, reset totals).   Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const out = fileURLToPath(new URL('../node_modules/.cache-hlstats-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/hlstats.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const h = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

eq(h.inputDelay(1000, 1040, 9e12), 40, 'performance-time stamp: delay 40 ms');
eq(h.inputDelay(1.7e12, 5, 1.7e12 + 90), 90, 'epoch stamp (old web view): delay 90 ms');
eq(h.inputDelay(0, 10, 10), 0, 'no stamp: 0');
eq(h.inputDelay(2000, 1000, 1), 0, 'stamp in the future: 0');
eq(h.inputDelay(1, 99999, 1), 0, 'absurd delay: 0');

h.resetHlStats();
eq(h.noteKey(1000, false, true, 5), null, 'first press: nothing to report');
eq(h.noteKey(1060, false, true, 5), null, 'second press, same run');
eq(h.noteKey(1100, true, false, 8), null, 'a dropped repeat, same run');
eq(h.sinceKey(1200), 100, 'time since the last press');
const line = h.noteKey(2000, false, true, 5);
eq(line, 'keys: 3 Left/Right presses in 100 ms, 2 moved, 1 dropped, 1 auto-repeat, shortest gap 40 ms, worst input delay 8 ms', 'next run starts: the run with a drop is reported');
eq(h.noteKey(3000, false, true, 5), null, 'a clean run is not reported (the run before it)');
eq(h.noteKey(4000, false, true, 200), null, 'a late key run');
eq(h.noteKey(5000, false, true, 1)?.indexOf('worst input delay 200 ms') > 0, true, 'a run with a late key is reported');
eq(h.flushKeys(), null, 'flush of a clean run: nothing');
h.noteKey(6000, false, false, 0);
eq(h.flushKeys()?.indexOf('1 dropped') > 0, true, 'flush reports an open run with a drop');
eq(h.sinceKey(7000), -1, 'after the flush no run is open');

h.resetHlStats();
eq(h.noteRelaunch(1000), 1, 'one relaunch');
eq(h.noteRelaunch(2000), 2, 'two relaunches');
eq(h.noteRelaunch(700000), 1, 'older than 10 minutes are forgotten');
eq(h.noteReset('start'), 'resets this page life: TV start 1, back from another app 0, Home key 0', 'reset total, TV start');
eq(h.noteReset('back'), 'resets this page life: TV start 1, back from another app 1, Home key 0', 'reset total, back');

if (fail) { console.log(fail + ' failed'); process.exit(1); }
console.log('all passed');
