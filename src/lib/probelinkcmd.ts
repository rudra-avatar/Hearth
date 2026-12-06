// Tests 68-70 (Tests tab, 2.2.x p3): can Hearth make a Home shortcut for a web address and fetch its title and icon ONCE,
// when the shortcut is added? Scripts and parsers live here (pure; run on a fake TV in scripts/test-probelink.mjs); the
// tests are in probelink.ts. Every test only READS pages from the web into /tmp (test 70 opens the browser once).

export const LK_OUT = '/tmp/hearth-link-probe.txt';
export const LK_PAGE = '/tmp/hearth-link-page.html';
export const LK_ICON = '/tmp/hearth-link-icon.bin';
export const LK_UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/53.0.2785.34 Safari/537.36';
/** Only the first bytes of a page are read (the head holds the title and the icon links). */
export const LK_PAGE_BYTES = 60000;
/** Hearth's saved icon limit is 150 KB of data URL; the probe reads at most this many icon bytes. */
export const LK_ICON_BYTES = 120000;
export const PAGE_MARK = '@@PAGE ';
export const ICON_MARK = '@@ICON ';

export interface LkOpts { out?: string; page?: string; icon?: string }

const safeUrl = (u: string): string => (/^https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&()*+,;=%-]+$/.test(u) ? u : 'https://invalid.invalid');

/** Test 69, step 1: the first bytes of the page after a marker line (`@@PAGE <http code> <final address>`). */
export function pageScript (url: string, o: LkOpts = {}): string {
	const u = safeUrl(url);
	const f = o.page || LK_PAGE;
	return [
		'PATH=/usr/sbin:/usr/bin:/sbin:/bin:$PATH',
		`O=${o.out || LK_OUT}`,
		`U='${u}'; F=${f}; rm -f $F; CODE=0`,
		`echo "== L2 page $U ($(date))" >>$O`,
		`UA='${LK_UA}'`,
		'if command -v curl >/dev/null 2>&1; then',
		'  R=$(curl -sL -m 12 -A "$UA" -o $F -w "%{http_code} %{url_effective}" "$U" 2>>$O)',
		'  [ -s $F ] || R=$(curl -skL -m 12 -A "$UA" -o $F -w "%{http_code} %{url_effective}" "$U" 2>>$O)',
		'fi',
		'if [ ! -s $F ] && command -v wget >/dev/null 2>&1; then',
		'  wget -qO $F -T 12 -U "$UA" "$U" 2>>$O || wget -qO $F -T 12 --no-check-certificate -U "$UA" "$U" 2>>$O',
		'  R="wget $U"',
		'fi',
		`echo "${PAGE_MARK}\${R:-none $U}"`,
		`head -c ${LK_PAGE_BYTES} $F 2>/dev/null`,
		'echo',
		'echo "page bytes: $(wc -c < $F 2>/dev/null)" >>$O',
		'true'
	].join('\n');
}

/** Test 69, step 2: one icon address: `@@ICON <size>` and the icon as one line of base64 (empty when nothing came). */
export function iconScript (url: string, o: LkOpts = {}): string {
	const u = safeUrl(url);
	const f = o.icon || LK_ICON;
	return [
		'PATH=/usr/sbin:/usr/bin:/sbin:/bin:$PATH',
		`O=${o.out || LK_OUT}`,
		`U='${u}'; F=${f}; rm -f $F`,
		`UA='${LK_UA}'`,
		`echo "== L3 icon $U ($(date))" >>$O`,
		`if command -v curl >/dev/null 2>&1; then curl -sL -m 12 --max-filesize ${LK_ICON_BYTES} -A "$UA" -o $F "$U" 2>>$O || curl -skL -m 12 --max-filesize ${LK_ICON_BYTES} -A "$UA" -o $F "$U" 2>>$O; fi`,
		`if [ ! -s $F ] && command -v wget >/dev/null 2>&1; then wget -qO $F -T 12 -U "$UA" "$U" 2>>$O || wget -qO $F -T 12 --no-check-certificate -U "$UA" "$U" 2>>$O; fi`,
		'N=$(wc -c < $F 2>/dev/null || echo 0)',
		`if [ "\${N:-0}" -gt ${LK_ICON_BYTES} ]; then echo "${ICON_MARK}$N too big"; exit 0; fi`,
		`echo "${ICON_MARK}\${N:-0}"`,
		'if [ "${N:-0}" -gt 0 ]; then',
		'  if command -v base64 >/dev/null 2>&1; then base64 $F | tr -d "\\n"',
		'  elif command -v openssl >/dev/null 2>&1; then openssl base64 -A -in $F',
		'  elif command -v python3 >/dev/null 2>&1; then python3 -c "import base64,sys;sys.stdout.write(base64.b64encode(open(sys.argv[1],\'rb\').read()).decode())" $F',
		'  fi',
		'fi',
		'echo',
		'true'
	].join('\n');
}

