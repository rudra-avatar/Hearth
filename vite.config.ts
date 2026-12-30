import {defineConfig, type Plugin} from 'vite';
import preact from '@preact/preset-vite';
import {readFileSync} from 'node:fs';
import {dirname, relative, resolve} from 'node:path';

// This fork targets Chrome 53 (webOS 4.x TVs; webOS 6 runs Chrome 79 and newer, which runs it too).
// Two things matter for these engines:
//  1. Module scripts (`<script type="module">`) are refused when loaded from file://
//     because the sandbox serves them with no MIME type, so the bundle must be a
//     classic script.
//  2. Newer syntax (`?.`, `??`, object spread, optional `catch`) is a SyntaxError, so
//     everything (dependencies included) is compiled down to the chrome53 target.
const BROWSER_TARGET = 'chrome53';

// HEARTH_LEGACY=1 builds the bundle for Chromium 38 (webOS 3.x) into dist-legacy/; scripts/legacy.mjs turns it into
// dist/assets/app.legacy.js (ES5 plus polyfills). The page picks the bundle at start (see `classicScriptTag`).
const LEGACY = !!((globalThis as unknown as {process?: {env: Record<string, string | undefined>}}).process || {env: {}}).env.HEARTH_LEGACY;

/** Drops global.css?raw on non-legacy builds (already loaded via <link>) and emits ?rawurl text assets into assets/raw/
 *  so shell scripts, QML and guides are read on demand instead of parsed inside app.js on every cold boot. */
function externalRawAssets (): Plugin {
	const ROOT = process.cwd();
	let isBuild = true;
	return {
		name: 'external-raw-assets',
		enforce: 'pre',
		configResolved (cfg) { isBuild = cfg.command === 'build'; },
		resolveId (source, importer) {
			if (!LEGACY && /(^|\/)global\.css\?raw$/.test(source)) return '\0empty-raw-css.js';
			if (source.endsWith('?rawurl') && importer) {
				const abs = resolve(dirname(importer), source.slice(0, -7));
				return '\0rawurl:' + abs + '.js';
			}
			return null;
		},
		load (id) {
			if (id === '\0empty-raw-css.js') return 'export default "";';
			if (id.startsWith('\0rawurl:')) {
				const abs = id.slice('\0rawurl:'.length, -3);
				if (!isBuild) return `export default ${JSON.stringify('/@fs/' + abs.replace(/\\/g, '/'))};`;
				const rel = relative(ROOT, abs).replace(/\\/g, '/').replace(/^(src|docs)\//, '');
				const flat = rel.replace(/\//g, '-');
				const fileName = 'assets/raw/' + flat;
				const source = readFileSync(abs, 'utf8').replace(/\r\n?/g, '\n');
				this.emitFile({type: 'asset', fileName, source});
				return `export default ${JSON.stringify('./' + fileName)};`;
			}
			return null;
		}
	};
}

/** Replaces Vite's module entry tag with a classic loader script that picks the bundle (see below). */
function classicScriptTag (): Plugin {
	return {
		name: 'classic-script-tag',
		enforce: 'post',
		transformIndexHtml (html) {
			// The script tag moves to the end of the body, as a small loader: browsers with custom properties (Chrome 49 and
			// newer, everything from webOS 4 on) get app.js, older ones (webOS 3.x) the ES5 bundle app.legacy.js.
			let entry = './assets/app.js';
			html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>\s*/g, (_all, src: string) => { entry = src; return ''; });
			const legacy = entry.replace(/app\.js$/, 'app.legacy.js');
			const loader = `<script>document.write('<script src="' + (window.CSS && CSS.supports && CSS.supports('--a', '0') ? '${entry}' : '${legacy}') + '"><\\/script>');</script>`;
			return html
				.replace('</body>', loader + '</body>')
				.replace(/<link rel="stylesheet" crossorigin href="/g, '<link rel="stylesheet" href="');
		}
	};
}

// HEARTH_WEATHER=0 builds without the weather widget (the code is removed from the bundle).
const env = (globalThis as unknown as {process?: {env: Record<string, string | undefined>}}).process;
const WEATHER = !(env && env.env.HEARTH_WEATHER === '0');

export default defineConfig({
	define: {__LEGACY__: JSON.stringify(LEGACY), __WEATHER__: JSON.stringify(WEATHER), __NOROOT__: JSON.stringify(!!(env && env.env.HEARTH_NOROOT === '1')), __PROBE__: JSON.stringify(!!(env && env.env.HEARTH_PROBE === '1'))},
	base: './',            // the app is loaded from a local file path on the TV
	plugins: [externalRawAssets(), preact(), classicScriptTag()],
	build: {
		target: LEGACY ? 'es2015' : BROWSER_TARGET,
		outDir: LEGACY ? 'dist-legacy' : 'dist',
		copyPublicDir: !LEGACY,
		modulePreload: false,
		cssTarget: BROWSER_TARGET,
		rollupOptions: {
			output: {
				format: 'iife',
				inlineDynamicImports: true,
				entryFileNames: 'assets/app.js',
				assetFileNames: 'assets/[name][extname]'
			}
		}
	}
});
