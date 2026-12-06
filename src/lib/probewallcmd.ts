// Test 46 (was 145) pure parts (p52i): what a file's first bytes say, which picture the report follows, the shell facts command. Tested in scripts/test-probewall.mjs.

export const WALL_FILE = '/tmp/hearth-wallpaper-load.txt';
const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

/** What the first bytes of a file say it is (the name can lie). Pure. */
export function sniffType (hex: string): string {
	const h = hex.replace(/[^0-9a-f]/gi, '').toLowerCase();
	if (/^ffd8ff/.test(h)) return 'JPEG';
	if (/^89504e47/.test(h)) return 'PNG';
	if (/^52494646.{8}57454250/.test(h)) return 'WebP';
	if (/^424d/.test(h)) return 'BMP';
	if (/^47494638/.test(h)) return 'GIF';
	return h ? 'unknown (' + h.slice(0, 16) + ')' : 'unreadable';
}

/** The picture the test follows: the saved one, the first picture of the saved folder, else the first of the wallpapers folder. */
export function pickTarget (mode: string, path: string, listed: string[]): string {
	if (mode === 'image' && path) return path;
	return listed.length ? listed[0] : '';
}

export function factsCommand (file: string, folder: string): string {
	const f = shellQuote(file || '/nonexistent');
	const d = shellQuote(folder);
	return [
		`echo "os: $(tr -d '\\n' < /var/run/nyx/os_info.json 2>/dev/null | tr -s ' ' | cut -c1-300)"`,
		`echo "folder: ${folder}"`,
		`ls -la ${d} 2>&1 | head -n 25`,
		`echo "file: ${file}"`,
		`echo "size: $(wc -c < ${f} 2>&1)"`,
		`echo "head: $(head -c 16 ${f} 2>/dev/null | od -An -tx1 | tr -d ' \\n')"`,
		`echo "owner: $(ls -ln ${f} 2>&1 | cut -c1-60)"`,
		`echo "disk: $(df -k /media/developer 2>/dev/null | tail -n 1 | tr -s ' ')"`,
		`echo "tools: base64=$(command -v base64) dd=$(command -v dd)"`
	].join('; ');
}

