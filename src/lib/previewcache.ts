// p54j: disk cache for the picker preview. The first view of a big picture is slow (the TV decodes the whole file); the small copy (gst, 640 px wide JPEG, ~50-150 KB)
// is kept on the TV flash and shown at once next time. Pure helpers (shell text, parsers), tested in test-previewcache.mjs. UNVERIFIED on a TV.
// Folder: hidden (dot name), so Hearth's pickers skip it. One file per picture: `<hash of path>-<size>-<hash of ls -ln>.jpg` (p54n-b: md5sum; this TV has no cksum) (a changed or replaced file gets a new name).
// Size cap: the oldest-used files (by `touch` on every hit) are deleted when the folder is over the cap. Undo all removes the folder.
import {timeoutPrefixSh} from './shtimeout';

export const CACHE_DIR = '/media/developer/.hearth-cache';
export const CACHE_MAX_KB = 65536;          // 64 MB
export const CACHE_FILL_TIMEOUT_S = 20;

/** p54n-b (Test 137: this TV has NO `cksum`, but `md5sum` works): a shell function `H` that reads stdin and prints a short hash (12 hex characters of md5sum; cksum's number when there is no md5sum). */
export const HASH_FN = 'H() { if command -v md5sum >/dev/null 2>&1; then md5sum | cut -d\' \' -f1 | cut -c1-12; else cksum | cut -d\' \' -f1; fi; }';

/** p54l: ONE shell call: `none` (no cksum or no readable file), `miss=<key>` or `hit=<key>` followed by `ok` and the small JPEG as one base64 line (the cache file is touched).
 *  The key = hash of the path + size + hash of the `ls -ln` line (p54n-b: `H` = md5sum, cksum only as a fallback) (carries the change time): this TV has no usable `stat -c` (p54j found "cannot name a cache file"). `quoted` is the shell-quoted path. */

export function cacheLookupCommand (quoted: string): string {
	return [
		HASH_FN,
		`D='${CACHE_DIR}'`,
		`S=$(wc -c < ${quoted} 2>/dev/null)`,
		`M=$(ls -ln ${quoted} 2>/dev/null | H)`,
		`P=$(printf '%s' ${quoted} | H)`,
		'if [ -z "$S" ] || [ "$S" = 0 ] || [ -z "$M" ] || [ -z "$P" ]; then echo "none size=[$S] time=[$M] path=[$P]"; else',
		'K=$P-$S-$M',
		'if [ -s "$D/$K.jpg" ]; then touch "$D/$K.jpg" 2>/dev/null; echo "hit=$K"; echo ok; base64 "$D/$K.jpg" | tr -d \'\\n\'; echo; else echo "miss=$K"; fi',
		'fi'
	].join('\n');
}

export interface CacheLookup {
	/** 'hit' = the small copy came with the answer, 'miss' = make it later, 'none' = this TV cannot name a cache file */
	state: 'hit' | 'miss' | 'none';
	key: string;
	/** base64 of the small JPEG on a hit */
	data: string;
}

export function parseCacheLookup (out: string): CacheLookup {
	const text = out.replace(/\r\n?/g, '\n');
	const m = /^(hit|miss)=([0-9a-f]+-\d+-[0-9a-f]+)$/m.exec(text);
	if (!m) return {state: 'none', key: '', data: ''};
	if (m[1] === 'miss') return {state: 'miss', key: m[2], data: ''};
	const lines = text.split('\n');
	const at = lines.indexOf('ok');
	const data = at >= 0 ? (lines[at + 1] || '').trim() : '';
	return /^[A-Za-z0-9+\/=]+$/.test(data) ? {state: 'hit', key: m[2], data} : {state: 'miss', key: m[2], data: ''};
}

/** p54l: the shell commands that store a small JPEG (base64 text) as the cache file for `key`, written in pieces through a temporary file, then the folder is kept under the cap
 *  (oldest used files go). The last command prints `kb=<folder size>`. [] for a bad key or empty data. No GStreamer needed (the TV has no jpegenc). */
