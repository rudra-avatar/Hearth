// 2.3.5 P5b (#86): the `timeout` form is picked from what the TV's `timeout` accepts; no bare `timeout N` is left.
// Run: node scripts/test-shtimeout.mjs
import {build} from 'esbuild';
import {execFileSync} from 'child_process';
import {chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {fileURLToPath} from 'url';
const out = fileURLToPath(new URL('../node_modules/.cache-shtimeout-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/shtimeout.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, logLevel: 'silent'});
const t = await import(out);
let n = 0; let bad = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL: ' + m + ' got ' + JSON.stringify(a)); } };
const fake = (body) => {
	const dir = mkdtempSync(join(tmpdir(), 'tmo-')); mkdirSync(join(dir, 'bin'));
	writeFileSync(join(dir, 'bin', 'timeout'), '#!/bin/sh\n' + body); chmodSync(join(dir, 'bin', 'timeout'), 0o755);
	return join(dir, 'bin');
};
const oldBox = fake('[ "$1" = -t ] || { echo "timeout: can\'t execute \'$1\'" >&2; exit 127; }\nshift 2; exec "$@"');
const newBox = fake('[ "$1" = -t ] && exit 1\nshift; exec "$@"');
const run = (bin) => execFileSync('sh', ['-c', t.timeoutPrefixSh(5) + '; $TO echo ran; echo "[$TO]"'], {env: {PATH: bin + ':' + process.env.PATH}}).toString().trim();
eq(run(oldBox), 'ran\n[timeout -t 5]', 'old BusyBox gets -t');
eq(run(newBox), 'ran\n[timeout 5]', 'newer timeout gets the plain form');
const root = fileURLToPath(new URL('../src/lib/', import.meta.url));
const left = readdirSync(root).filter((f) => f.endsWith('.ts') && f !== 'shtimeout.ts')
	.filter((f) => /\(timeout \$|\btimeout [0-9]+ [a-z]|TO="timeout \$\{/.test(readFileSync(join(root, f), 'utf8')));
eq(left, [], 'no bare `timeout N` command in src/lib');
console.log(bad ? `test-shtimeout: ${bad} of ${n} FAILED` : `test-shtimeout: ${n} ok`);
process.exit(bad ? 1 : 0);
