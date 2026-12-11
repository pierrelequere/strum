"""Extrait titres et artistes des n°1 à 3 du Billboard Hot 100 (faits seulement) vers un JSON compact."""
import csv, json, sys
src, out = sys.argv[1], sys.argv[2]
best = {}
with open(src, newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f):
        try:
            peak = int(r.get('peak_pos') or r.get('current_week') or 999)
        except ValueError:
            continue
        title = (r.get('title') or '').strip(); artist = (r.get('performer') or '').strip()
        if not title or not artist: continue
        key = (title.lower(), artist.lower())
        year = (r.get('chart_week') or '')[:4]
        if peak <= 3:
            prev = best.get(key)
            if not prev or year < prev[2]:
                best[key] = (title, artist, year)
rows = sorted(best.values(), key=lambda x: (x[2], x[1].lower(), x[0].lower()))
json.dump([[t, a, int(y) if y.isdigit() else 0] for t, a, y in rows], open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'chansons', rows[0], rows[-1])
