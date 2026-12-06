// Test 33 (was 99) (p13, 2.2.1): "Saver report". Issue: webOS 9.2.2, the Hearth screen saver is started ("Starting the screen saver...") but nothing is ever shown.
// One command, rooted TV: it collects what the TV says about itself, runs the saver script's own `diagnose`, starts the saver (the script's `show`, the same call as
// the *Show screen saver* row), then looks at the TV 2, 5, 9 and 14 s later (power state, app in front, saver / QML processes) and ends with the journal lines of
// our QML (`hearth-saver`) and any Qt/QML error. Everything goes to REPORT_FILE (to send); the output ends with `key=value` summary lines. Changes nothing
// (starting the saver is the only action; any key ends it). Pure string building and parsing, tested in scripts/test-probesaverreport.mjs.

export const SAVER_REPORT_FILE = '/tmp/hearth-saver-report.txt';
const DIR = '/media/developer/launcher-screensaver';
const STOCK = '/usr/palm/applications/com.webos.app.screensaver';
const SQ = String.fromCharCode(39);
const q = (s: string): string => SQ + s + SQ;

/** Seconds between the samples after the saver was started (2, 5, 9, 14 s after it). */
export const REPORT_WAITS = [2, 3, 4, 5];

export const REPORT_COMMAND = [
	`R=${SAVER_REPORT_FILE}; D=${DIR}; S=$D/screensaver.sh; J=/tmp/hearth-saver-journal.tmp`,
	`pst () { luna-send -n 1 luna://com.webos.service.tvpower/power/getPowerState ${q('{}')} 2>/dev/null | tr -d ${q('\\n')} | sed -n ${q('s/.*"state"[^"]*"\\([^"]*\\)".*/\\1/p')} | head -n 1; }`,
	`fga () { luna-send -n 1 luna://com.webos.service.applicationManager/getForegroundAppInfo ${q('{}')} 2>/dev/null | tr -d ${q('\\n')} | sed -n ${q('s/.*"appId"[^"]*"\\([^"]*\\)".*/\\1/p')} | head -n 1; }`,
	`sproc () { (ps -ef 2>/dev/null || ps 2>/dev/null) | grep -i -E ${q('screensaver|qml')} | grep -v grep | cut -c1-170; }`,
	'SH=none; PWR=; FG=; NP=0; HS=0; ERR=0',
	'{',
	'echo "== Hearth saver report $(date ' + q('+%Y-%m-%d %H:%M:%S') + ')"',
	'echo "== system"',
	`echo "os_info: $(tr -d ${q('\\n')} < /var/run/nyx/os_info.json 2>/dev/null | tr -s ${q(' ')} | cut -c1-500)"`,
	`echo "device_info: $(tr -d ${q('\\n')} < /var/run/nyx/device_info.json 2>/dev/null | tr -s ${q(' ')} | cut -c1-500)"`,
	'echo "kernel: $(uname -a 2>&1 | cut -c1-200)"',
	`echo "qt libs: $(ls /usr/lib 2>/dev/null | grep -i -E ${q('^libQt5(Core|Quick|Multimedia)[.]so[.]5$')} | tr ${q('\\n')} ${q(' ')})"`,
	'if [ ! -f "$S" ]; then',
	'  echo "== the Hearth screen saver is not installed on this TV"',
	'else',
	'  echo "== saver diagnose (the saver script\'s own report)"',
	'  sh "$S" diagnose 2>&1',
	'  echo "== files in the saver folder"',
	'  ls -l "$D" 2>&1',
	'  echo "== before: power $(pst), in front $(fga)"',
	'  SH=$(sh "$S" show 2>&1 | tail -n 1)',
	'  echo "== show: $SH"',
	`  for w in ${REPORT_WAITS.join(' ')}; do`,
	'    sleep $w',
	'    P=$(pst); FG=$(fga); PWR="$PWR [$P]"',
	'    echo "== after: power $P, in front $FG"',
	'    sproc',
	'  done',
	'  NP=$(sproc | wc -l)',
	'  if command -v journalctl >/dev/null 2>&1; then',
	'    journalctl -b -n 6000 --no-pager > "$J" 2>/dev/null',
	'  else',
	'    cat /var/log/messages > "$J" 2>/dev/null || : > "$J"',
	'    echo "== no journalctl on this TV: /var/log/messages used"',
	'  fi',
	'  HS=$(grep -c hearth-saver "$J")',
	'  ERR=$(grep -i -E qml\\|qt "$J" | grep -c -i -E error\\|warn\\|fail\\|cannot\\|unavailable\\|module)',
	'  echo "== journal: lines of our saver (hearth-saver) and of the TV\'s screen saver"',
	'  grep -i -E hearth-saver\\|screensaver "$J" | tail -n 60 | cut -c1-240',
	'  echo "== journal: Qt / QML errors"',
	'  grep -i -E qml\\|qt "$J" | grep -i -E error\\|warn\\|fail\\|cannot\\|unavailable\\|module | tail -n 30 | cut -c1-240',
	'  rm -f "$J"',
	'fi',
	'} > "$R" 2>&1',
	'echo "report=$R"',
	'echo "shown=$SH"',
	'echo "mounted=$(grep -c -i screensaver /proc/mounts)"',
	`echo "stock=$(sed -n ${q('s/.*"type"[^"]*"\\([^"]*\\)".*/\\1/p')} ${STOCK}/appinfo.json 2>/dev/null | head -n 1)"`,
	'echo "power=$PWR"',
	'echo "front=$FG"',
	'echo "procs=$NP"',
	'echo "ours=$HS"',
	'echo "errors=$ERR"',
	''
].join('\n');

export interface SaverReport {
	file: string;
	/** `shown`, `failed`, `files-missing` or `none` (not installed) */
	shown: string;
	mounted: number;
	stock: string;
	power: string;
	front: string;
	procs: number;
	/** journal lines written by our QML (`hearth-saver`) */
	ours: number;
	errors: number;
}

const val = (out: string, key: string): string => {
	const m = new RegExp(`(?:^|\\n)${key}=([^\\n]*)`).exec(out.replace(/\r\n?/g, '\n'));
	return m ? m[1].trim() : '';
};
const num = (s: string): number => (/^[0-9]+$/.test(s) ? parseInt(s, 10) : 0);

export function parseSaverReport (out: string): SaverReport {
	return {file: val(out, 'report'), shown: val(out, 'shown') || 'none', mounted: num(val(out, 'mounted')), stock: val(out, 'stock'), power: val(out, 'power'), front: val(out, 'front'), procs: num(val(out, 'procs')), ours: num(val(out, 'ours')), errors: num(val(out, 'errors'))};
}

export function saverReportText (r: SaverReport): string {
	if (!r.file) return 'No answer from the TV.';
	if (r.shown === 'none') return `The Hearth screen saver is not installed on this TV: switch it on first (System tab). Report: ${r.file}`;
	return `Report saved on the TV: ${r.file} (send that file). Start call: ${r.shown}. TV's own saver app: type ${r.stock || '?'}; our file mounted over it: ${r.mounted ? 'yes' : 'NO'}. `
		+ `Power state 2/5/9/14 s after: ${r.power.trim() || '?'}. In front: ${r.front || '?'}. Saver processes: ${r.procs}. Lines from our QML in the journal: ${r.ours}; Qt/QML error lines: ${r.errors}.`;
}
