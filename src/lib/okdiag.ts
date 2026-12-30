// 2.3.5 P3: what the remote sends while OK is held, shown on the Debug tab's Hold OK page (a reporter without SSH photographs it).
// Listens only while that tab is open: nothing runs or is added anywhere else.

export const OK_DIAG_ROWS = 16;
const ARROWS = [37, 38, 39, 40];

/** Calls `onChange` with the latest lines. Times are ms since the first event of the same press. Returns the stop function. */
export function startOkDiag (onChange: (lines: string[]) => void): () => void {
	const lines: string[] = [];
	let start = 0;
	let last = 0;
	let repeats = 0;
	const add = (text: string) => {
		const now = Date.now();
		if (!start || now - last > 1500) start = now;          // a pause: the next event starts a new press
		last = now;
		lines.push(`${now === start ? '-- new press: ' : '+' + (now - start) + ' ms '}${text}`);
		while (lines.length > OK_DIAG_ROWS) lines.shift();
		onChange(lines.slice());
	};
	const onKey = (e: KeyboardEvent) => {
		if (ARROWS.indexOf(e.keyCode) >= 0) return;              // ↑ ↓ change the page
		if (e.type === 'keydown' && e.repeat) { repeats++; last = Date.now(); return; }
		add(`${e.type} code ${e.keyCode}${e.type === 'keyup' && repeats ? ` (${repeats} repeats before)` : ''}`);
		if (e.type === 'keyup') repeats = 0;
	};
	const onMouse = (e: MouseEvent) => add(`${e.type} button ${e.button}`);
	const onCursor = (e: Event) => {
		const detail = (e as CustomEvent).detail;
		add(`pointer ${detail && detail.visibility ? 'shown' : 'hidden'}`);
	};
	const keys = ['keydown', 'keyup'] as const;
	const mouse = ['mousedown', 'mouseup', 'click', 'contextmenu'] as const;
	keys.forEach((n) => window.addEventListener(n, onKey, true));
	mouse.forEach((n) => window.addEventListener(n, onMouse, true));
	document.addEventListener('cursorStateChange', onCursor);
	return () => {
		keys.forEach((n) => window.removeEventListener(n, onKey, true));
		mouse.forEach((n) => window.removeEventListener(n, onMouse, true));
		document.removeEventListener('cursorStateChange', onCursor);
	};
}
