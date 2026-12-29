"""Generate the compact token index from Scryfall Oracle Cards (JSONL gzip)."""
import gzip
import json
from pathlib import Path
import subprocess
import sys
import time

def download(url, *args):
    time.sleep(.3)
    return json.loads(subprocess.check_output([
        'curl', '-fsSL', '--retry', '2', '-A', 'EasySideboard/1.0',
        '-H', 'Content-Type: application/json', *args, url]))

tokens, cards = {}, {}
with gzip.open(sys.argv[1]) as source:
    for line in source:
        card = json.loads(line)
        if card['layout'] in ('token', 'double_faced_token', 'emblem') or 'Token' in card['type_line']:
            tokens[card['id']] = card
        elif not card.get('digital'):
            parts = [p['id'] for p in card.get('all_parts', []) if p.get('component') == 'token']
            if parts:
                cards[card['name'].split(' // ')[0].lower()] = parts

# Related IDs sometimes point to a different printing than the Oracle snapshot.
missing = sorted({part for parts in cards.values() for part in parts} - tokens.keys())
for i in range(0, len(missing), 75):
    batch = missing[i:i+75]
    data = download('https://api.scryfall.com/cards/collection', '-d',
                    json.dumps({'identifiers': [{'id': key} for key in batch]}))
    for token in data['data']:
        tokens[token['id']] = token

catalog, lookup, indices = [], {}, {}
for name, parts in sorted(cards.items()):
    refs = []
    for part in parts:
        token = tokens[part]
        oracle = token.get('oracle_id') or part
        if oracle not in indices:
            indices[oracle] = len(catalog)
            stats = token['power']+'/'+token['toughness'] if 'power' in token else ''
            catalog.append([token['name'], stats, token['id'], token['scryfall_uri'].split('?')[0].split('/card/')[-1]])
        refs.append(indices[oracle])
    lookup[name] = sorted(set(refs))
output = json.dumps([lookup, catalog], ensure_ascii=False, separators=(',', ':'))
Path('docs/tokens.js').write_text('const [tokenLookup,tokenCatalog]='+output+';\n', encoding='utf8')
print(len(lookup), 'cards,', len(catalog), 'tokens')
