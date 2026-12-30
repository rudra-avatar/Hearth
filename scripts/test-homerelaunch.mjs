// 2.2.1 audit (user 2026-12-06): only a Home key the page saw may restart the highlight (`setHomeResets` in the relaunch handler);
// the "pressed twice" guess (`twice`) may leave a screen but must never restart the highlight. Source check; the behaviour itself is
// sim-browser S1, S2, S4, S11.   Run: node scripts/test-homerelaunch.mjs
import {readFileSync} from 'fs';
const src = readFileSync(new URL('../src/app.tsx', import.meta.url), 'utf8');
const a = src.indexOf('const onRelaunch = ');
const b = src.indexOf("document.addEventListener('webOSRelaunch', onRelaunch)");
let n = 0; let bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL: ' + m); } };
ok(a > 0 && b > a, 'relaunch handler found');
const body = src.slice(a, b);
const lines = body.split('\n');
const resets = lines.filter((l) => l.includes('setHomeResets(') && !l.trim().startsWith('//'));
ok(resets.length === 1, 'exactly one setHomeResets call in the relaunch handler (found ' + resets.length + ')');
ok(resets.every((l) => /inFront && homeKey\b/.test(l) && !/twice/.test(l)), 'that call is gated on a seen Home key (inFront && homeKey), never on `twice`');
ok(/const homePress = inFront && screenRef\.current !== 'home' && \(homeKey \|\| twice\)/.test(body), 'leaving a screen still accepts key or twice (p33e)');
ok(/home: relaunch while in front, highlight kept/.test(body), 'the "highlight kept" log line exists');
ok(resets.every((l) => /!sameKey/.test(l)), '2.3.5 P3: one restart per Home key press (a second relaunch must not move back)');
ok(/RETURN_PRESS_MS\) \{ usedHomeKey\.current/.test(body), 'F2: the press that brought Hearth back is not counted again');
console.log(bad ? `test-homerelaunch: ${bad} of ${n} FAILED` : `test-homerelaunch: ${n} ok`);
process.exit(bad ? 1 : 0);
