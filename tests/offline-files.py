#!/usr/bin/env python3
"""The home-screen app's update list (sw.js) against the files in this repository.
  python3 tests/offline-files.py        check it: one wrong line and no phone can ever finish the update (this happened in v169)
  python3 tests/offline-files.py fix    rewrite the hashes and VERSION from the files here. Run it last, before every commit
"""
import hashlib, json, os, re, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sp = os.path.join(root, 'sw.js'); sw = open(sp).read()
m = re.search(r'const FILES = (\{.*?\});', sw, re.S); F = json.loads(m.group(1)); ver = re.search(r"const VERSION = '(\w+)'", sw).group(1)
real = {}
for p in F:
    q = os.path.join(root, 'index.html' if p == './' else p)
    real[p] = hashlib.sha256(open(q, 'rb').read()).hexdigest()[:16] if os.path.isfile(q) else None
html = open(os.path.join(root, 'index.html')).read()
used = re.findall(r'<script src="([^":]+)"', html) + re.findall(r'<link rel="stylesheet" href="([^":]+)"', html)
want = hashlib.sha256(json.dumps(real, sort_keys=True).encode()).hexdigest()[:12]
if sys.argv[1:] == ['fix']:
    assert all(real.values()) and not [f for f in used if f not in F], 'a file is missing from the list or the repository: run the build first'
    sw = sw.replace(m.group(0), 'const FILES = ' + json.dumps(real, indent=0) + ';').replace("const VERSION = '%s'" % ver, "const VERSION = '%s'" % want)
    open(sp, 'w').write(sw); print('fixed', sum(F[p] != real[p] for p in F), 'hashes, version', want); sys.exit()
bad = ['%s: %s' % (p, 'not in the repository' if real[p] is None else 'wrong hash') for p in F if F[p] != real[p]] + ['%s: in index.html, not in the list' % f for f in used if f not in F]
if ver != want: bad.append('VERSION does not belong to these files')
print('\n'.join(bad) or 'offline files: ok, %d files, version %s' % (len(F), ver)); sys.exit(1 if bad else 0)
