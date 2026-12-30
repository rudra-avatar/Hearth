// 2.3.5 P5b (#86): BusyBox 1.24.1 (webOS 4.10) only knows `timeout -t SECS PROG`; `timeout SECS PROG` there runs nothing
// ("can't execute '120'"). Newer BusyBox and coreutils refuse -t. So the form is asked of the TV at run time.
// The probe's output is discarded: the old `timeout` leaves a watcher that would keep a captured output open.

/** Sets `$TMO` to the form this TV takes: use it as `$TMO 5 ls`. Always succeeds. */
export const TIMEOUT_PICK_SH = 'if timeout -t 1 true >/dev/null 2>&1; then TMO="timeout -t"; else TMO=timeout; fi';

/** Sets `$TO` to a ready `timeout` prefix of this many seconds, or to nothing on a TV without `timeout`. */
export function timeoutPrefixSh (seconds: number): string {
	return `TO=""; command -v timeout >/dev/null 2>&1 && { ${TIMEOUT_PICK_SH}; TO="$TMO ${seconds}"; }`;
}
