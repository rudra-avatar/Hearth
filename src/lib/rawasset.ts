// On-demand loader for text assets (shell scripts, QML, theme guide) emitted into assets/raw/ instead of
// being inlined into app.js. Works over file:// (webOS TV) and http:// (desktop dev/sim) via XHR.

const cache: Record<string, string> = {};

/** Reads a text asset once and returns it with LF line endings. */
export function loadRaw (relPath: string): Promise<string> {
	if (cache[relPath] !== undefined) return Promise.resolve(cache[relPath]);
	return new Promise((resolve, reject) => {
		const req = new XMLHttpRequest();
		req.open('GET', relPath);
		req.onerror = () => reject(new Error(`failed to read ${relPath}`));
		req.onload = () => {
			if (req.status && req.status !== 200) {
				reject(new Error(`failed to read ${relPath}: ${req.status}`));
				return;
			}
			const text = String(req.responseText || '').replace(/\r\n?/g, '\n');
			if (!text) {
				reject(new Error(`empty asset ${relPath}`));
				return;
			}
			cache[relPath] = text;
			resolve(text);
		};
		req.send();
	});
}
