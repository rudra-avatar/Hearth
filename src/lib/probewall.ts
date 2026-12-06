// Test 46 (p52i, 2.2.1): "Wallpaper load report" for issue #71 (own picture shows black on webOS 3) and any wallpaper that does not show.
// Hearth never copies a wallpaper: the picture stays where the user put it (SFTP, USB, network folder); every load reads it from there with
// root `dd | base64`, shows it from memory (blob), and keeps ONE screen-sized copy in the web view's own storage (the startup copy, replaced at
// each change). This test follows the same steps for the saved wallpaper (or the first picture of the wallpapers folder) and writes down
// what happens at each step: file facts from the shell, then the read, the decode and the startup copy, with times. Changes nothing saved.
// Report: /tmp/hearth-wallpaper-load.txt. No memory figures are read.

import {exec, shellQuote} from './apps';
import {classifyFailure} from './failure';
import {log} from './log';
import {loadConfig} from './storage';
import {WALLPAPER} from '../config/constants';
import {factsCommand, pickTarget, sniffType, WALL_FILE} from './probewallcmd';
import {WALLPAPER_FOLDER, decode, isPicture, isSafePath, joinPath, listDir, mimeType, parentPath, readFileChunks, coverSize} from './wallpaper';
import type {ProbeResult, ProbeTest} from './probe';

function step (lines: string[], text: string): void { lines.push(text); log('Wallpaper report: ' + text); }

function run (): Promise<ProbeResult> {
	const lines: string[] = [];
	const t0 = Date.now();
	const wall = loadConfig().wallpaper;
	step(lines, `Hearth wallpaper report, saved mode=${wall.mode} fit=${wall.fit} path=${wall.path || '(none)'}`);
	const folder = wall.mode === 'gradient' || !wall.path ? WALLPAPER_FOLDER.path : wall.mode === 'image' ? parentPath(wall.path) : wall.path;
	const unsafe = !isSafePath(folder) || (wall.path && !isSafePath(wall.path));
	if (unsafe) return Promise.resolve({ok: false, text: 'The saved path has characters Hearth does not pass to the shell.'});
	return listDir(folder).then((entries) => entries.filter((e) => !e.isDir && isPicture(e.name)).map((e) => joinPath(folder, e.name)), () => [] as string[]).then((listed) => {
		const target = pickTarget(wall.mode, wall.path, listed);
		step(lines, `pictures in ${folder}: ${listed.length}; following: ${target || '(none found)'}`);
		return exec(factsCommand(target, folder), 15000).then((out) => { out.split('\n').forEach((l) => { if (l.trim()) lines.push(l.replace(/\r$/, '')); }); return out; }, (e) => { step(lines, 'shell facts failed: ' + classifyFailure(e)); return ''; }).then((out) => {
			const head = (/^head: (.*)$/m.exec(out) || [])[1] || '';
			const size = parseInt((/^size: (\d+)/m.exec(out) || [])[1] || '0', 10);
			step(lines, `type by content: ${sniffType(head)}; type by name: ${mimeType(target)}; size ${Math.round(size / 1024)} KB (limit ${Math.round(WALLPAPER.maxBytes / 1048576)} MB, ${WALLPAPER.maxPixels / 1000000} MP)`);
			if (!target) return finish(lines, t0, false);
			const tRead = Date.now();
			return readFileChunks(target).then((parts) => {
				step(lines, `read: ${parts.length} pieces in ${Date.now() - tRead} ms`);
				const url = URL.createObjectURL(new Blob(parts as unknown as BlobPart[], {type: mimeType(target)}));
				const tDec = Date.now();
				return decode(url).then((img) => {
					step(lines, `decode: ${img.naturalWidth}x${img.naturalHeight} in ${Date.now() - tDec} ms`);
					let copyKb = 0;
					try {
						const size2 = coverSize(img.naturalWidth, img.naturalHeight);
						const canvas = document.createElement('canvas');
						canvas.width = size2.width; canvas.height = size2.height;
						const ctx = canvas.getContext('2d');
						if (!ctx) throw new Error('no canvas');
						ctx.drawImage(img, 0, 0, size2.width, size2.height);
						const data = canvas.toDataURL('image/jpeg', 0.82);
						copyKb = Math.round(data.length / 1024);
						canvas.width = 0; canvas.height = 0;
						step(lines, `startup copy: ${size2.width}x${size2.height}, ${copyKb} KB`);
						const key = 'hearth-wallprobe-tmp';
						try { localStorage.setItem(key, data); localStorage.removeItem(key); step(lines, 'storage accepted the startup copy (test key removed again)'); }
						catch (e) { step(lines, 'storage REFUSED the startup copy'); }
					} catch (e) { step(lines, 'startup copy failed: ' + String(e && (e as Error).message || e).slice(0, 80)); }
					URL.revokeObjectURL(url);
					return finish(lines, t0, true);
				}, (e: Error) => { URL.revokeObjectURL(url); step(lines, `decode FAILED after ${Date.now() - tDec} ms: ${String(e && e.message || e).slice(0, 100)}`); return finish(lines, t0, false); });
			}, (e: Error) => { step(lines, `read FAILED after ${Date.now() - tRead} ms: ${String(e && e.message || e).slice(0, 100)}`); return finish(lines, t0, false); });
		});
	});
}

function finish (lines: string[], t0: number, ok: boolean): Promise<ProbeResult> {
	lines.push(`done in ${Date.now() - t0} ms: ${ok ? 'every step worked' : 'stopped, see the last step above'}`);
	const text = lines.join('\n');
	return exec(`printf '%s\\n' ${shellQuote(text)} > ${WALL_FILE}; echo saved`, 10000).then(() => ({ok, text: text.slice(-1500) + '\nSaved: ' + WALL_FILE}), () => ({ok, text: text.slice(-1500) + '\n(file could not be written)'}));
}

export const WALL_TESTS: ProbeTest[] = [
	{
		id: 'wallload', manual: true, label: '46. Wallpaper load report (about 10 s)',
		description: 'For a wallpaper that shows black or not at all (#71). Follows your saved wallpaper (or the first picture of the wallpapers folder) step by step: file type and size as the TV sees them, the read, the decode, the startup copy and whether the storage accepts it, each with its time. Changes nothing saved. Report: /tmp/hearth-wallpaper-load.txt (send it, with the Debug page). Needs a rooted TV.',
		run: () => run().catch((e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${String(e && (e as Error).message ? (e as Error).message : e)}`}))
	}
];
