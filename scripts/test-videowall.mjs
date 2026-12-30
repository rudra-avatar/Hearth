// p15 (2.2.1): video wallpaper helpers and saved keys. Written in p15, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const bundle = async (name) => {
	const out = fileURLToPath(new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url));
	await build({entryPoints: [fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
	return import(pathToFileURL(out).href);
};
const v = await bundle('videowall');
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
eq(v.videoFileUrl('/media/developer/hearth-videos/my clip #1.mp4'), 'file:///media/developer/hearth-videos/my%20clip%20%231.mp4', 'file address: every piece encoded');
eq(['/a/b.MP4', '/a/b.webm', '/a/b.mov', '/a/b.m4v', '/a/b.jpg', 'b.mp4', ''].map(v.isVideoPath), [true, true, true, true, false, false, false], 'video path check');
eq([v.videoBlackOn(true, '/a/b.mp4'), v.videoBlackOn(false, '/a/b.mp4'), v.videoBlackOn(true, ''), v.videoBlackOn(true, 'b.mp4')], [true, false, false, false], 'p41b: black from the first frame for any theme when video is on and the file is playable');
// saved keys (needs the localStorage stand-in used by test-p3p4)
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, x) => { store[k] = String(x); }, removeItem: (k) => { delete store[k]; }};
const s = await bundle('storage');
eq([s.DEFAULT_CONFIG.videoWall, s.DEFAULT_CONFIG.videoWallPath], [false, ''], 'new installs: video wallpaper Off, no file');
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1});
let c = s.loadConfig();
eq([c.videoWall, c.videoWallPath], [false, ''], 'saved settings from before p15 read Off and no file');
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1, videoWall: true, videoWallPath: '/media/developer/hearth-videos/a.mp4'});
c = s.loadConfig();
eq([c.videoWall, c.videoWallPath], [true, '/media/developer/hearth-videos/a.mp4'], 'saved values load');
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1, videoWall: 'yes', videoWallPath: 'relative.mp4'});
c = s.loadConfig();
eq([c.videoWall, c.videoWallPath], [false, ''], 'bad values fall back');
process.exit(fail ? 1 : 0);
