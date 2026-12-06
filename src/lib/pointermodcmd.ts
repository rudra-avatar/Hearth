// The pointer block MODULE was dropped (user 2026-12-06, 41st turn): its binary, script, build tool and test are gone. Only this leftover
// clean-up stays, used by Undo all, so a TV that ran the old timed trial (test builds, Tests 110-112) is given its pointer functions back
// and loses the folder, the link and the /tmp files. Safe when nothing was ever installed (one `removed` line at the end).

export const POINTER_DIR = '/media/developer/launcher-pointer';
/** Own start-up link of the old probe (it never created one in a test build). Never the key engine's 49-launcher-homekey. */
export const POINTER_LINK = '/var/lib/webosbrew/init.d/52-launcher-pointer';
export const POINTER_LOG = '/tmp/hearth-pointer.log';
const STATE = '/tmp/magic-pointer-native-';

/** Gives the original functions back (a ready module is asked to restore and has up to 10 s), then removes link, folder and /tmp files.
 *  Self-contained: works when the script is already gone. One `removed` line at the end. */
export const REMOVE_COMMAND = [
	`for d in ${STATE}*; do [ "$(cat "$d/status" 2>/dev/null)" = ready ] && touch "$d/restore"; done`,
	'n=0; while [ "$n" -lt 10 ]; do left=0; for d in ' + STATE + '*; do [ "$(cat "$d/status" 2>/dev/null)" = ready ] && left=1; done; [ "$left" -eq 0 ] && break; sleep 1; n=$((n+1)); done',
	`rm -f '${POINTER_LINK}'`,
	`rm -rf '${POINTER_DIR}' ${STATE}* /tmp/hearth-pointer-inject.log /tmp/hearth-pointer-module.log '${POINTER_LOG}'`,
	'echo removed'
].join('; ');
