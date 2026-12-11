<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import { route } from '../lib/router';
  import { progress, saveRecord, prefs } from '../lib/stores';
  import { Metronome, playChord, strumAt } from '../lib/audio';
  import { chordFrName, chordShape, shapeMidis, parseChord } from '../lib/theory';

  // ── 01 Changement éclair ─────────────────────────────────────────
  const PAIRS = ['C>Am', 'C>G7', 'G>C', 'F>G', 'Am>F', 'C>F', 'G7>C7', 'Am>Dm', 'F>C7', 'G>Em', 'D>A', 'Bb>F'];
  const fromQuery = $route.query.get('pair');
  const validQuery = fromQuery && fromQuery.split('>').length === 2 && fromQuery.split('>').every((c) => parseChord(c)) ? fromQuery : null;
  let pair = $state(validQuery ?? 'C>Am');
  const [a, b] = $derived(pair.split('>'));
  let phase = $state<'idle' | 'ready' | 'run' | 'done'>('idle');
  let left = $state(60);
  let count = $state(0);
  let ready = $state(3);
  let newRecord = $state(false);
  let timer = 0;
  const record = $derived($progress.records[pair] ?? 0);
  const pairs = $derived(validQuery && !PAIRS.includes(validQuery) ? [validQuery, ...PAIRS] : PAIRS);

  function startFlash() {
    window.clearInterval(timer);
    count = 0;
    newRecord = false;
    ready = 3;
    phase = 'ready';
    timer = window.setInterval(() => {
      if (phase === 'ready') {
        ready--;
        if (ready <= 0) {
          phase = 'run';
          left = 60;
          endAt = performance.now() + 60000;
        }
      } else if (phase === 'run') {
        left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
        if (left <= 0) finishFlash();
      }
    }, 200);
  }
  let endAt = 0;
  function finishFlash() {
    window.clearInterval(timer);
    phase = 'done';
    newRecord = saveRecord(pair, count);
  }
  function hit() {
    if (phase === 'run') count++;
  }
  function onKey(e: KeyboardEvent) {
    if (phase === 'run' && (e.code === 'Space' || e.code === 'Enter') && !(e.target as HTMLElement).closest('input, select, textarea')) {
      e.preventDefault();
      hit();
    }
  }

  // ── 02 Rythmiques ────────────────────────────────────────────────
  interface Pattern { name: string; beats: number; slots: string; tip: string }
  const PATTERNS: Pattern[] = [
    { name: 'Le pouce', beats: 4, slots: 'D-D-D-D-', tip: 'Quatre coups vers le bas, réguliers. Le point de départ de tout.' },
    { name: 'Balancier', beats: 4, slots: 'D-DUD-DU', tip: 'Le poignet ne s’arrête jamais : il monte même quand il ne touche pas.' },
    { name: 'Île', beats: 4, slots: 'D-DU-UDU', tip: 'Le grand classique du ukulélé. Le trou au 3e temps fait tout le charme.' },
    { name: 'Valse', beats: 3, slots: 'D-DUDU', tip: 'À trois temps, pour Amazing Grace et Clementine.' },
    { name: 'Contretemps', beats: 4, slots: '-U-U-U-U', tip: 'Seulement les « et ». Étouffe la main droite sur les temps.' },
    { name: 'Galop', beats: 4, slots: 'DUDUDUDU', tip: 'Huit coups par mesure. Garde le bras léger, ça vient du poignet.' }
  ];
  let pIndex = $state(2);
  let rbpm = $state(72);
  let rPlaying = $state(false);
  let rSlot = $state(-1);
  let rStrum = $state(true);
  const pat = $derived(PATTERNS[pIndex]);
  const rMetro = new Metronome();
  let raf = 0;
  const C_MIDIS = shapeMidis(chordShape('C')!);

  function startRhythm() {
    rMetro.bpm = rbpm;
    rMetro.beatsPerBar = pat.beats;
    rMetro.subdivision = 2;
    rMetro.onTick = (t) => {
      const slot = (t.beat * 2 + t.sub) % (pat.beats * 2);
      const c = pat.slots[slot];
      if (rStrum && (c === 'D' || c === 'U')) strumAt(shapeMidis(chordShape('C')!, $prefs.lowG) ?? C_MIDIS, t.time, c === 'U', c === 'D' ? 0.42 : 0.3);
    };
    rMetro.start();
    rPlaying = true;
    const tick = () => {
      const t = rMetro.current();
      rSlot = t ? (t.beat * 2 + t.sub) % (pat.beats * 2) : -1;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function stopRhythm() {
    rMetro.stop();
    cancelAnimationFrame(raf);
    rPlaying = false;
    rSlot = -1;
  }
  $effect(() => {
    rbpm;
    pIndex;
    untrack(() => {
      if (rPlaying) {
        stopRhythm();
        startRhythm();
      }
    });
  });

  // ── 03 Quiz ──────────────────────────────────────────────────────
  const POOL = ['C', 'Am', 'F', 'G', 'G7', 'C7', 'Dm', 'Em', 'A', 'A7', 'D', 'E7', 'Bb', 'Am7', 'Fmaj7', 'Cmaj7', 'Gm', 'D7'];
  let qMode = $state<'diagramme' | 'oreille'>('diagramme');
  let qIndex = $state(0);
  let qScore = $state(0);
  let qAnswer = $state<string | null>(null);
  let qTarget = $state('C');
  let qChoices = $state<string[]>([]);
  let qOver = $state(false);
  const Q_TOTAL = 10;

  function shuffle<T>(arr: T[]): T[] {
    const a2 = [...arr];
    for (let i = a2.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a2[i], a2[j]] = [a2[j], a2[i]];
    }
    return a2;
  }
  function newQuestion() {
    const target = POOL[Math.floor(Math.random() * POOL.length)];
    qTarget = target;
    qChoices = shuffle([target, ...shuffle(POOL.filter((c) => c !== target)).slice(0, 3)]);
    qAnswer = null;
    if (qMode === 'oreille') listen();
  }
  function listen() {
    const s = chordShape(qTarget);
    if (s) playChord(shapeMidis(s, $prefs.lowG), 'strum');
  }
  function answer(c: string) {
    if (qAnswer) return;
    qAnswer = c;
    if (c === qTarget) qScore++;
  }
  function nextQ() {
    if (qIndex + 1 >= Q_TOTAL) {
      qOver = true;
      progress.update((p) => ({ ...p, quizBest: Math.max(p.quizBest, qScore) }));
      return;
    }
    qIndex++;
    newQuestion();
  }
  function restartQuiz() {
    qIndex = 0;
    qScore = 0;
    qOver = false;
    newQuestion();
  }
  newQuestion();

  onDestroy(() => {
    window.clearInterval(timer);
    stopRhythm();
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="page">
  <header class="page-head">
    <div>
      <span class="num">Atelier</span>
      <h1>Exercices</h1>
    </div>
    <p class="lede">Cinq minutes par jour valent mieux qu'une heure le dimanche. Choisis-en un, et c'est tout.</p>
  </header>

  <nav class="toc small" aria-label="Exercices">
    <a href="#eclair"><span class="num">01</span> Changement éclair</a>
    <a href="#rythmes"><span class="num">02</span> Rythmiques</a>
    <a href="#quiz"><span class="num">03</span> Quel est cet accord ?</a>
  </nav>

  <!-- 01 -->
  <section id="eclair" class="section" aria-labelledby="t-eclair">
    <div class="section-title"><span class="num">01</span><h2 id="t-eclair">Changement éclair</h2></div>
    <p class="muted intro">Alterne entre deux accords pendant une minute. Chaque fois que le nouvel accord sonne propre, touche le gros bouton (ou la barre d'espace). Sois honnête, personne ne regarde.</p>

    <div class="pairs" role="group" aria-label="Paire d'accords">
      {#each pairs as p}
        <button class="chip mono" aria-pressed={pair === p} disabled={phase === 'run' || phase === 'ready'} onclick={() => { pair = p; phase = 'idle'; }}>
          {p.replace('>', ' → ')}{#if $progress.records[p]}<span class="rec">&nbsp;· {$progress.records[p]}</span>{/if}
        </button>
      {/each}
    </div>

    <div class="flash">
      <div class="duo">
        <div class:lit={phase === 'run' && count % 2 === 0}><ChordDiagram name={a} size="lg" showFr /></div>
        <svg viewBox="0 0 60 30" width="60" height="30" aria-hidden="true" class="swap"><path d="M5 10 H50 M42 3 L51 10 L42 17 M55 22 H10 M18 15 L9 22 L18 29" class="hand-stroke" /></svg>
        <div class:lit={phase === 'run' && count % 2 === 1}><ChordDiagram name={b} size="lg" showFr /></div>
      </div>
      <div class="board">
        {#if phase === 'idle'}
          <p class="small muted">Record pour {a} → {b} : <span class="mono">{record || 'aucun'}</span></p>
          <button class="btn" onclick={startFlash}>Lancer la minute</button>
        {:else if phase === 'ready'}
          <p class="big mono" aria-live="assertive">{ready}</p>
          <p class="small muted">Pose les doigts sur {a}.</p>
        {:else if phase === 'run'}
          <p class="clock mono" aria-label="{left} secondes">{left}<span class="small">s</span></p>
          <button class="btn hit" onclick={hit}>Propre ! <span class="mono">{count}</span></button>
          <p class="small muted">Prochain : <strong>{count % 2 === 0 ? b : a}</strong></p>
        {:else}
          <p class="big mono">{count}</p>
          <p aria-live="polite">{newRecord ? 'Nouveau record. Note-le quelque part, tu l’as mérité.' : `changements propres. Ton record : ${record}.`}</p>
          <button class="btn-quiet" onclick={startFlash}>Encore une minute</button>
        {/if}
      </div>
    </div>
  </section>

  <!-- 02 -->
  <section id="rythmes" class="section" aria-labelledby="t-ry">
    <div class="section-title"><span class="num">02</span><h2 id="t-ry">Rythmiques</h2></div>
    <p class="muted intro">La main droite fait la musique. ↓ vers le bas avec l'ongle de l'index, ↑ vers le haut avec la pulpe.</p>

    <div class="pairs" role="group" aria-label="Motif">
      {#each PATTERNS as p, i}
        <button class="chip" aria-pressed={pIndex === i} onclick={() => (pIndex = i)}>{p.name}</button>
      {/each}
    </div>

    <div class="rgrid" style="--n:{pat.beats * 2}" role="img" aria-label="Motif {pat.name} : {pat.slots.split('').map((c) => (c === 'D' ? 'bas' : c === 'U' ? 'haut' : 'rien')).join(', ')}">
      {#each pat.slots.split('') as c, i}
        <div class="slot" class:on={rSlot === i} class:beat={i % 2 === 0}>
          <span class="arrow">{c === 'D' ? '↓' : c === 'U' ? '↑' : '·'}</span>
          <span class="cnt mono">{i % 2 === 0 ? i / 2 + 1 : 'et'}</span>
        </div>
      {/each}
    </div>
    <p class="hand tip">{pat.tip}</p>

    <div class="rctl">
      <button class="btn" onclick={() => (rPlaying ? stopRhythm() : startRhythm())} aria-pressed={rPlaying}>{rPlaying ? 'Arrêter' : 'Écouter et suivre'}</button>
      <label class="tempo">
        <span class="kicker">Tempo <span class="mono">{rbpm}</span></span>
        <input type="range" min="50" max="140" step="2" bind:value={rbpm} />
      </label>
      <label class="check"><input type="checkbox" bind:checked={rStrum} /> Koa gratte le motif (en Do)</label>
    </div>
  </section>

  <!-- 03 -->
  <section id="quiz" class="section" aria-labelledby="t-quiz">
    <div class="section-title"><span class="num">03</span><h2 id="t-quiz">Quel est cet accord ?</h2></div>
    <div class="pairs" role="group" aria-label="Mode du quiz">
      <button class="chip" aria-pressed={qMode === 'diagramme'} onclick={() => { qMode = 'diagramme'; restartQuiz(); }}>Au diagramme</button>
      <button class="chip" aria-pressed={qMode === 'oreille'} onclick={() => { qMode = 'oreille'; restartQuiz(); }}>À l'oreille</button>
      <span class="small muted mono">Meilleur score : {$progress.quizBest}/{Q_TOTAL}</span>
    </div>

    {#if qOver}
      <div class="qend">
        <p class="big mono">{qScore}/{Q_TOTAL}</p>
        <p>{qScore >= 9 ? 'Oreille et yeux de luthier.' : qScore >= 6 ? 'Solide. Encore un tour et ce sera 10.' : 'Ça viendra. Les accords se ressemblent beaucoup au début.'}</p>
        <button class="btn" onclick={restartQuiz}>Recommencer</button>
      </div>
    {:else}
      <div class="qbox">
        <p class="kicker">Question {qIndex + 1}/{Q_TOTAL} · score {qScore}</p>
        <div class="qshow">
          {#if qMode === 'diagramme'}
            <ChordDiagram name={qTarget} size="lg" showName={false} playable={!!qAnswer} />
          {:else}
            <button class="btn-quiet listen" onclick={listen}>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 8h3l4-4v12l-4-4H3z M13 7c1.5 1.5 1.5 4.5 0 6 M15.5 5c3 3 3 7 0 10" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>
              Réécouter
            </button>
          {/if}
        </div>
        <div class="answers" role="group" aria-label="Réponses">
          {#each qChoices as c}
            <button
              class="ans"
              class:right={qAnswer && c === qTarget}
              class:wrong={qAnswer === c && c !== qTarget}
              disabled={!!qAnswer}
              onclick={() => answer(c)}
            >
              <span class="mono">{c}</span>
              <span class="small muted">{chordFrName(c)}</span>
            </button>
          {/each}
        </div>
        {#if qAnswer}
          <div class="qfeed" aria-live="polite">
            <p>{qAnswer === qTarget ? 'Exact.' : `Non : c'était ${chordFrName(qTarget)}.`}</p>
            {#if qMode === 'oreille'}<ChordDiagram name={qTarget} size="sm" />{/if}
            <button class="btn" onclick={nextQ}>{qIndex + 1 >= Q_TOTAL ? 'Voir le score' : 'Suivante'}</button>
          </div>
        {/if}
      </div>
    {/if}
  </section>
</div>

<style>
  .toc { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin-bottom: 1rem; }
  .toc a { color: var(--ink); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; gap: 0.5rem; }
  .toc a:hover { text-decoration: underline; }
  .intro { max-width: 62ch; margin-bottom: 1.25rem; }
  .pairs { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-bottom: 1.5rem; }
  .rec { color: var(--ink-2); }
  .flash { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; align-items: center; }
  @media (min-width: 860px) { .flash { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }
  .duo { display: flex; align-items: center; justify-content: flex-start; gap: 0.5rem; flex-wrap: wrap; }
  .duo > div { padding: 0.5rem; border-bottom: 2px solid transparent; transition: border-color var(--fast) var(--ease); }
  .duo > div.lit { border-bottom-color: var(--accent); }
  .duo :global(.lg) { width: 150px; }
  .board { display: grid; gap: 0.75rem; justify-items: start; padding-left: 0; }
  @media (min-width: 860px) { .board { padding-left: 2rem; border-left: 1px solid var(--rule); } }
  .big { font-size: var(--step-4); line-height: 1; }
  .clock { font-size: var(--step-4); line-height: 1; }
  .hit { min-height: 88px; min-width: 220px; font-size: var(--step-1); }

  .rgrid { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); max-width: 640px; border-left: 1px solid var(--rule); }
  .slot { display: grid; justify-items: center; gap: 0.2rem; padding: 0.75rem 0; border-right: 1px solid var(--rule); transition: background-color 60ms linear; }
  .slot.beat { border-left: 0; }
  .slot:nth-child(odd) { border-right-style: dotted; }
  .slot.on { background: var(--ink); color: var(--paper); }
  .arrow { font-size: clamp(1.5rem, 1rem + 2.5vw, 2.4rem); line-height: 1; }
  .cnt { font-size: 0.75rem; color: inherit; opacity: 0.75; }
  .tip { margin: 0.75rem 0 1.25rem; max-width: 50ch; }
  .rctl { display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: end; }
  .tempo { min-width: 200px; flex: 0 1 280px; display: grid; }
  .check { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: var(--step--1); }

  .qbox { display: grid; gap: 1.25rem; max-width: 640px; }
  .qshow { min-height: 120px; display: flex; align-items: center; }
  .qshow :global(.lg) { width: 170px; }
  .listen { min-height: 56px; }
  .answers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid var(--rule); border-left: 1px solid var(--rule); }
  .ans {
    display: grid; gap: 0.15rem; justify-items: start; text-align: left; padding: 0.85rem 1rem; min-height: 64px;
    background: none; border: 0; border-right: 1px solid var(--rule); border-bottom: 1px solid var(--rule); cursor: pointer;
    transition: background-color var(--fast) var(--ease);
  }
  .ans .mono { font-size: var(--step-1); }
  .ans:hover:not(:disabled) { background: var(--paper-2); }
  .ans:disabled { cursor: default; }
  .ans.right { background: color-mix(in srgb, var(--f3) 18%, transparent); box-shadow: inset 3px 0 0 var(--f3); }
  .ans.wrong { background: color-mix(in srgb, var(--accent) 14%, transparent); box-shadow: inset 3px 0 0 var(--accent); }
  .qfeed { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
  .qend { display: grid; gap: 0.75rem; justify-items: start; }
</style>
