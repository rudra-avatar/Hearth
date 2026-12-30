// p29: every weight a bundled font offers in the thickness rows has a font file for it, and no file is left unused.   Run: node scripts/test-fontweights.mjs
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {readFileSync, writeFileSync, existsSync} from 'fs';

const root = fileURLToPath(new URL('..', import.meta.url));
const r = await build({entryPoints: [root + 'src/lib/clockfont.ts'], bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error'});
const outFile = root + 'node_modules/.cache-fontweights-test.mjs';
writeFileSync(outFile, r.outputFiles[0].text);
const f = await import(pathToFileURL(outFile).href);
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('ok  ', m); };

// font-family name -> {weights covered, files}
const css = readFileSync(root + 'src/theme/global.css', 'utf8');
const faces = {};
for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
	const fam = /font-family:\s*'([^']+)'/.exec(m[1]);
	const w = /font-weight:\s*(\d+)(?:\s+(\d+))?/.exec(m[1]);
	const url = /url\('\.\.\/assets\/([^']+)'\)/.exec(m[1]);
	if (!fam || !w || !url) continue;
	(faces[fam[1]] = faces[fam[1]] || []).push({lo: +w[1], hi: +(w[2] || w[1]), file: url[1]});
	ok(existsSync(root + 'src/assets/' + url[1]), `font file exists: ${url[1]}`);
}
const covers = (name, weight) => (faces[name] || []).some((x) => x.lo <= weight && weight <= x.hi);
// the CSS family name of a built-in id = the first name in its family list
for (const info of f.BUILTIN_FONTS) {
	if (info.id === 'tv') continue;                                  // the TV's own font: unknown, all weights offered
	const name = /^"([^"]+)"/.exec(info.family)[1];
	const offered = f.fontWeights(info.id);
	ok(offered.length > 0 && offered.indexOf(400) !== -1, `${info.id}: offers Regular`);
	for (const w of offered) ok(covers(name, w), `${info.id} (${name}): weight ${w} has a font file`);
	// a weight the files cover but the list hides (200-700 only) means a file is wasted
	for (const w of f.ALL_WEIGHTS) if (offered.indexOf(w) === -1) ok(!covers(name, w), `${info.id}: hidden weight ${w} has no file`);
}
ok(JSON.stringify(f.fontWeights('no-such-theme-font')) === '[400]', 'unknown (theme) font: Regular only');
ok(f.fontWeights('default').length === 6, 'labels\' default font = Inter: all six');
ok(f.nearestWeight('poiret', 200) === 400 && f.nearestWeight('poiret', 700) === 400, 'one-weight font draws Regular (no faked bold)');
ok(f.nearestWeight('tektur', 200) === 400 && f.nearestWeight('serif', 200) === 300, 'a saved weight the font lacks maps to the nearest it has');
ok(f.nearestWeight('inter', 600) === 600, 'a weight the font has is kept');
// the TV can have any weights it likes: drawn as saved
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