export function cacheStoreCommands (key: string, base64: string, pieceChars = 30000, capKb: number = CACHE_MAX_KB): string[] {
	if (!isCacheKey(key) || !/^[A-Za-z0-9+\/=]+$/.test(base64)) return [];
	const per = Math.max(4, Math.floor(pieceChars / 4) * 4);
	const T = `${CACHE_DIR}/${key}.b64`, F = `${CACHE_DIR}/${key}.jpg`;
	const cmds = [`mkdir -p '${CACHE_DIR}' && rm -f '${T}' && : > '${T}' && echo ready`];
	for (let i = 0; i < base64.length; i += per) cmds.push(`printf '%s' '${base64.slice(i, i + per)}' >> '${T}'`);
	cmds.push([
		`base64 -d '${T}' > '${F}.tmp' 2>/dev/null; rm -f '${T}'`,
		`if [ -s '${F}.tmp' ]; then mv -f '${F}.tmp' '${F}'; echo "stored=$(wc -c < '${F}')"; else rm -f '${F}.tmp'; echo storefail; fi`,
		`D='${CACHE_DIR}'; U=$(du -sk "$D" 2>/dev/null | cut -f1); N=0`,
		`while [ "\${U:-0}" -gt ${Math.floor(capKb)} ] && [ $N -lt 2000 ]; do O=$(ls -tr "$D" 2>/dev/null | head -n 1); [ -z "$O" ] && break; rm -f "$D/$O"; N=$((N+1)); U=$(du -sk "$D" 2>/dev/null | cut -f1); done`,
		'echo "kb=${U:-0}"'
	].join('\n'));
	return cmds;
}

export function parseCacheStore (out: string): {stored: number; kb: number} {
	const st = /^stored=(\d+)$/m.exec(out.replace(/\r\n?/g, '\n'));
	const kb = /^kb=(\d+)$/m.exec(out.replace(/\r\n?/g, '\n'));
	return {stored: st ? parseInt(st[1], 10) : 0, kb: kb ? parseInt(kb[1], 10) : 0};
}

export function cacheFile (key: string): string {
	return `${CACHE_DIR}/${key}.jpg`;
}

/** True for a key made by `cacheLookupCommand` (hex digits, digits and dashes only: safe inside the fill command). */
export function isCacheKey (key: string): boolean {
	return /^[0-9a-f]+-\d+-[0-9a-f]+$/.test(key);
}

/** Shell text that makes the small copy straight into the cache (one decoder list as in previewscale.ts, `decoders` = the parts to try) and then keeps the folder under the cap.
 *  Prints `filled=<bytes>` or `fillfail=<first words>`, then `kb=<folder size>`; `gst=none` when the TV has no gst-launch-1.0. Returns '' for a bad key or no decoder. */
export function cacheFillCommand (quoted: string, key: string, decoders: string[], width: number, maxBytes: number, capKb: number = CACHE_MAX_KB): string {
	if (!isCacheKey(key) || !decoders.length) return '';
	const tries = decoders.map((dec) => [
		'if [ ! -s "$T" ]; then',
		`$TO gst-launch-1.0 -q filesrc location=${quoted} ! ${dec} ! videoscale ! video/x-raw,width=${width} ! jpegenc quality=75 ! filesink location="$T" >/dev/null 2>"$E"`,
		'fi'
	].join('\n'));
	return [
		`D='${CACHE_DIR}'; F="$D/${key}.jpg"; T="$F.tmp"; E="/tmp/hearth-cachefill-$$.err"; TO=""`,
		`S=$(wc -c < ${quoted}); echo "size=$S"`,
		`if [ "$S" -gt 0 ] && [ "$S" -le ${Math.floor(maxBytes)} ]; then`,
		'if command -v gst-launch-1.0 >/dev/null 2>&1; then',
		`mkdir -p "$D" 2>/dev/null; rm -f "$T"; ${timeoutPrefixSh(CACHE_FILL_TIMEOUT_S)}`,
		...tries,
		'if [ -s "$T" ]; then mv "$T" "$F"; echo "filled=$(wc -c < "$F")"; else rm -f "$T"; echo "fillfail=$(head -n 1 "$E" 2>/dev/null | tr \'\\n\' \' \' | cut -c1-110)"; fi',
		'rm -f "$E"',
		`U=$(du -sk "$D" 2>/dev/null | cut -f1); N=0`,
		`while [ "\${U:-0}" -gt ${Math.floor(capKb)} ] && [ $N -lt 2000 ]; do O=$(ls -tr "$D" 2>/dev/null | head -n 1); [ -z "$O" ] && break; rm -f "$D/$O"; N=$((N+1)); U=$(du -sk "$D" 2>/dev/null | cut -f1); done`,
		'echo "kb=${U:-0}"',
		'else echo "gst=none"; fi',
		'fi'
	].join('\n');
}

