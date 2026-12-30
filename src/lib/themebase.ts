// P97: the "theme base" zip: the current app list (order and names), the current icons and the theme guide, in the
// theme format 1 (see themefile.ts), so a person or an AI agent can start a theme from the real apps of this TV.
// Pure: building the zip and the shell commands that write it. The runner is lib/themeexport.ts.

import {buildZip, bytesToBase64, utf8} from './zipwrite';
import {THEME_FOLDER} from './themecmd';

export const BASE_ZIP = 'theme_base.zip';
export const BASE_PATH = `${THEME_FOLDER}/${BASE_ZIP}`;
/** one shell call carries this many base64 characters (a multiple of 4); a failed call is retried in SMALL pieces */
export const PIECE_CHARS = 32000;
export const SMALL_PIECE_CHARS = 4000;

export interface BaseApp {
	id: string;
	/** the name shown now (edited or LG's) */
	name: string;
	/** a png or jpeg, or null (the app has no picture, e.g. a monogram) */
	icon: Uint8Array | null;
	/** the picture's file type */
	type?: 'png' | 'jpg';
}

/** `icons/<id>.png`: the id with every character outside a-z 0-9 . _ - replaced; two ids never share a name. */
export function iconFileName (id: string, type: 'png' | 'jpg', used: string[]): string {
	const base = id.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 100) || 'app';
	let name = `icons/${base}.${type}`;
	for (let n = 2; used.indexOf(name) !== -1; n++) name = `icons/${base}-${n}.${type}`;
	used.push(name);
	return name;
}

export interface BaseBuild {
	bytes: Uint8Array;
	manifest: string;
	apps: number;
	icons: number;
}

/** The zip: manifest.json (format 1: `apps` in the shown order with names, `icons`), the icon files and `theme-guide.md`. */
export function buildThemeBase (apps: BaseApp[], guide: string): BaseBuild {
	const used: string[] = [];
	const seen: string[] = [];
	const list: {id: string; name?: string}[] = [];
	const icons: {app: string; file: string}[] = [];
	const files: {name: string; data: Uint8Array}[] = [];
	for (const a of apps) {
		if (!a.id || a.id.length > 80 || seen.indexOf(a.id) !== -1) continue;
		seen.push(a.id);
		const name = a.name.trim().slice(0, 24);
		list.push(name ? {id: a.id, name} : {id: a.id});
		if (a.icon && a.icon.length) {
			const file = iconFileName(a.id, a.type || 'png', used);
			icons.push({app: a.id, file});
			files.push({name: file, data: a.icon});
		}
	}
	const manifest = JSON.stringify({format: 1, name: 'theme_base', apps: list, icons}, null, 1);
	const all = [{name: 'manifest.json', data: utf8(manifest)}, {name: 'theme-guide.md', data: utf8(guide)}].concat(files);
	return {bytes: buildZip(all), manifest, apps: list.length, icons: icons.length};
}

/** The shell commands that write `bytes` to `dest` (default BASE_PATH; p54g: also a USB drive) through a temporary file next to it: make the folder, the pieces, then move it over the old file (one file, overwritten each time) and print its size. */
export function writeCommands (bytes: Uint8Array, pieceChars = PIECE_CHARS, dest = BASE_PATH): string[] {
	const tmp = `${dest}.part`;
	const dir = dest.slice(0, dest.lastIndexOf('/')) || '/';
	const per = Math.floor(pieceChars / 4) * 3;
	const cmds = [`mkdir -p '${dir}' && rm -f '${tmp}' && : > '${tmp}' && echo ready`];
	for (let i = 0; i < bytes.length; i += per) cmds.push(`echo '${bytesToBase64(bytes, i, Math.min(bytes.length, i + per))}' | base64 -d >> '${tmp}'`);
	cmds.push(`mv -f '${tmp}' '${dest}' && wc -c < '${dest}'`);
	return cmds;
}

/** p54g: where the export zip goes: the themes folder, or the root of a USB drive. */
export function exportPath (dir: string): string {
	return dir ? `${dir.replace(/\/+$/, '')}/${BASE_ZIP}` : BASE_PATH;
}

export const AUG_SCRIPT = '/tmp/hearth-theme-aug.py';
export const AUG_OUT = '/tmp/hearth-theme-aug.out';
/** p54g: the TV-side helper that adds the user's own wallpaper / screen saver files to the exported zip (python3, files are copied on the TV, never through Hearth). It reads the small zip, writes a new one next to it
 *  (checking the free space first), puts the parts `wallpaper` / `saver` into manifest.json only for the files it really added, then replaces the zip. Result lines: `@@DONE <files> <bytes> <parts>`, `@@NOSPACE <need> <free>`, `@@ERR <text>`. */
