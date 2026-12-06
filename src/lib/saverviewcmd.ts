// Test 42 (was 122) (p47, 2.2.1): "Saver: what the TV's running saver sees". Test 99 on webOS 9.2.2 (fw 23.25.55) said: start call shown, our QML mounted over the stock one,
// but 0 journal lines from our QML, power stays Active, one saver process. Question: does the process that runs the TV's saver really see our bind mount (a
// separate mount namespace would hide it), and which QML files does the stock saver have (is the one we cover the one it loads)? Reads only: nothing is
// started, mounted or changed. Writes the full text to VIEW_FILE (to send) and prints a short summary. Pure strings and parser, tested in scripts/test-saverview.mjs.

export const SAVER_VIEW_FILE = '/tmp/hearth-saver-view.txt';
const DIR = '/media/developer/launcher-screensaver';
const STOCK = '/usr/palm/applications/com.webos.app.screensaver';

export const SAVER_VIEW_COMMAND = [
	`R=${SAVER_VIEW_FILE}; D=${DIR}; STOCK=${STOCK}; INIT=$(readlink /proc/1/ns/mnt 2>/dev/null); SUM=/tmp/hearth-saver-view.sum.$$; : > "$SUM"`,
	'{',
	'echo "== stock saver appinfo"',
	'tr -d "\\n" < $STOCK/appinfo.json 2>&1 | tr -s " " | cut -c1-500; echo',
	'echo "== stock saver folder"',
	'ls -l $STOCK 2>&1 | head -n 40',
	'echo "== mounts that mention the saver (in the shell\'s own view)"',
	'grep -i screensaver /proc/mounts | cut -c1-220',
	'echo "== our saver folder"',
	'ls -l $D 2>&1 | head -n 20',
	'echo "== QML files of the stock saver, and whether a mount covers them"',
	'for F in $(find $STOCK -name "*.qml" 2>/dev/null | head -n 12); do',
	'  M=$(grep -c -F " $F " /proc/mounts)',
	'  echo "qml $F covered=$M" | tee -a "$SUM"',
	'done',
	'echo "== processes whose command mentions screensaver or qml: same mount namespace as init? do their mounts show ours?"',
	'for C in /proc/[0-9]*/cmdline; do',
	'  P=${C#/proc/}; P=${P%/cmdline}',
	'  [ "$P" = "$$" ] && continue; [ "$P" = "$PPID" ] && continue',
	'  L=$(tr "\\0" " " < $C 2>/dev/null | cut -c1-150)',
	'  case "$L" in *screensaver*|*qml*|*Qml*|*QML*) ;; *) continue ;; esac',
	'  case "$L" in *hearth-saver-view*|*SAVER_VIEW*) continue ;; esac',
	'  NS=$(readlink /proc/$P/ns/mnt 2>/dev/null); if [ "$NS" = "$INIT" ]; then W=same; else W=other; fi',
	'  SEE=$(grep -c -i screensaver /proc/$P/mountinfo 2>/dev/null)',
	'  echo "pid=$P ns=$W sees_mounts=$SEE cmd=$L" | tee -a "$SUM"',
	'done',
	'} > "$R" 2>&1',
	'echo "view=$R"',
	'cat "$SUM" | cut -c1-170 | head -n 14',
	'rm -f "$SUM"',
	''
].join('\n');

export interface SaverView {
	file: string;
	/** `qml <path> covered=<n>` and `pid=...` lines, as printed */
	lines: string[];
}

export function parseSaverView (out: string): SaverView {
	const rows = out.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
	const view = rows.find((l) => l.indexOf('view=') === 0);
	return {file: view ? view.slice(5) : '', lines: rows.filter((l) => /^(qml \S+ covered=\d+|pid=\d+ ns=(same|other) sees_mounts=\d+)/.test(l)).slice(0, 14)};
}

export function saverViewText (v: SaverView): string {
	if (!v.file) return 'No answer from the TV.';
	const other = v.lines.filter((l) => /ns=other/.test(l)).length;
	const head = `Saved on the TV: ${v.file} (send that file). `;
	if (!v.lines.length) return head + 'No saver process and no stock QML file were found.';
	return head + (other ? `${other} saver process(es) run in ANOTHER mount namespace (our mount may be invisible to them). ` : 'No saver process in another mount namespace. ') + v.lines.join(' | ');
}
