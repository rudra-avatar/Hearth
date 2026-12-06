// The Input Hook FORK was removed (user 2026-12-06, 41st turn): it only served the dropped pointer block. Its library, patch, build tool, Tests 119-121 and
// test script are gone. Only this leftover clean-up stays, used by Undo all, so a TV that ran a test build with the fork gets the original library back
// and the flag file removed (the original is kept as `libinputhookpp.so.orig` by the old arm step). Last line: result=restored|clean|noorig|failed.

export const APP_HOOK_DIR = '/media/developer/apps/usr/palm/applications/tld.my.customlauncher/homehook';
export const FORK_FLAG = '/media/developer/launcher-homekey/pointerblock';

const VARS = `D=${APP_HOOK_DIR}; L=$D/libinputhookpp.so; O=$L.orig; K=$D/libinputhookpp-fork.so; T=$L.new; F=${FORK_FLAG}`;

/** Restores the original library and removes the flag (what Undo all runs). */
export const REVERT_COMMAND = [
	VARS,
	'rm -f "$F" "$T"',
	'if [ -f "$O" ]; then',
	'  if cp "$O" "$T" && chmod 755 "$T" && mv -f "$T" "$L"; then rm -f "$O"; echo result=restored; else rm -f "$T"; echo result=failed; fi',
	'elif [ -f "$K" ] && [ -f "$L" ] && cmp -s "$K" "$L"; then echo result=noorig',
	'else echo result=clean',
	'fi',
	''
].join('\n');
