# « Au clair de la lune » (traditionnel, domaine public) en Guitar Pro 3 : trois pistes.
import guitarpro as gp

Q, H, W = 4, 2, 1  # noire, blanche, ronde (valeurs Guitar Pro)
C3, D3, E3, F3, G3, A3, B3, C4, D4, E4 = 48, 50, 52, 53, 55, 57, 59, 60, 62, 64
c, d, e, g, a, b = 60, 62, 64, 55, 57, 59
phrase = [[(c,Q),(c,Q),(c,Q),(d,Q)], [(e,H),(d,H)], [(c,Q),(e,Q),(d,Q),(d,Q)], [(c,W)]]
middle = [[(d,Q),(d,Q),(d,Q),(d,Q)], [(a,H),(a,H)], [(d,Q),(c,Q),(b,Q),(a,Q)], [(g,W)]]
melody = phrase + phrase + middle + phrase
chords = ['C','C G','C G7','C'] * 2 + ['G','Dm','G7','G'] + ['C','C G','C G7','C']

GUITAR = [64, 59, 55, 50, 45, 40]       # corde 1 = mi aigu
UKE = [69, 64, 60, 67]                  # ukulélé GCEA, sol aigu
SHAPES_GTR = {'C': [0,1,0,2,3,-1], 'G': [3,0,0,0,2,3], 'G7': [1,0,0,0,2,3], 'Dm': [1,3,2,0,-1,-1]}

def place(pitch, tuning, maxfret):
    best = None
    for i, open_ in enumerate(tuning):
        f = pitch - open_
        if 0 <= f <= maxfret and (best is None or f < best[1]):
            best = (i + 1, f)
    assert best, (pitch, tuning)
    return best

def setup_track(song, idx, name, tuning, program, first=False):
    t = song.tracks[0] if first else gp.Track(song)
    t.name = name
    t.strings = [gp.GuitarString(i + 1, v) for i, v in enumerate(tuning)]
    t.channel.instrument = program
    t.channel.channel = idx * 2
    t.channel.effectChannel = idx * 2 + 1
    if not first:
        song.tracks.append(t)
    return t

song = gp.Song()
song.title = 'Au clair de la lune'
song.artist = 'Traditionnel'
song.words = 'Domaine public'
song.music = 'Traditionnel'
song.copyright = 'Domaine public'
song.tab = 'Exemple de test pour Koa'
song.tempo = 90
for _ in range(len(melody) - 1):
    song.addMeasureHeader(gp.MeasureHeader())
for i, h in enumerate(song.measureHeaders):
    h.number = i + 1
    h.timeSignature.numerator = 4
    if i in (0, 8, 12):
        h.marker = gp.Marker(title={0: 'A', 8: 'B', 12: "A'"}[i], color=gp.Color(160, 70, 40))

tracks = [
    setup_track(song, 0, 'Guitare (mélodie)', GUITAR, 24, first=True),
    setup_track(song, 1, 'Ukulélé (mélodie)', UKE, 24),
    setup_track(song, 2, 'Guitare (accords)', GUITAR, 25),
]
for t in tracks:
    t.measures = [gp.Measure(t, h) for h in song.measureHeaders]
for t in tracks:
    t.isPercussionTrack = False

UKE_SHAPES = {'C': [3,0,0,0], 'G': [2,3,2,0], 'G7': [2,1,2,0], 'Dm': [0,1,2,2]}

def chord_obj(name, shapes, n):
    ch = gp.Chord(n)
    ch.name = name
    ch.strings = list(shapes[name])
    ch.firstFret = 1
    ch.newFormat = True
    ch.show = True
    return ch

def add_beat(voice, value, notes, text=None, chord=None):
    beat = gp.Beat(voice)
    beat.duration = gp.Duration(value=value)
    beat.status = gp.BeatStatus.normal
    for s, f in notes:
        n = gp.Note(beat)
        n.string, n.value, n.velocity = s, f, gp.Velocities.forte
        n.type = gp.NoteType.normal
        beat.notes.append(n)
    if chord:
        beat.effect.chord = chord
    elif text:
        beat.text = gp.BeatText(text)
    voice.beats.append(beat)

for m, bar in enumerate(melody):
    names = chords[m].split()
    # Mélodie guitare (avec les noms d'accords au-dessus)
    v = tracks[0].measures[m].voices[0]
    for k, (p, val) in enumerate(bar):
        txt = None
        if k == 0: txt = names[0]
        elif len(names) > 1 and sum(4 // x for _, x in bar[:k]) == 2: txt = names[1]
        add_beat(v, val, [place(p, GUITAR, 4)], chord=chord_obj(txt, SHAPES_GTR, 6) if txt else None)
    # Mélodie ukulélé, une octave au-dessus
    v = tracks[1].measures[m].voices[0]
    for k, (p, val) in enumerate(bar):
        txt = None
        if k == 0: txt = names[0]
        elif len(names) > 1 and sum(4 // x for _, x in bar[:k]) == 2: txt = names[1]
        add_beat(v, val, [place(p + 12, UKE, 7)], chord=chord_obj(txt, UKE_SHAPES, 4) if txt else None)
    # Accords : une blanche par demi-mesure
    v = tracks[2].measures[m].voices[0]
    for ch in (names if len(names) == 2 else names * 2):
        notes = [(i + 1, f) for i, f in enumerate(SHAPES_GTR[ch]) if f >= 0]
        add_beat(v, H, notes)

out = '/home/claude/gp/Au clair de la lune.gp3'
gp.write(song, out, version=(3, 0, 0))
back = gp.parse(out)
print('ok', back.title, len(back.tracks), 'pistes', len(back.tracks[0].measures), 'mesures',
      [t.name for t in back.tracks], sum(len(m.voices[0].beats) for m in back.tracks[0].measures), 'temps mélodie')
