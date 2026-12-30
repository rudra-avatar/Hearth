// Tests for P2b (src/lib/videoframe.ts). Run: node scripts/test-videoframe.mjs
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const out = fileURLToPath(new URL('../node_modules/.cache-videoframe-test.mjs', import.meta.url));
await build({
	entryPoints: [fileURLToPath(new URL('../src/lib/videoframe.ts', import.meta.url))],
	bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error',
	define: {__LEGACY__: 'false'},
	plugins: [{name: 'stub', setup (b) {
		b.onResolve({filter: /\.\/(apps|luna|log|cssvars)$/}, (a) => ({path: a.path, namespace: 'stub'}));
		b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'export const exec=()=>Promise.resolve(""); export const shellQuote=(s)=>"\'"+s+"\'"; export const isWebOS=()=>false; export const log=()=>{}; export const setRootVars=()=>{};', loader: 'js'}));
	}}]
});
const m = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', msg, a, '!=', b); } else console.log('ok  ', msg); };

eq(m.VIDEO_FRAME_FILE, '/media/developer/hearth-cache/videoframe.png', 'frame path');
eq(m.VIDEO_FRAME_URL, './videoframe.png', 'same-origin relative URL');
eq(m.VIDEO_FRAME_KEY, 'hearth-videoframe', 'storage key');
eq(m.VIDEO_FRAME_PNG_LEVEL, 6, 'zlib level 6');
const cmd = m.makeVideoFrameCommand('/media/developer/hearth-videos/Lakeside Bench.mp4');
eq(cmd.includes('format=BGR,width=1920,height=1080'), true, 'gst BGR 1080p');
eq(cmd.includes('avdec_h264'), true, 'mp4 avdec_h264 fallback');
eq(cmd.includes('zlib.compress(scan, 6)'), true, 'python3 stdlib PNG zlib level 6');
eq(cmd.includes('mv -f'), true, 'atomic move');
eq(cmd.includes('ln -sf'), true, 'same-origin symlink');
eq(cmd.includes('videoframe.bmp'), true, 'cleans up old BMP');
process.exit(fail ? 1 : 0);
