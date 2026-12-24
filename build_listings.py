"""Build listings.json from the calendar's data files.
Usage: python3 build_listings.py shows.json meta.json"""
import json, re, sys
from pathlib import Path

KEEP = ['id', 'date', 'time', 'title', 'lineup', 'venue', 'genre', 'kind', 'status', 'url', 'onsale', 'first_seen', 'baseline']
shows = json.load(open(sys.argv[1], encoding='utf-8'))
meta = json.load(open(sys.argv[2], encoding='utf-8'))
out = Path(__file__).with_name('listings.json')

ids = [s['id'] for s in shows]
assert shows and len(ids) == len(set(ids)), 'no shows, or duplicate ids'
for s in shows:
    assert re.fullmatch(r"[^\s<>=+@'\"]{1,160}", s['id']), 'bad id: ' + s['id']
    assert re.fullmatch(r'\d{4}-\d\d-\d\d', s['date']), 'bad date: ' + s['id']
if out.exists():
    old = len(json.load(open(out, encoding='utf-8'))['shows'])
    assert len(shows) >= old * 0.7, f'only {len(shows)} shows, was {old}: check before saving'

rows = ',\n'.join(json.dumps({k: s.get(k, '') for k in KEEP}, ensure_ascii=False) for s in shows)
text = '{"updated":%s,"note":%s,"shows":[\n%s\n]}\n' % (
    json.dumps(meta['updated']), json.dumps(meta.get('note', ''), ensure_ascii=False), rows)
json.loads(text)
out.write_text(text, encoding='utf-8')
print(len(shows), 'shows written')
