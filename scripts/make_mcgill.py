"""Grilles d'accords du McGill Billboard Project (licence CC0) -> public/accords-billboard.json.

Source : https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset)/
Burgoyne, Wild et Fujinaga, « An Expert Ground Truth Set for Audio Chord Recognition and Music Analysis », ISMIR 2011.
Usage : python3 scripts/make_mcgill.py <dossier billboard-2.0-salami_chords> <billboard-2.0-index.csv>
Seuls les accords et la structure sont gardés (pas de paroles : le jeu de données n'en contient pas).
"""
import csv, json, os, re, statistics, sys, unicodedata

src, index_csv = sys.argv[1], sys.argv[2]
years = {}
with open(index_csv, newline='', encoding='utf-8') as f:
    for row in csv.DictReader(f):
        if row['chart_date']:
            years[row['id'].zfill(4)] = int(row['chart_date'][:4])

QUAL = {
    'maj': '', 'min': 'm', '7': '7', 'min7': 'm7', 'maj7': 'maj7', '5': '', '1': '', 'maj(9)': 'add9', 'sus4': 'sus4',
    'maj6': '6', 'sus4(b7,9)': '7sus4', 'sus4(b7)': '7sus4', 'min9': 'm7', '7(#9)': '7', 'maj9': 'maj7', '9': '9',
    '11': '7', '13': '7', 'sus2': 'sus2', '5(b7)': '7', 'dim': 'dim', 'min6': 'm6', 'min11': 'm7', 'maj6(9)': '6',
    'hdim7': 'm7b5', 'sus4(9)': 'sus4', '7(b9)': '7', 'min(9)': 'm', 'aug(b7)': '7', 'min7(11)': 'm7', 'min(11)': 'm',
    'maj13': 'maj7', 'maj(11)': '', 'sus4(b7,9,13)': '7sus4', 'min(b13)': 'm', 'dim7': 'dim7', '7(#11)': '7', 'aug': 'aug',
    'sus2(b7)': '7', 'minmaj7': 'm',
}
ENHARM = {'Cb': 'B', 'Fb': 'E', 'E#': 'F', 'B#': 'C'}
LABELS = {
    'intro': 'Intro', 'verse': 'Couplet', 'chorus': 'Refrain', 'refrain': 'Refrain', 'bridge': 'Pont',
    'pre-chorus': 'Pré-refrain', 'prechorus': 'Pré-refrain', 'pre-verse': 'Pré-couplet', 'solo': 'Solo',
    'instrumental': 'Instrumental', 'interlude': 'Interlude', 'outro': 'Fin', 'coda': 'Coda', 'fadeout': 'Fin',
    'fade-out': 'Fin', 'theme': 'Thème', 'transition': 'Transition', 'trans': 'Transition', 'vamp': 'Vamp',
    'main theme': 'Thème', 'ending': 'Fin', 'head': 'Thème', 'break': 'Break', 'post-chorus': 'Après le refrain',
}

def chord(tok):
    if tok in ('N', 'X', '&pause', '*'):
        return None
    tok = tok.split('/')[0]
    if ':' not in tok:
        return None
    root, q = tok.split(':', 1)
    root = ENHARM.get(root, root)
    if not re.fullmatch(r'[A-G][b#]?', root):
        return None
    if q in QUAL:
        suf = QUAL[q]
    elif q.startswith('min'):
        suf = 'm'
    elif q.startswith('maj') or q.startswith('1') or q.startswith('5'):
        suf = ''
    elif q.startswith('hdim'):
        suf = 'm7b5'
    elif q.startswith('dim'):
        suf = 'dim'
    elif q.startswith('aug'):
        suf = 'aug'
    elif q.startswith('sus'):
        suf = 'sus4'
    else:
        suf = '7'
    return root + suf

def norm(s):
    s = unicodedata.normalize('NFD', s)
    return re.sub(r'[^a-z0-9]', '', ''.join(c for c in s if not unicodedata.combining(c)).lower())

