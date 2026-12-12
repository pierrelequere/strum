"""Bibliothèque Guitar Pro de Koa : un fichier .gp3 par grille d'accords.

Deux pistes, ukulélé (GCEA) et guitare (EADGBE) : diagramme à chaque changement d'accord, rythmique grattée
(bas, bas-haut, haut, bas-haut), noms des parties en repères. Les grilles viennent du McGill Billboard Project
(licence CC0) et des chansons du domaine public de Koa : les fichiers ne contiennent ni mélodie ni paroles.

Usage : npx tsx scripts/bibliotheque/exporter.ts > /tmp/bibliotheque.json
        python3 scripts/bibliotheque/fabriquer_gp3.py /tmp/bibliotheque.json public/bibliotheque
"""
import json, os, sys
import guitarpro as gp

src, out = sys.argv[1], sys.argv[2]
data = json.load(open(src, encoding='utf-8'))
os.makedirs(out, exist_ok=True)
SHAPES = data['shapes']
TUNE = {'ukulele': [67, 60, 64, 69], 'guitar': [40, 45, 50, 55, 59, 64]}  # ordre de Koa : de la corde du haut à celle du bas
NAME = {'ukulele': 'Ukulélé', 'guitar': 'Guitare'}
PROGRAM = {'ukulele': 24, 'guitar': 25}
Q, E = 4, 8  # noire, croche


def clean(text):
    """Guitar Pro 3 écrit ses textes en Windows-1252 : on remplace les rares caractères hors de cet alphabet."""
    import unicodedata
    out = []
    for ch in text:
        try:
            ch.encode('cp1252')
            out.append(ch)
        except UnicodeEncodeError:
            base = unicodedata.normalize('NFKD', ch).encode('ascii', 'ignore').decode()
            out.append(base or ("'" if unicodedata.category(ch).startswith(('L', 'P')) else ''))
    return ''.join(out)


def pattern(beats):
    """La rythmique d'une moitié de mesure ou d'une mesure : (durée, sens) ; sens None = silence."""
    if beats == 2:
        return [(Q, 'D'), (E, 'D'), (E, 'U')]
    if beats == 4:
        return [(Q, 'D'), (E, 'D'), (E, 'U'), (E, None), (E, 'U'), (E, 'D'), (E, 'U')]
    if beats == 3:
        return [(Q, 'D'), (E, 'D'), (E, 'U'), (E, 'D'), (E, 'U')]
    return [(Q, 'D')] * beats


def chord_obj(name, inst):
    sh = SHAPES[inst][name]
    ch = gp.Chord(len(TUNE[inst]))
    ch.name = name
    ch.strings = list(reversed(sh['frets']))  # Guitar Pro : corde 1 = la plus aiguë (en bas du diagramme de Koa)
    ch.firstFret = max(1, sh['base'])
    ch.newFormat = True
    ch.show = True
    return ch


def add_beat(voice, value, inst, name, direction, first):
    beat = gp.Beat(voice)
    beat.duration = gp.Duration(value=value)
    if direction is None:
        beat.status = gp.BeatStatus.rest
    else:
        beat.status = gp.BeatStatus.normal
        frets = list(reversed(SHAPES[inst][name]['frets']))
        for i, f in enumerate(frets):
            if f < 0:
                continue
            n = gp.Note(beat)
            n.string, n.value = i + 1, f
            n.velocity = gp.Velocities.forte if direction == 'D' else gp.Velocities.mezzoForte
            n.type = gp.NoteType.normal
            beat.notes.append(n)
        beat.effect.stroke = gp.BeatStroke(gp.BeatStrokeDirection.down if direction == 'D' else gp.BeatStrokeDirection.up, 16)
        if first:
            beat.effect.chord = chord_obj(name, inst)
    voice.beats.append(beat)


def make(song):
    s = gp.Song()
    s.title = clean(song['title'])
    s.artist = clean(song['artist'])
    s.album = str(song.get('year') or '')
    s.copyright = 'Grille du domaine public (McGill Billboard Project, CC0)' if song['id'].startswith('bb-') else 'Domaine public'
    s.tab = 'Koa'
    s.instructions = "Grille d'accords sans melodie ni paroles, a jouer avec la chanson."[:0] + clean("Grille d'accords sans mélodie ni paroles, à jouer avec la chanson.")
    s.tempo = int(song['bpm'])
    beats = int(song['beats'])
    bars = [(label, cell) for label, cells in song['sections'] for cell in cells]
    for _ in range(len(bars) - 1):
        s.addMeasureHeader(gp.MeasureHeader())
    prev_label = None
    for i, h in enumerate(s.measureHeaders):
        h.number = i + 1
        h.timeSignature.numerator = beats
        h.timeSignature.denominator.value = 4
        label = bars[i][0]
        if label != prev_label:
            h.marker = gp.Marker(title=clean(label), color=gp.Color(160, 70, 40))
            prev_label = label
    tracks = []
    for k, inst in enumerate(['ukulele', 'guitar']):
        t = s.tracks[0] if k == 0 else gp.Track(s)
        t.name = NAME[inst]
        t.strings = [gp.GuitarString(i + 1, v) for i, v in enumerate(reversed(TUNE[inst]))]
        t.channel.instrument = PROGRAM[inst]
        t.channel.channel = k * 2
        t.channel.effectChannel = k * 2 + 1
        t.isPercussionTrack = False
        if k:
            s.tracks.append(t)
        t.measures = [gp.Measure(t, h) for h in s.measureHeaders]
        tracks.append((inst, t))
    for inst, t in tracks:
        last = None
        for i, (_, cell) in enumerate(bars):
            v = t.measures[i].voices[0]
            names = cell.split(' ')
            halves = [(names[0], beats)] if len(names) == 1 else [(names[0], beats // 2 + beats % 2), (names[1], beats // 2)]
            for name, nb in halves:
                for j, (value, direction) in enumerate(pattern(nb)):
                    add_beat(v, value, inst, name, direction, first=(j == 0 and name != last))
                last = name
    return s


index = []
for song in data['songs']:
    path = os.path.join(out, song['id'] + '.gp3')
    gp.write(make(song), path, version=(3, 0, 0))
    index.append([song['id'], song['title'], song['artist'], song.get('year'), 1 if song.get('pd') else 0])
json.dump(index, open(os.path.join(out, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
total = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
print(len(index), 'fichiers,', total // 1024, 'Ko au total')