export interface CacheFill {
	filled: number;
	fail: string;
	noGst: boolean;
	kb: number;
}

export function parseCacheFill (out: string): CacheFill {
	const text = out.replace(/\r\n?/g, '\n');
	const f = /^filled=(\d+)$/m.exec(text);
	const fail = /^fillfail=(.*)$/m.exec(text);
	const kb = /^kb=(\d+)$/m.exec(text);
	return {filled: f ? parseInt(f[1], 10) : 0, fail: fail ? fail[1].trim() : '', noGst: /^gst=none$/m.test(text), kb: kb ? parseInt(kb[1], 10) : 0};
}

/** Undo all: the folder goes. */
export const CACHE_REMOVE_COMMAND = `rm -rf '${CACHE_DIR}'; echo removed`;

/** p54n-a: ONE shell call for Test 137: which tools the cache needs exist, and the raw text of every piece of the lookup for one picture (`quoted` = shell-quoted path), plus whether the cache folder is writable.
 *  Every line is `name=[raw]`; nothing is written except the empty cache folder and a temporary `.t` file that is removed. */
export function cacheDiagCommand (quoted: string): string {
	return [
		HASH_FN,
		'for t in wc ls cksum cut printf base64 touch mkdir du tr head md5sum od stat; do p=$(command -v $t 2>/dev/null); echo "tool $t=[${p:-MISSING}]"; done',
		`echo "size=[$(wc -c < ${quoted} 2>&1)]"`,
		`echo "ls=[$(ls -ln ${quoted} 2>&1)]"`,
		`echo "time=[$(ls -ln ${quoted} 2>&1 | H 2>&1)]"`,
		`echo "path=[$(printf '%s' ${quoted} 2>&1 | H 2>&1)]"`,
		`echo "base64=[$(printf 'abc' | base64 2>&1)]"`,
		`D='${CACHE_DIR}'; mkdir -p "$D" 2>&1; echo "folder=[$(ls -ld "$D" 2>&1)]"`,
		'if : > "$D/.t" 2>/dev/null; then echo "writable=[yes]"; else echo "writable=[NO]"; fi; rm -f "$D/.t"',
		'echo "files=[$(ls "$D" 2>&1 | head -n 5 | tr \'\\n\' \' \')]"'
	].join('\n');
}

/** Test 137 helper: the `name=[raw]` lines of `cacheDiagCommand` as a map; tools reported as MISSING are listed in `missing`. */
export function parseCacheDiag (out: string): {values: Record<string, string>; missing: string[]} {
	const values: Record<string, string> = {};
	const missing: string[] = [];
	out.replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
		const m = /^([a-z0-9 ]+)=\[(.*)\]$/.exec(line);
		if (!m) return;
		values[m[1]] = m[2];
		if (/^tool /.test(m[1]) && m[2] === 'MISSING') missing.push(m[1].slice(5));
	});
	return {values, missing};
}
