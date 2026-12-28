"""Writes version.json: the update's number and a short hash of every file, so browsers fetch what changed at once. Usage: version.py <served folder> "<what is new>" """
import sys, os, json, hashlib
d, what = sys.argv[1], sys.argv[2]; p = os.path.join(d, 'version.json'); n = json.load(open(p))['n'] if os.path.exists(p) else 1; f = {}
for r, _, F in os.walk(d):
    for x in F:
        q = os.path.relpath(os.path.join(r, x), d).replace(os.sep, '/')
        if x.endswith(('.js', '.json', '.webp', '.mp3')) and q != 'version.json': f[q] = hashlib.sha1(open(os.path.join(r, x), 'rb').read()).hexdigest()[:8]
import re; shell = int(re.search(r'SHELL = (\d+)', open(os.path.join(d, 'index.html')).read()).group(1))
json.dump(dict(n=n + 1, shell=shell, what=what, f=dict(sorted(f.items()))), open(p, 'w'), separators=(',', ':')); print('update', n + 1, len(f), 'files')