songs, seen = [], set()
for sid in sorted(os.listdir(src)):
    path = os.path.join(src, sid, 'salami_chords.txt')
    if not os.path.exists(path):
        continue
    head, lines = {}, []
    for raw in open(path, encoding='utf-8', errors='replace'):
        raw = raw.rstrip('\n')
        if raw.startswith('#'):
            k, _, v = raw[1:].partition(':')
            head.setdefault(k.strip(), v.strip())
            continue
        if '\t' in raw:
            t, _, rest = raw.partition('\t')
            try:
                lines.append((float(t), rest))
            except ValueError:
                pass
    title, artist = head.get('title', ''), head.get('artist', '')
    if not title or not artist:
        continue
    key = norm(title) + '|' + norm(artist)
    if key in seen:
        continue
    num, den = (head.get('metre', '4/4') + '/4').split('/')[:2]
    num, den = int(num), int(den)
    beats = num // 3 if den == 8 and num % 3 == 0 else num  # 6/8 -> 2 temps, 12/8 -> 4 temps
    sections, cur, prev, bpms = [], None, None, []
    for i, (t, rest) in enumerate(lines):
        m = re.match(r'\s*([A-Z]\'*|[a-z]\'*)?\s*,\s*([^,|]+?)\s*,', rest)
        if m and m.group(2).strip().lower() not in ('silence', 'end'):
            lab = re.sub(r'\s+[a-z0-9]$', '', m.group(2).strip().lower()).replace(' ', '-')
            words = [w for w in lab.split('-') if w not in ('one', 'two', 'three', 'four', 'five', 'a', 'b', 'c', 'main', 'secondary', '(secondary)', 'break', 'spoken')]
            name = LABELS.get(lab) or LABELS.get('-'.join(words)) or (LABELS.get(words[0]) if words else None)
            if not name and lab in ('fadein', 'fade-in'): name = 'Intro'
            cur = {'label': name or lab.replace('-', ' ').capitalize(), 'bars': []}
            sections.append(cur)
        if '|' not in rest:
            continue
        body = rest[rest.index('|'):rest.rindex('|') + 1]
        reps = re.search(r'\|\s*,?\s*x(\d+)', rest[rest.rindex('|'):] + ' ' + rest)
        n = int(reps.group(1)) if reps and re.search(r'x\d+', rest[rest.rindex('|'):]) else 1
        bars = []
        for cell in body.strip('|').split('|'):
            toks = cell.split()
            chords = []
            for tk in toks:
                if tk == '.':
                    if prev:
                        chords.append(prev)
                    continue
                c = chord(tk)
                if c:
                    chords.append(c)
                    prev = c
            if not toks:
                continue
            if not chords and prev:
                chords = [prev]  # mesure sans accord nommé : on garde le précédent
            if chords:
                bars.append(' '.join(chords[:2]) if len(set(chords)) > 1 else chords[0])
        if not bars:
            continue
        if cur is None:
            cur = {'label': 'Intro', 'bars': []}
            sections.append(cur)
        cur['bars'].extend(bars * n)
        if i + 1 < len(lines):
            dur = lines[i + 1][0] - t
            if dur > 0:
                bpms.append(60 * beats * len(bars) * n / dur)
    sections = [s for s in sections if s['bars']]
    if not sections or sum(len(s['bars']) for s in sections) < 4:
        continue
    bpm = round(statistics.median(bpms)) if bpms else 100
    while bpm > 180: bpm //= 2
    while bpm < 50: bpm *= 2
    seen.add(key)
    songs.append({
        't': title, 'a': artist, 'y': years.get(sid), 'bpm': bpm, 'm': f'{beats}/4', 'k': head.get('tonic', ''),
        's': [[s['label'], s['bars']] for s in sections],
    })

out = os.path.join(os.path.dirname(__file__), '..', 'public', 'accords-billboard.json')
with open(out, 'w', encoding='utf-8') as f:
    json.dump(songs, f, ensure_ascii=False, separators=(',', ':'))
print(len(songs), 'chansons,', os.path.getsize(out) // 1024, 'Ko')
