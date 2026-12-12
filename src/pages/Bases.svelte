<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import LessonDone from '../components/LessonDone.svelte';
  import { href } from '../lib/router';
  import { instrument, prefs } from '../lib/stores';
  import { playNote, playChord, strumAt, audio, Metronome } from '../lib/audio';
  import { TUNINGS, INSTRUMENT_LE, chordShape, shapeMidis, stringMidi, type Instrument } from '../lib/theory';

  const inst = $derived($instrument);
  const strings = $derived(TUNINGS[inst]);
  const lowG = $derived($prefs.lowG);

  // Les notes, en français et en lettres
  const FR = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  const EN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const NATURALS = [0, 2, 4, 5, 7, 9, 11];
  const pc = (m: number) => ((m % 12) + 12) % 12;
  const FRETS = 6;

  const CONTENT: Record<Instrument, {
    order: string;
    memo: string;
    hold: string;
    first: string[];
    minor: string;
    major: string;
    seventh: string;
    change: [string, string];
  }> = {
    ukulele: {
      order: 'Ukulélé tenu contre toi, de la corde la plus proche du visage à la plus proche du sol : Sol, Do, Mi, La.',
      memo: 'Pour retenir : « Sol, Do, Mi, La », ou en lettres G C E A. La corde de Sol est fine et aiguë : c’est normal, le ukulélé ne range pas ses cordes du grave à l’aigu.',
      hold: 'Gratte avec l’index, sur le haut du manche, là où il rejoint la caisse. Le poignet reste souple, comme pour secouer de l’eau de ta main.',
      first: ['C', 'Am', 'F', 'G7'],
      major: 'C',
      minor: 'Am',
      seventh: 'G7',
      change: ['C', 'Am']
    },
    guitar: {
      order: 'Guitare tenue contre toi, de la corde la plus grosse (la plus proche du visage) à la plus fine : Mi, La, Ré, Sol, Si, Mi.',
      memo: 'Pour retenir : « Mi-La-Ré-Sol-Si-Mi », ou en lettres E A D G B E (« Elle A Des Gros Bras Épais »).',
      hold: 'Gratte avec un médiator tenu entre le pouce et l’index, ou avec le pouce. Le mouvement vient du poignet, pas du bras.',
      first: ['Em', 'C', 'G', 'D'],
      major: 'G',
      minor: 'Em',
      seventh: 'D7',
      change: ['Em', 'C']
    }
  };
  const c = $derived(CONTENT[inst]);

  function playString(i: number, fret = 0) {
    audio();
    playNote(stringMidi(i, lowG, inst) + fret, 0, 0.85);
  }
  function chordMidis(name: string): number[] {
    const s = chordShape(name, inst);
    return s ? shapeMidis(s, lowG, inst) : [];
  }
  function playName(name: string, mode: 'both' | 'arpeggio' | 'strum' = 'strum') {
    audio();
    playChord(chordMidis(name), mode);
  }
  function playRoot(name: string) {
    audio();
    const m = chordMidis(name);
    if (m.length) playNote(Math.min(...m.filter((x) => pc(x) === pc(rootPc(name)))), 0, 0.9);
  }
  const rootPc = (name: string) => EN.indexOf(name.replace(/m|7/g, '').replace('#', '♯').replace('b', '♭'));
  const triad = (name: string) => {
    const r = rootPc(name);
    const third = /m(?!aj)/.test(name) ? 3 : 4;
    return [r, (r + third) % 12, (r + 7) % 12].map((p) => FR[p]);
  };

  // ── Rythme ────────────────────────────────────────────────────────
  // 8 cases par mesure : les temps (1 2 3 4) et les « et » entre eux.
  const PATTERNS = [
    { id: 'quatre', name: '4 coups vers le bas', steps: ['B', '', 'B', '', 'B', '', 'B', ''] },
    { id: 'croches', name: 'Bas-haut régulier', steps: ['B', 'H', 'B', 'H', 'B', 'H', 'B', 'H'] },
    { id: 'pop', name: 'La rythmique « pop »', steps: ['B', '', 'B', 'H', '', 'H', 'B', 'H'] }
  ];
  let patternId = $state('quatre');
  let bpm = $state(70);
  let rhythmPlaying = $state(false);
  let step = $state(-1);
  const pattern = $derived(PATTERNS.find((p) => p.id === patternId)!);
  const COUNT = ['1', 'et', '2', 'et', '3', 'et', '4', 'et'];
  const metro = new Metronome();
  let raf = 0;
  function startRhythm() {
    const midis = chordMidis(c.first[0]);
    metro.bpm = bpm;
    metro.beatsPerBar = 4;
    metro.subdivision = 2;
    metro.sound = true;
    metro.onTick = (t) => {
      const s = (t.beat % 4) * 2 + t.sub;
      const a = pattern.steps[s];
      if (a) strumAt(midis, t.time, a === 'H', s % 2 === 0 ? 0.5 : 0.36);
    };
    metro.start();
    rhythmPlaying = true;
    const loop = () => {
      const t = metro.current();
      if (t) step = (t.beat % 4) * 2 + t.sub;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function stopRhythm() {
    metro.stop();
    cancelAnimationFrame(raf);
    rhythmPlaying = false;
    step = -1;
  }
  $effect(() => {
    bpm; patternId; inst;
    untrack(() => { if (rhythmPlaying) { stopRhythm(); startRhythm(); } });
  });
  onDestroy(stopRhythm);

  const LESSONS = [
    ['instrument', 'Ton instrument'],
    ['notes', 'Les notes'],
    ['lire', 'Lire un diagramme et une tablature'],
    ['accords', 'Les accords et la fondamentale'],
    ['rythme', 'Le rythme'],
    ['changer', 'Changer d’accord'],
    ['suite', 'Et maintenant ?']
  ];
</script>

<div class="page">
  <header class="page-head">
    <a class="small" href={href('/cours')}>← Cours</a>
    <h1>Les bases</h1>
    <p class="lede">
      Tout ce qu’il faut pour commencer {INSTRUMENT_LE[inst]}, en sept petites leçons. Compte une dizaine de minutes.
      Touche les boutons pour entendre chaque exemple. Pour changer d’instrument, utilise le choix en haut de la page.
    </p>
    <nav class="toc" aria-label="Leçons">
      <ol>
        {#each LESSONS as [id, title], i}<li><a href="#{id}"><span class="mono">{i + 1}</span> {title}</a></li>{/each}
      </ol>
    </nav>
  </header>

  <!-- 1 -->
  <section id="instrument" class="lesson" aria-labelledby="h-instrument">
    <h2 id="h-instrument"><span class="num mono">1</span> Ton instrument</h2>
    <div class="body">
      <p>{c.order}</p>
      <div class="strings" role="group" aria-label="Écouter les cordes à vide">
        {#each strings as s, i}
          <button class="string" onclick={() => playString(i)} aria-label="Écouter la corde de {s.fr}">
            <span class="sn">{s.fr}</span>
            <span class="small mono muted">{s.name}</span>
          </button>
        {/each}
      </div>
      <p class="small muted">{c.memo}</p>
      <ul class="facts">
        <li><strong>Les cases</strong> sont les espaces entre les barrettes de métal du manche. On appuie juste derrière la barrette, pas dessus.</li>
        <li><strong>Une corde « à vide »</strong> se joue sans appuyer nulle part.</li>
        <li><strong>La main droite</strong> gratte, <strong>la main gauche</strong> appuie sur les cases (l’inverse si tu es gaucher). {c.hold}</li>
        <li><strong>Accorde-toi avant chaque séance</strong> : un instrument désaccordé sonne faux même quand tu joues juste. <a href={href('/outils')}>Ouvrir l’accordeur</a></li>
      </ul>
    </div>
    <LessonDone id="bases/instrument" />
  </section>

  <!-- 2 -->
  <section id="notes" class="lesson" aria-labelledby="h-notes">
    <h2 id="h-notes"><span class="num mono">2</span> Les notes</h2>
    <div class="body">
      <p>
        Il y a sept notes : <strong>Do, Ré, Mi, Fa, Sol, La, Si</strong>. Les sites d’accords les écrivent en lettres :
        <strong class="mono">C D E F G A B</strong> (Do = C, Ré = D… La = A, Si = B).
      </p>
      <table class="names">
        <caption class="visually-hidden">Correspondance des notes</caption>
        <tbody>
          <tr>{#each NATURALS as n}<td>{FR[n]}</td>{/each}</tr>
          <tr class="mono">{#each NATURALS as n}<td>{EN[n]}</td>{/each}</tr>
        </tbody>
      </table>
      <p>
        Entre ces notes, il y en a d’autres : les <strong>dièses ♯</strong> (un peu plus haut) et les <strong>bémols ♭</strong>
        (un peu plus bas). Do♯ et Ré♭, c’est la même note. Au total, <strong>12 notes</strong>, puis ça recommence une
        octave plus haut.
      </p>
      <p>
        Sur le manche, <strong>chaque case monte d’un demi-ton</strong>, c’est-à-dire d’une note sur les 12. Exception à retenir :
        entre Mi et Fa, et entre Si et Do, il n’y a qu’un demi-ton (pas de note entre les deux).
      </p>
      <p class="kicker">Les notes des {FRETS - 1} premières cases. Touche une case pour l’entendre.</p>
      <div class="neck" role="group" aria-label="Notes du manche">
        <div class="nrow head" aria-hidden="true">
          <span></span>{#each Array(FRETS) as _, f}<span class="small mono muted">{f === 0 ? 'à vide' : `case ${f}`}</span>{/each}
        </div>
        {#each [...strings.keys()].reverse() as i}
          <div class="nrow">
            <span class="small mono muted">{strings[i].fr}</span>
            {#each Array(FRETS) as _, f}
              {@const m = stringMidi(i, lowG, inst) + f}
              <button class="cell" class:nat={NATURALS.includes(pc(m))} onclick={() => playString(i, f)} aria-label="Corde de {strings[i].fr}, {f === 0 ? 'à vide' : `case ${f}`} : {FR[pc(m)]}">
                {FR[pc(m)]}
              </button>
            {/each}
          </div>
        {/each}
      </div>
      <p class="small muted">Les cases en clair sont les sept notes « naturelles » ; les autres sont des dièses ou des bémols.</p>
    </div>
    <LessonDone id="bases/notes" />
  </section>

  <!-- 3 -->
  <section id="lire" class="lesson" aria-labelledby="h-lire">
    <h2 id="h-lire"><span class="num mono">3</span> Lire un diagramme et une tablature</h2>
    <div class="body two">
      <div>
        <h3>Le diagramme d’accord</h3>
        <ul class="facts">
          <li>C’est le manche vu de face, debout : <strong>les traits verticaux sont les cordes</strong>, les traits horizontaux les barrettes.</li>
          <li>Le trait épais en haut, c’est le haut du manche (le sillet).</li>
          <li><strong>Un rond plein</strong> : appuie là. Le chiffre dit quel doigt : 1 index, 2 majeur, 3 annulaire, 4 auriculaire.</li>
          <li><strong>O</strong> au-dessus : corde à vide, on la joue. <strong>X</strong> : on ne la joue pas.</li>
        </ul>
      </div>
      <div class="ex">
        {#key inst}<ChordDiagram name={c.first[0]} size="lg" instrument={inst} showFr />{/key}
      </div>
      <div>
        <h3>La tablature</h3>
        <ul class="facts">
          <li>Chaque ligne est une corde, <strong>la plus aiguë en haut</strong> (à l’inverse de ce que tu vois en baissant les yeux).</li>
          <li>Le chiffre est la case à jouer, 0 veut dire corde à vide. On lit de gauche à droite.</li>
          <li>Des chiffres empilés se jouent ensemble.</li>
        </ul>
      </div>
      <pre class="tab mono" aria-label="Exemple de tablature : la gamme de Do sur les premières cordes">{inst === 'ukulele'
  ? 'A |-----------------0--2--3--\nE |--------0--1--3-----------\nC |--0--2--------------------\nG |--------------------------'
  : 'e |---------------------------\nB |--------------------0--1---\nG |--------------0--2---------\nD |-----0--2--3---------------\nA |--3------------------------\nE |---------------------------'}</pre>
    </div>
    <LessonDone id="bases/lire" />
  </section>

  <!-- 4 -->
  <section id="accords" class="lesson" aria-labelledby="h-accords">
    <h2 id="h-accords"><span class="num mono">4</span> Les accords et la fondamentale</h2>
    <div class="body">
      <p>
        Un <strong>accord</strong>, ce sont au moins trois notes qui sonnent ensemble. La note qui lui donne son nom est
        sa <strong>fondamentale</strong> : dans {c.major} ({triad(c.major)[0]}), la fondamentale est {triad(c.major)[0]}.
        C’est la note « maison » de l’accord, souvent la plus grave.
      </p>
      <div class="chordrow">
        {#each [c.major, c.minor, c.seventh] as name, k (name + inst)}
          <div class="chordbox">
            <ChordDiagram {name} size="md" instrument={inst} showFr />
            <p class="small"><strong>{k === 0 ? 'Majeur' : k === 1 ? 'Mineur' : 'Septième'}</strong> · {k === 0 ? 'sonne joyeux, stable' : k === 1 ? 'sonne triste, doux' : 'sonne « en suspens », appelle la suite'}</p>
            <p class="small muted">{k < 2 ? `Notes : ${triad(name).join(', ')}` : 'Un accord majeur plus une 4ᵉ note'}</p>
            <div class="row">
              <button class="mini" onclick={() => playName(name)}>Gratter</button>
              <button class="mini" onclick={() => playName(name, 'arpeggio')}>Note par note</button>
              {#if k === 0}<button class="mini" onclick={() => playRoot(name)}>La fondamentale</button>{/if}
            </div>
          </div>
        {/each}
      </div>
      <ul class="facts">
        <li><strong>Comment lire un nom d’accord</strong> : une lettre seule = majeur (C = Do majeur). Un « m » = mineur (Am = La mineur). Un « 7 » = septième (G7).</li>
        <li><strong>Majeur</strong> = fondamentale, puis 4 demi-tons plus haut (la tierce), puis 3 de plus (la quinte). <strong>Mineur</strong> = 3 demi-tons, puis 4 : une seule note change, et tout le caractère change.</li>
      </ul>
    </div>
    <LessonDone id="bases/accords" />
  </section>

  <!-- 5 -->
  <section id="rythme" class="lesson" aria-labelledby="h-rythme">
    <h2 id="h-rythme"><span class="num mono">5</span> Le rythme</h2>
    <div class="body">
      <ul class="facts">
        <li><strong>Le temps</strong> (ou pulsation), c’est ce que tu tapes du pied en écoutant une chanson.</li>
        <li><strong>La mesure</strong> regroupe les temps. Presque toutes les chansons sont en 4 temps : on compte « 1, 2, 3, 4 », et le 1 est un peu plus fort.</li>
        <li><strong>Les durées</strong> : une noire dure 1 temps, une blanche 2, une ronde 4. Une croche dure un demi-temps : on compte « 1 et 2 et 3 et 4 et ».</li>
        <li><strong>Gratter</strong> : vers le bas (B) sur les temps, vers le haut (H) sur les « et ». Ta main fait toujours l’aller-retour, même quand elle ne touche pas les cordes : c’est ce qui garde le rythme régulier.</li>
      </ul>

      <div class="rhythm">
        <div class="chips" role="group" aria-label="Rythmique">
          {#each PATTERNS as p}<button class="chip" aria-pressed={patternId === p.id} onclick={() => (patternId = p.id)}>{p.name}</button>{/each}
        </div>
        <div class="steps" aria-hidden="true">
          {#each pattern.steps as a, s}
            <div class="st" class:on={step === s} class:beat={s % 2 === 0}>
              <span class="arrow">{a === 'B' ? '↓' : a === 'H' ? '↑' : '·'}</span>
              <span class="small mono">{COUNT[s]}</span>
            </div>
          {/each}
        </div>
        <p class="visually-hidden">Rythmique : {pattern.steps.map((a, s) => `${COUNT[s]} ${a === 'B' ? 'bas' : a === 'H' ? 'haut' : 'rien'}`).join(', ')}</p>
        <div class="row">
          <button class="btn" onclick={() => (rhythmPlaying ? stopRhythm() : startRhythm())}>{rhythmPlaying ? 'Arrêter' : 'Écouter et jouer avec'}</button>
          <label class="tempo">
            <span class="kicker">Tempo <span class="mono">{bpm}</span></span>
            <input type="range" min="50" max="110" step="5" bind:value={bpm} />
          </label>
        </div>
        <p class="small muted">Commence par « 4 coups vers le bas » sur l’accord {c.first[0]}. Quand c’est facile, passe au suivant.</p>
      </div>
    </div>
    <LessonDone id="bases/rythme" />
  </section>

  <!-- 6 -->
  <section id="changer" class="lesson" aria-labelledby="h-changer">
    <h2 id="h-changer"><span class="num mono">6</span> Changer d’accord</h2>
    <div class="body two">
      <ul class="facts">
        <li>Le plus dur au début, ce n’est pas l’accord : c’est <strong>passer de l’un à l’autre à temps</strong>.</li>
        <li>Regarde quels doigts <strong>restent en place</strong> ou glissent sur la même corde : bouge seulement les autres.</li>
        <li>Commence à changer <strong>sur le dernier temps</strong> de la mesure, quitte à gratter les cordes à vide une fois.</li>
        <li>Exercice : 4 coups sur {c.change[0]}, 4 coups sur {c.change[1]}, et recommence pendant une minute, lentement.</li>
      </ul>
      <div class="chordrow">
        {#each c.change as name (name + inst)}
          <div class="chordbox">
            <ChordDiagram {name} size="md" instrument={inst} showFr />
            <button class="mini" onclick={() => playName(name)}>Écouter</button>
          </div>
        {/each}
      </div>
    </div>
    <LessonDone id="bases/changer" />
  </section>

  <!-- 7 -->
  <section id="suite" class="lesson" aria-labelledby="h-suite">
    <h2 id="h-suite"><span class="num mono">7</span> Et maintenant ?</h2>
    <div class="body">
      <p>Avec quatre accords, {c.first.join(', ')}, tu peux déjà jouer des centaines de chansons.</p>
      <div class="row">
        <a class="btn" href={href('/')}>Ma première chanson</a>
        <a class="btn-quiet" href={href('/exercices')}>Les exercices</a>
        <a class="btn-quiet" href={href('/accords')}>Tous les accords</a>
        <a class="btn-quiet" href={href('/progres')}>Mes progrès</a>
      </div>
      <p class="small muted">Un conseil : 10 minutes chaque jour valent mieux qu’une heure le dimanche. Les bouts des doigts piquent au début, c’est normal ; ça passe en une ou deux semaines.</p>
    </div>
    <LessonDone id="bases/suite" />
  </section>
</div>

<style>
  .toc ol { list-style: none; margin: 1.25rem 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35rem 1.25rem; }
  .toc a { min-height: 40px; display: inline-flex; gap: 0.4rem; align-items: center; }
  .toc .mono { color: var(--accent-text); }
  .lesson { display: grid; gap: 1rem; padding-block: 2rem; border-top: 1px solid var(--rule-strong); scroll-margin-top: calc(var(--header-h, 57px) + 0.5rem); }
  .lesson h2 { font-size: var(--step-2); display: flex; gap: 0.75rem; align-items: baseline; }
  .num { color: var(--accent-text); font-size: var(--step-0); }
  .lesson h3 { font: 600 var(--step-0) var(--sans); margin-bottom: 0.35rem; }
  .body { display: grid; gap: 1rem; max-width: 72ch; }
  .body.two { max-width: none; grid-template-columns: minmax(0, 1fr); gap: 1.25rem 2.5rem; align-items: start; }
  @media (min-width: 860px) { .body.two { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); } }
  .facts { display: grid; gap: 0.5rem; padding-left: 1.1rem; margin: 0; }
  .strings { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .string { display: grid; justify-items: center; min-width: 76px; min-height: 64px; padding: 0.4rem 0.75rem; border: 1px solid var(--rule-strong); background: var(--paper); color: var(--ink); cursor: pointer; }
  .string:hover { border-color: var(--ink); }
  .sn { font-family: var(--serif); font-size: var(--step-1); }
  .names { border-collapse: collapse; }
  .names td { border: 1px solid var(--rule); padding: 0.35rem 0.75rem; text-align: center; }
  .neck { display: grid; gap: 3px; overflow-x: auto; }
  .nrow { display: grid; grid-template-columns: 48px repeat(6, minmax(52px, 1fr)); gap: 3px; align-items: center; }
  .nrow.head span { text-align: center; }
  .cell { min-height: 40px; border: 1px solid var(--rule); background: var(--paper-2); color: var(--ink-2); cursor: pointer; font-size: var(--step--1); }
  .cell.nat { background: var(--paper); color: var(--ink); font-weight: 600; }
  .cell:hover { border-color: var(--ink); }
  .ex { justify-self: center; }
  .tab { margin: 0; padding: 1rem; border: 1px solid var(--rule); background: var(--paper); overflow-x: auto; line-height: 1.5; }
  .chordrow { display: flex; flex-wrap: wrap; gap: 1.25rem 2rem; }
  .chordbox { display: grid; gap: 0.35rem; justify-items: start; max-width: 230px; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .mini { min-height: 36px; padding: 0 0.6rem; border: 1px solid var(--rule); background: transparent; color: var(--ink); cursor: pointer; font-size: var(--step--1); }
  .mini:hover { border-color: var(--ink); }
  .rhythm { display: grid; gap: 1rem; padding: 1.25rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .steps { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; max-width: 520px; }
  .st { display: grid; justify-items: center; padding: 0.4rem 0; border: 1px solid var(--rule); }
  .st.beat { border-color: var(--rule-strong); }
  .st.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .arrow { font-size: 1.6rem; line-height: 1; }
  .tempo { display: grid; min-width: 160px; }
</style>
