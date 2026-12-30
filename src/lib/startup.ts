// Start-up order (P52, 2.3.5): the Home button work (lib/earlystart.ts, and the helper check at 5 s in app.tsx) comes first.
// Background tasks then run one at a time, lowest priority number first, with a pause between them. Key presses never stop
// them, and a hidden page does not either (no animation frames here: they stop while the page is hidden).

export const TIER2_MS = 20000;   // used with startDelay (counted from the page start)
export const TIER3_MS = 30000;

export function pageAge (): number {
	return typeof performance !== 'undefined' && performance.now ? Math.round(performance.now()) : 1e9;
}

/** Milliseconds to wait before running a task that should not start before `target` ms after the page start, but never less than `floor`. */
export function startDelay (target: number, floor: number = 0): number {
	return Math.max(floor, target - pageAge());
}

// ---------- v2.3.4 smart sequential boot queue (never stops on keypress!) ----------

const INTER_TASK_MS = 650;

interface QueuedTask {
	name: string;
	priority: number;
	run: () => Promise<unknown> | void;
	cancelled: () => boolean;
}

const queue: QueuedTask[] = [];
let pumping = false;
let pumpTimer = 0;

function schedulePump (ms: number): void {
	if (pumpTimer) return;
	pumpTimer = window.setTimeout(() => { pumpTimer = 0; pump(); }, ms);
}

function pump (): void {
	if (pumping || !queue.length) return;
	queue.sort((a, b) => a.priority - b.priority);
	const task = queue.shift()!;
	if (task.cancelled()) {
		schedulePump(0);
		return;
	}
	pumping = true;
	let p: Promise<unknown>;
	try {
		const res = task.run();
		p = res && typeof (res as Promise<unknown>).then === 'function' ? (res as Promise<unknown>) : Promise.resolve();
	} catch {
		p = Promise.resolve();
	}
	const done = () => {
		pumping = false;
		if (queue.length) schedulePump(INTER_TASK_MS);
	};
	p.then(done, done);
}

/** Enqueue a background startup task to run sequentially in ascending priority order, paced for smooth CPU use. */
export function enqueueBootTask (
	name: string,
	priority: number,
	run: () => Promise<unknown> | void,
	minDelayMs: number = 0,
	cancelled: () => boolean = () => false
): () => void {
	let off = false;
	const cancel = () => { off = true; };
	const push = () => {
		if (off || cancelled()) return;
		queue.push({name, priority, run, cancelled: () => off || cancelled()});
		if (!pumping) schedulePump(80);
	};
	if (minDelayMs > 0) {
		const t = window.setTimeout(push, minDelayMs);
		return () => { off = true; window.clearTimeout(t); };
	}
	push();
	return cancel;
}