// ---- parsers (pure) ----

export interface LinkIcon { href: string; kind: 'apple' | 'icon' | 'ms' | 'default'; size: number }
export interface LinkInfo { title: string; icons: LinkIcon[]; manifest: string }

const entities = (s: string): string => s
	.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
	.replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(parseInt(n, 10)))
	.replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)));

/** Attributes of one tag as a map (names lower case). */
function attrsOf (tag: string): Record<string, string> {
	const out: Record<string, string> = {};
	const re = /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
	return out;
}

/** An address as the page means it, made absolute against the page address. Returns '' when it cannot be built. */
export function resolveUrl (href: string, base: string): string {
	const h = href.trim();
	if (!h || /^(data|javascript|blob):/i.test(h)) return '';
	if (/^https?:\/\//i.test(h)) return h;
	const b = /^(https?:)\/\/([^/?#]+)([^?#]*)/i.exec(base);
	if (!b) return '';
	if (h.indexOf('//') === 0) return b[1] + h;
	if (h.charAt(0) === '/') return b[1] + '//' + b[2] + h;
	const dir = b[3].slice(0, b[3].lastIndexOf('/') + 1) || '/';
	return b[1] + '//' + b[2] + dir + h;
}

/** Title (og:title first, else <title>) and icon candidates in the order Hearth would try them. */
export function parseLinkPage (html: string, pageUrl: string): LinkInfo {
	let title = '';
	const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) || [];
	const icons: LinkIcon[] = [];
	let manifest = '';
	tags.forEach((t) => {
		const a = attrsOf(t);
		if (/^<meta/i.test(t)) {
			if (!title && (a.property || a.name || '').toLowerCase() === 'og:title' && a.content) title = entities(a.content).trim();
			if (/^msapplication-tileimage$/i.test(a.name || '') && a.content) {
				const href = resolveUrl(a.content, pageUrl);
				if (href) icons.push({href, kind: 'ms', size: 0});
			}
			return;
		}
		const rel = (a.rel || '').toLowerCase();
		if (a.href && rel === 'manifest' && !manifest) manifest = resolveUrl(a.href, pageUrl);
		if (!a.href || rel.indexOf('icon') === -1 || rel.indexOf('mask-icon') !== -1) return;
		const href = resolveUrl(a.href, pageUrl);
		if (!href) return;
		const sz = /(\d+)x(\d+)/i.exec(a.sizes || '');
		icons.push({href, kind: rel.indexOf('apple-touch-icon') !== -1 ? 'apple' : 'icon', size: sz ? parseInt(sz[1], 10) : 0});
	});
	if (!title) {
		const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
		if (m) title = entities(m[1]).replace(/\s+/g, ' ').trim();
	}
	const origin = /^(https?:\/\/[^/?#]+)/i.exec(pageUrl);
	if (origin) icons.push({href: origin[1] + '/favicon.ico', kind: 'default', size: 0});
	const rank = (i: LinkIcon): number => (i.kind === 'apple' ? 0 : i.kind === 'icon' ? 1 : i.kind === 'ms' ? 2 : 3);
	// apple-touch-icon first, then link icons, then the tile image, then /favicon.ico; inside a kind the larger one first; stable
	const sorted = icons.map((x, n) => ({x, n})).sort((p, q) => rank(p.x) - rank(q.x) || q.x.size - p.x.size || p.n - q.n).map((e) => e.x);
	const seen: Record<string, boolean> = {};
	const unique = sorted.filter((i) => (seen[i.href] ? false : (seen[i.href] = true)));
	return {title: title.slice(0, 200), icons: unique.slice(0, 6), manifest};
}

/** p3d: the icons a web app manifest lists (`icons: [{src, sizes}]`), largest first; `base` is the manifest address. */
export function parseManifestIcons (json: string, base: string): LinkIcon[] {
	let data: any;
	try { data = JSON.parse(json); } catch (e) { return []; }
	const list = data && data.icons;
	if (!list || typeof list.length !== 'number') return [];
	const out: LinkIcon[] = [];
	for (let i = 0; i < list.length; i++) {
		const e = list[i];
		if (!e || typeof e.src !== 'string') continue;
		if (/maskable/i.test(String(e.purpose || '')) && !/any/i.test(String(e.purpose || ''))) continue;     // a maskable picture has a safe-zone border
		const href = resolveUrl(e.src, base);
		if (!href) continue;
		const sizes = String(e.sizes || '').split(/\s+/).map((x) => { const m = /(\d+)x(\d+)/i.exec(x); return m ? parseInt(m[1], 10) : 0; });
		out.push({href, kind: 'icon', size: Math.max.apply(null, sizes.concat([0]))});
	}
	return out.map((x, n) => ({x, n})).sort((p, q) => q.x.size - p.x.size || p.n - q.n).map((e) => e.x).slice(0, 4);
}

export type ImageKind = 'png' | 'jpeg' | 'ico' | 'gif' | 'webp' | 'svg' | 'unknown';

/** What the bytes are, from the first bytes of the base64 text. */
export function sniffBase64 (b64: string): ImageKind {
	if (b64.indexOf('iVBORw0KGgo') === 0) return 'png';
	if (b64.indexOf('/9j/') === 0) return 'jpeg';
	if (b64.indexOf('AAABAA') === 0 || b64.indexOf('AAACAA') === 0) return 'ico';
	if (b64.indexOf('R0lGOD') === 0) return 'gif';
	if (b64.indexOf('UklGR') === 0) return 'webp';
	try {
		const head = atob(b64.slice(0, 160)).replace(/^\s+/, '').toLowerCase();
		if (head.indexOf('<svg') === 0 || head.indexOf('<?xml') === 0) return 'svg';
	} catch (e) { /* not base64 */ }
	return 'unknown';
}

export const MIME: Record<ImageKind, string> = {png: 'image/png', jpeg: 'image/jpeg', ico: 'image/x-icon', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', unknown: 'application/octet-stream'};

/** `@@PAGE` output: http code, final address and the page text. */
export function parsePageOut (out: string): {code: string; url: string; html: string} {
	const i = out.indexOf(PAGE_MARK);
	if (i === -1) return {code: '', url: '', html: ''};
	const rest = out.slice(i + PAGE_MARK.length);
	const nl = rest.indexOf('\n');
	const first = (nl === -1 ? rest : rest.slice(0, nl)).trim();
	const m = /^(\S+)\s+(\S+)/.exec(first);
	return {code: m ? m[1] : first, url: m ? m[2] : '', html: nl === -1 ? '' : rest.slice(nl + 1)};
}

/** `@@ICON` output: size in bytes (0 = nothing came, -1 = too big) and the base64 text. */
export function parseIconOut (out: string): {bytes: number; b64: string} {
	const i = out.indexOf(ICON_MARK);
	if (i === -1) return {bytes: 0, b64: ''};
	const rest = out.slice(i + ICON_MARK.length);
	const nl = rest.indexOf('\n');
	const first = (nl === -1 ? rest : rest.slice(0, nl)).trim();
	if (/too big/.test(first)) return {bytes: -1, b64: ''};
	const n = parseInt(first, 10);
	return {bytes: isNaN(n) ? 0 : n, b64: (nl === -1 ? '' : rest.slice(nl + 1)).replace(/\s+/g, '')};
}

/** The "S:" lines of a script's output, joined for one row. */
export function summaryOf (out: string, max = 700): string {
	const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
	const s = lines.filter((l) => l.indexOf('S:') === 0).map((l) => l.slice(2).trim());
	const text = (s.length ? s : lines.slice(0, 4)).join(' | ');
	return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
