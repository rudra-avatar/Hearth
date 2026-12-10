// Non-root simulation (Tests tab, test 51; first made in 2.2.1 p54d-2b, brought back in 2.3.1 p58c): while the flag is on, exec() fails like a TV
// without the Homebrew Channel service, so a rooted TV behaves as a non-rooted one (greyed root rows, web view only for downloads). The flag lives in
// localStorage, survives restarts, and is switched back by running test 51 again. No imports: apps.ts reads it on every exec().

export const NRSIM_KEY = 'hearth-sim-nonroot';

export function nrSimOn (): boolean {
	try { return localStorage.getItem(NRSIM_KEY) === '1'; } catch { return false; }
}

export function setNrSim (on: boolean): void {
	try { if (on) localStorage.setItem(NRSIM_KEY, '1'); else localStorage.removeItem(NRSIM_KEY); } catch { /* ignore */ }
}
