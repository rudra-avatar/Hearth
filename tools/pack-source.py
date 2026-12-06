#!/usr/bin/env python3
"""Packs the project folder into several PLAIN zip files of at most 20 MB each (user rule, AGENT.md 2026-12-05 (12)).
Each part is an ordinary zip: double-click / `unzip` works on its own, no joining. The user extracts ALL parts into the SAME folder
(the folder becomes `launcher`, with `Project Progress/` inside). Usage (from the project root):
    python3 tools/pack-source.py <outdir> <name>      e.g.  python3 tools/pack-source.py /home/claude/work/out hearth-2_2_1-source_p54m-b
gives <name>.zip when everything fits under the limit, else <name>-part1of3.zip, <name>-part2of3.zip ... (each <= LIMIT bytes) and verifies by unpacking into a temp folder and comparing every file.
Skips node_modules, dist, build, .git, *.ipk. Exit 1 when a file is too big alone or the check fails."""
import os, sys, zipfile, tempfile, hashlib, shutil
LIMIT = 20_700_000          # estimate limit per part; the real limit is 20 MiB = 20_971_520 bytes (user 2026-12-05 (17): "20 MB" read as 20 MiB, so the source fits in TWO files)
HARD = 20 * 1024 * 1024
SKIP_DIRS = {'node_modules', 'dist', 'build', '.git'}
root = os.getcwd()
outdir, name = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
files = []
for d, dirs, names in os.walk(root):
    dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
    for n in sorted(names):
        if n.endswith('.ipk'): continue
        files.append(os.path.relpath(os.path.join(d, n), root))
def csize(rel):
    import zlib
    data = open(os.path.join(root, rel), 'rb').read()
    return len(zlib.compress(data, 9)) + 200 + 2 * len(rel)
sized = [(csize(f), f) for f in files]
if any(s > LIMIT for s, _ in sized):
    print('a single file is bigger than the limit:', [f for s, f in sized if s > LIMIT]); sys.exit(1)
bins = []          # first-fit decreasing
for s, f in sorted(sized, reverse=True):
    for b in bins:
        if b[0] + s <= LIMIT: b[0] += s; b[1].append(f); break
    else: bins.append([s, [f]])
total = len(bins)
paths = []
for i, (s, fl) in enumerate(bins, 1):
    p = os.path.join(outdir, f'{name}.zip' if total == 1 else f'{name}-part{i}of{total}.zip')   # user 2026-12-05 (16): everything under the limit = ONE file, else as many parts as needed
    with zipfile.ZipFile(p, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in sorted(fl): z.write(os.path.join(root, f), f)
    if os.path.getsize(p) > HARD: print('part too big', p, os.path.getsize(p)); sys.exit(1)
    paths.append(p)
tmp = tempfile.mkdtemp()
for p in paths:
    with zipfile.ZipFile(p) as z:
        if z.testzip(): print('bad zip', p); sys.exit(1)
        z.extractall(tmp)
h = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
bad = [f for f in files if not os.path.exists(os.path.join(tmp, f)) or h(os.path.join(tmp, f)) != h(os.path.join(root, f))]
extra = sum(len(n) for _, _, n in os.walk(tmp)) - len(files)
shutil.rmtree(tmp)
for p in paths: print(os.path.getsize(p), p)
print('files', len(files), 'missing/different', len(bad), 'extra', extra)
sys.exit(1 if bad or extra else 0)
