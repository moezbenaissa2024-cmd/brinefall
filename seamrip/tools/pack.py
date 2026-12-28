"""Packs each mesh binary and its header into one JSON file, so everything the site serves is text or an image."""
import json, base64, glob, os
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'seamrip', 'assets')
for f in glob.glob(d + '/*.bin'):
    j = f[:-4] + '.json'; m = json.load(open(j)); m['b64'] = base64.b64encode(open(f, 'rb').read()).decode(); json.dump(m, open(j, 'w'), separators=(',', ':')); os.remove(f)