export const AUG_PY = `import sys, os, re, json, zipfile
a = sys.argv[1:]
zp = a[0]
jobs = [a[i:i + 6] for i in range(1, len(a), 6)]
W = ('.png', '.jpg', '.jpeg')
S = W + ('.gif', '.mp4')
V = ('.mp4', '.m4v', '.mov', '.webm', '.mkv')
def safe(n):
    return re.sub(r'[^A-Za-z0-9._-]', '_', n).lstrip('.')[:100] or 'file'
try:
    old = zipfile.ZipFile(zp)
    man = json.loads(old.read('manifest.json').decode('utf-8'))
    plan, parts, total = [], {}, 0
    for kind, dest, src, rec, sec, shuf in jobs:
        exts = W if kind == 'wallpaper' else V if kind == 'video' else S
        src = os.path.abspath(src)
        if kind == 'video' and os.path.isfile(src) and os.path.getsize(src) > 100 * 1024 * 1024:
            print('@@TOOBIG video')
            continue
        got = []
        if os.path.isfile(src):
            if os.path.splitext(src)[1].lower() in exts:
                got = [(src, dest + '/' + safe(os.path.basename(src)))]
                parts[kind] = {'file': got[0][1]}
        elif os.path.isdir(src):
            names = set()
            walk = [(r, f) for r, d, fs in sorted(os.walk(src)) for f in sorted(fs)] if rec == '1' else [(src, f) for f in sorted(os.listdir(src))]
            for r, f in walk:
                p = os.path.join(r, f)
                if os.path.isfile(p) and os.path.splitext(f)[1].lower() in exts:
                    n, k = safe(f), 2
                    while n in names:
                        n = str(k) + '-' + safe(f)
                        k += 1
                    names.add(n)
                    got.append((p, dest + '/' + n))
            if got:
                part = {'folder': dest}
                if sec.isdigit() and 5 <= int(sec) <= 3600:
                    part['intervalSec'] = int(sec)
                part['shuffle'] = shuf == '1'
                parts[kind] = part
        plan += got
        total += sum(os.path.getsize(p) for p, n in got)
    if not plan:
        print('@@DONE 0 0 none')
        sys.exit(0)
    st = os.statvfs(os.path.dirname(zp) or '/')
    free = st.f_bavail * st.f_frsize
    if total + 2097152 > free:
        print('@@NOSPACE %d %d' % (total, free))
        sys.exit(0)
    tmp = zp + '.new'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_STORED, True) as z:
        for i in old.infolist():
            if i.filename != 'manifest.json':
                z.writestr(i.filename, old.read(i.filename))
        for p, n in plan:
            z.write(p, n)
        man.update(parts)
        z.writestr('manifest.json', json.dumps(man, indent=1))
    old.close()
    os.replace(tmp, zp)
    print('@@DONE %d %d %s' % (len(plan), total, ','.join(sorted(parts))))
except Exception as e:
    print('@@ERR ' + str(e)[:120])
`;

/** Which job arguments the helper gets: kind, folder in the zip, source path, recursive 1/0, interval seconds, shuffle 1/0. */
export interface AugJob {kind: 'wallpaper' | 'saver' | 'video'; src: string; recursive: boolean; intervalSec: number; shuffle: boolean}
export const augRunCommand = (zip: string, jobs: AugJob[]): string => {
	const q = (v: string): string => `'${v.replace(/'/g, `'\\''`)}'`;
	const args = jobs.map((j) => [j.kind, j.kind, j.src, j.recursive ? '1' : '0', String(Math.round(j.intervalSec)), j.shuffle ? '1' : '0'].map(q).join(' ')).join(' ');
	return `rm -f ${AUG_OUT}; PY=$(command -v python3); if [ -z "$PY" ]; then echo '@@ERR no python3 on this TV' > ${AUG_OUT}; else nohup "$PY" ${AUG_SCRIPT} ${q(zip)} ${args} > ${AUG_OUT} 2>&1 & fi; echo started`;
};

/** The size printed by the last command, or -1. */
export function parseWritten (out: string): number {
	const m = /(\d+)\s*$/.exec(out.trim());
	return m ? parseInt(m[1], 10) : -1;
}
