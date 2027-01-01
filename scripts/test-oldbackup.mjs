// A settings backup made by an older Hearth (without the newer settings) must still import.   Run: node scripts/test-oldbackup.mjs
// The files in scripts/fixtures were written by the storage and backup code of those releases (2.3.2: commit 7f51748, its tag holds older source), with non-default values.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {readFileSync, writeFileSync} from 'node:fs';

const r = await build({stdin: {contents: "export * from './storage'; export {importSettings} from './settingsexport';", resolveDir: fileURLToPath(new URL('../src/lib', import.meta.url)), loader: 'ts'}, bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', define: {'import.meta.glob': 'viteGlob'}, plugins: [{name: 'rawurl', setup (b) {
	b.onResolve({filter: /\?rawurl$/}, (a) => ({path: a.path, namespace: 'rawurl'}));
	b.onLoad({filter: /.*/, namespace: 'rawurl'}, () => ({contents: 'export default "";', loader: 'js'}));
}}]});
const outFile = fileURLToPath(new URL('../node_modules/.cache-oldbackup-test.mjs', import.meta.url));
writeFileSync(outFile, r.outputFiles[0].text);
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: (i) => Object.keys(store)[i] || null, get length () { return Object.keys(store).length; }};
globalThis.window = {setTimeout, clearTimeout};
globalThis.viteGlob = () => ({});
const h = await import(pathToFileURL(outFile).href);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

for (const v of ['2.2.0', '2.3.0', '2.3.1', '2.3.2']) {
	const file = readFileSync(new URL(`fixtures/backup-${v}.json`, import.meta.url), 'utf8');
	const parsed = JSON.parse(file);
	const old = parsed.format === 2 ? parsed.config : parsed;
	for (const k of Object.keys(store)) delete store[k];
	store['hearth-exported-settings'] = file;
	const current = h.loadConfig();
	const res = await h.importSettings(current);
	eq([res.ok, res.error], [true, undefined], `${v}: backup imports`);
	if (!res.ok) continue;
	const saved = h.loadConfig();
	// every value the old file holds comes back, except what describes the installs on this TV
	const changed = Object.keys(old).filter((k) => k !== 'defaultsV' && h.TV_STATE_KEYS.indexOf(k) === -1 && JSON.stringify(saved[k]) !== JSON.stringify(old[k]));
	const nested = changed.filter((k) => !(old[k] && typeof old[k] === 'object' && Object.keys(old[k]).every((n) => JSON.stringify(saved[k][n]) === JSON.stringify(old[k][n]))));
	eq(nested, [], `${v}: every saved value is restored`);
	// settings the old file does not have take their defaults
	const added = Object.keys(h.DEFAULT_CONFIG).filter((k) => !(k in old) && k !== 'hideEssentials' && h.TV_STATE_KEYS.indexOf(k) === -1);
	eq(added.filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(h.DEFAULT_CONFIG[k])), [], `${v}: ${added.length} newer settings get their defaults`);
	// S2: hidden only on a fresh install; a backup without the key keeps the tab shown
	if (!('hideEssentials' in old)) eq(saved.hideEssentials, false, `${v}: Essentials tab stays shown`);
}
if (fail) { console.log(fail, 'failed'); process.exit(1); }
console.log('all ok');
