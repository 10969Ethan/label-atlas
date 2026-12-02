"""Extract the brand-library list (libraryBooks) from index.html into data/brands.json.

The closet page (closet/) reads data/brands.json to recommend brands. Re-run this
after adding books to libraryBooks in index.html:  python3 tools/extract_brands.py
"""
import json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
start = html.index('const libraryBooks=[')
end = html.index('\n].map(', start)
body = html[start + len('const libraryBooks=['):end]
rows = re.findall(r"\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'([^']*)'", body)

def slug(name):
    s = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    s = s.replace("’", '').replace("'", '').lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

# Books tagged 'taiwan' (or listed in the "also sold in Taiwan" line) get taiwan: true.
m = re.search(r"also sold in Taiwan stores or outlets\.\n\[(.*?)\]\.forEach", html)
tw_extra = {x.replace("\\'", "'") for x in re.findall(r"'((?:[^'\\]|\\.)*)'", m.group(1))} if m else set()
profiles = {}
pf = os.path.join(ROOT, 'data', 'brand-profiles.json')
if os.path.exists(pf):
    profiles = {b['name']: b for b in json.load(open(pf, encoding='utf-8'))['brands']}

extra = {}
m2 = re.search(r"Object\.entries\((\{.*?\})\)\.forEach\(\(\[tag,names\]\)", html)
if m2:
    for tag, names in json.loads(m2.group(1)).items():
        for n in names: extra.setdefault(n, []).append(tag)
logos = {f[:-4] for f in os.listdir(os.path.join(ROOT, 'assets', 'brand-logo')) if f.endswith('.svg')}
REGIONS = {'japanese', 'european', 'american', 'korean', 'asian'}
out, seen = [], set()
TAGS = {'japanese','european','american','korean','asian','avant','street','essential','luxury','outdoor','select','taiwan','hype','fast','designer'}
PRICES = json.load(open(os.path.join(ROOT, 'data', 'brand-prices.json'), encoding='utf-8'))
for name, tags in rows:
    if not tags or not set(tags.split()) <= TAGS:
        continue  # alias arrays like ['極優','ジーユー'] are not books
    name = name.replace("\\'", "'")
    if name in seen or name.startswith('#'):
        continue
    seen.add(name)
    t = tags.split() + [x for x in extra.get(name, []) if x not in tags.split()]
    s = slug(name)
    row = {
        'name': name,
        'regions': [x for x in t if x in REGIONS],
        'styles': [x for x in t if x not in REGIONS and x != 'taiwan'],
        'logo': f'assets/brand-logo/{s}.svg' if s in logos else None,
    }
    if name in PRICES:
        row['price'] = PRICES[name]
    if 'taiwan' in t or name in tw_extra:
        row['taiwan'] = True
    if name in profiles and profiles[name].get('zh'):
        row['zh'] = profiles[name]['zh']
    out.append(row)
json.dump(out, open(os.path.join(ROOT, 'data', 'brands.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'brands,', sum(1 for b in out if b['logo']), 'with logos,', sum(1 for b in out if b.get('taiwan')), 'sold in Taiwan')
