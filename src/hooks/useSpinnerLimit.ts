import {useEffect, useRef} from 'preact/hooks';

/** F1: while `busy` is on, waits `ms`, then closes the spinner (`close`) and says so (`say`). The clock restarts when `busy` changes. */
export function useSpinnerLimit (busy: boolean | string, ms: number, close: () => void, say: () => void): void {
	const cb = useRef({ms, close, say});
	cb.current = {ms, close, say};
	useEffect(() => {
		if (!busy) return undefined;
		const timer = window.setTimeout(() => { cb.current.close(); cb.current.say(); }, cb.current.ms);
		return () => window.clearTimeout(timer);
	}, [busy]);
}
