"""Extract the brand-library list (libraryBooks) from index.html into data/brands.json.

The closet page (closet/) reads data/brands.json to recommend brands. Re-run this
after adding books to libraryBooks in index.html:  python3 tools/extract_brands.py
"""
import json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
start = html.index('const libraryBooks=[')
end = html.index('];', start)
body = html[start + len('const libraryBooks=['):end]
rows = re.findall(r"\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'([^']*)'", body)

def slug(name):
    s = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    s = s.replace("’", '').replace("'", '').lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

logos = {f[:-4] for f in os.listdir(os.path.join(ROOT, 'assets', 'brand-logo')) if f.endswith('.svg')}
REGIONS = {'japanese', 'european', 'american', 'korean', 'asian'}
out, seen = [], set()
for name, tags in rows:
    name = name.replace("\\'", "'")
    if name in seen or name.startswith('#'):
        continue
    seen.add(name)
    t = tags.split()
    s = slug(name)
    out.append({
        'name': name,
        'regions': [x for x in t if x in REGIONS],
        'styles': [x for x in t if x not in REGIONS],
        'logo': f'assets/brand-logo/{s}.svg' if s in logos else None,
    })
json.dump(out, open(os.path.join(ROOT, 'data', 'brands.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'brands,', sum(1 for b in out if b['logo']), 'with logos')
