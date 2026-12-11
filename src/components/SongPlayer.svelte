<script lang="ts">
  // Lecteur : paroles avec accords, défilement au tempo, accord en cours et suivant,
  // compte à rebours, tempo 40–100 %, boucle, transposition, écran allumé.
  import { onDestroy, untrack } from 'svelte';
  import ChordDiagram from './ChordDiagram.svelte';
  import { parseChordPro, easiestTranspose, type Song, type Line } from '../lib/chordpro';
  import { Metronome, audio, strumAt } from '../lib/audio';
  import { chordShape, shapeMidis, chordFrName } from '../lib/theory';
  import { prefs, knownSongs, toggleKnownSong } from '../lib/stores';

  let { song }: { song: Song } = $props();

  // Le lecteur est recréé quand on change d'instrument : on lit ces valeurs une fois.
  const inst = untrack(() => song.instrument);
  let semis = $state(untrack(() => song.baseTranspose));
  let tempoPct = $state($prefs.tempoPct);
  let playing = $state(false);
  let pos = $state(-1); // position en temps dans la chanson (-1 = pas commencé)
  let countIn = $state(0); // temps restants du décompte
  let accompany = $state(false);
  let clicks = $state($prefs.metronomeInPlayer);
  let loopOn = $state(false);
  let loopA = $state<number | null>(null);
  let loopB = $state<number | null>(null);
  let finished = $state(false);

  const s = $derived.by(() => {
    const t = parseChordPro(song.source, song.builtIn, semis, inst);
    return { ...t, id: song.id };
  });
  const bpm = $derived(Math.round((s.tempo * tempoPct) / 100));
  const spb = $derived(60 / bpm);
  const original = untrack(() => parseChordPro(song.source, song.builtIn, 0, inst));
  const suggestion = $derived(easiestTranspose(original, semis));
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const known = $derived($knownSongs.has(song.id));

  // Lignes jouables (avec au moins un accord) et leurs bornes en temps.
  const lineSpans = $derived.by(() => {
    const spans = new Map<number, { start: number; end: number; n: number }>();
    let n = 0;
    s.events.forEach((e) => {
      const cur = spans.get(e.line);
      if (cur) cur.end = Math.max(cur.end, e.start + e.beats);
      else spans.set(e.line, { start: e.start, end: e.start + e.beats, n: 0 });
    });
    [...spans.keys()].sort((a, b) => a - b).forEach((k) => (spans.get(k)!.n = ++n));
    return spans;
  });
  const loopRange = $derived.by(() => {
    if (loopA === null) return null;
    const a = lineSpans.get(loopA);
    const b = lineSpans.get(loopB ?? loopA);
    if (!a || !b) return null;
    return { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end), from: Math.min(loopA, loopB ?? loopA), to: Math.max(loopA, loopB ?? loopA) };
  });

  const activeIndex = $derived.by(() => {
    if (pos < 0) return -1;
    for (let i = s.events.length - 1; i >= 0; i--) if (s.events[i].start <= pos + 1e-6) return i;
    return 0;
  });
  const current = $derived(activeIndex >= 0 ? s.events[activeIndex] : s.events[0]);
  const nextEvent = $derived.by(() => {
    const from = activeIndex < 0 ? 0 : activeIndex;
    for (let i = from + 1; i < s.events.length; i++) if (s.events[i].chord !== current?.chord) return s.events[i];
    if (loopOn && loopRange) return s.events.find((e) => e.start >= loopRange.start);
    return undefined;
  });
  const beatsToNext = $derived(nextEvent && pos >= 0 ? nextEvent.start - pos : null);
  const countdown = $derived(beatsToNext !== null && beatsToNext > 0 && beatsToNext <= 4 ? Math.ceil(beatsToNext - 1e-6) : null);
  const beatInBar = $derived(pos >= 0 ? Math.floor(pos % s.beatsPerBar) : -1);

  // ── Horloge ──────────────────────────────────────────────────────
  const metro = new Metronome();
  let segments: { at: number; start: number }[] = []; // heure audio à partir de laquelle "start" vaut
  let raf = 0;
  let wake: WakeLockSentinel | null = null;

  function songStartAt(time: number): number {
    let st = segments[0]?.start ?? 0;
    for (const seg of segments) if (seg.at <= time) st = seg.start;
    return st;
  }

  function play() {
    const ac = audio();
    finished = false;
    const startBeat = pos >= 0 && pos < s.totalBeats ? pos : loopOn && loopRange ? loopRange.start : 0;
    const lead = $prefs.countIn ? s.beatsPerBar : 0;
    const t0 = ac.currentTime + 0.1;
    segments = [{ at: 0, start: t0 + lead * spb - startBeat * spb }];
    metro.bpm = bpm;
    metro.beatsPerBar = s.beatsPerBar;
    metro.sound = clicks;
    metro.onTick = (t) => {
      let st = songStartAt(t.time);
      let b = (t.time - st) / spb;
      if (loopOn && loopRange && b >= loopRange.end - 1e-6) {
        st += (loopRange.end - loopRange.start) * spb;
        segments.push({ at: t.time - 0.001, start: st });
        b = (t.time - st) / spb;
      }
      if (accompany && b >= 0) {
        const ev = [...s.events].reverse().find((e) => e.start <= b + 1e-6);
        const shape = ev ? chordShape(ev.chord, inst) : null;
        if (shape) strumAt(shapeMidis(shape, $prefs.lowG, inst), t.time, false, Math.round(b) % s.beatsPerBar === 0 ? 0.5 : 0.32);
      }
    };
    metro.start(0.1);
    playing = true;
    void lockScreen();
    loop();
  }

  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      const now = audio().currentTime;
      const st = songStartAt(now);
      const p = (now - st) / spb;
      if (p < 0) {
        countIn = Math.ceil(-p - 1e-6);
        pos = -1;
      } else {
        countIn = 0;
        pos = p;
        if (!loopOn && p >= s.totalBeats) {
          stop(true);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function stop(end = false) {
    metro.stop();
    cancelAnimationFrame(raf);
    playing = false;
    countIn = 0;
    if (end) {
      finished = true;
      pos = -1;
    }
    void unlockScreen();
  }
  function toggle() {
    if (playing) stop();
    else play();
  }
  function restart() {
    const was = playing;
    stop();
    pos = -1;
    finished = false;
    if (was) play();
  }

  // Changer le tempo ou la tonalité en jouant : on repart du même endroit.
  $effect(() => {
    bpm;
    semis;
    untrack(() => {
      if (!playing) return;
      const keep = pos;
      stop();
      pos = keep;
      play();
    });
  });
  $effect(() => {
    metro.sound = clicks;
  });

  async function lockScreen() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen');
    } catch {
      /* non supporté ou refusé : pas grave */
    }
  }
  async function unlockScreen() {
    try { await wake?.release(); } catch { /* rien */ }
    wake = null;
  }
  function onVisibility() {
    if (playing && document.visibilityState === 'visible') void lockScreen();
  }

  // Défilement : la ligne en cours reste au milieu de l'écran.
  let lineEls: HTMLElement[] = $state([]);
  let lastLine = -1;
  $effect(() => {
    const line = current && pos >= 0 ? current.line : -1;
    if (line === lastLine || line < 0) return;
    lastLine = line;
    lineEls[line]?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  });

  function pickLine(i: number) {
    if (loopA === null || (loopA !== null && loopB !== null)) {
      loopA = i;
      loopB = null;
      loopOn = true;
    } else {
      loopB = i;
    }
  }
  function clearLoop() {
    loopA = loopB = null;
    loopOn = false;
  }
  function seekLine(i: number) {
    const span = lineSpans.get(i);
    if (!span) return;
    const was = playing;
    stop();
    pos = span.start;
    if (was) play();
  }

  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, select')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    }
  }

  const keyName = $derived(s.key ? chordFrName(s.key).replace(' majeur', '') : '');
  function lineIsPast(i: number) {
    return pos >= 0 && current && i < current.line;
  }
  const segActive = (l: Line, k: number) => l.segments[k].event !== undefined && l.segments[k].event === activeIndex;

  onDestroy(() => {
    stop();
    metro.onTick = null;
  });
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onvisibilitychange={onVisibility} />

<div class="player">
  <!-- Barre de contrôle -->
  <div class="controls" role="toolbar" aria-label="Contrôles du lecteur">
    <div class="group main">
      <button class="btn play" onclick={toggle} aria-pressed={playing}>
        {#if playing}
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" /></svg>
          Pause
        {:else}
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5l9 5.5-9 5.5z" fill="currentColor" /></svg>
          {pos > 0 ? 'Reprendre' : 'Jouer'}
        {/if}
      </button>
      <button class="btn-quiet" onclick={restart} aria-label="Revenir au début">Début</button>
    </div>

    <label class="group tempo">
      <span class="kicker">Tempo <span class="mono val">{tempoPct} % · {bpm}</span></span>
      <input type="range" min="40" max="100" step="5" bind:value={tempoPct} aria-valuetext="{tempoPct} pour cent, {bpm} battements par minute" />
    </label>

    <div class="group transpose" role="group" aria-label="Transposition">
      <span class="kicker">Tonalité <span class="mono val">{keyName}{semis ? ` (${semis > 0 ? '+' : ''}${semis})` : ''}</span></span>
      <div class="row">
        <button class="chip" onclick={() => (semis = Math.max(-6, semis - 1))} aria-label="Descendre d'un demi-ton">−½</button>
        <button class="chip" onclick={() => (semis = Math.min(6, semis + 1))} aria-label="Monter d'un demi-ton">+½</button>
        {#if suggestion.semis !== semis}
          <button class="chip easy" onclick={() => (semis = suggestion.semis)}>
            Plus facile en {chordFrName(parseChordPro(song.source, true, suggestion.semis, inst).key).replace(' majeur', '')}
          </button>
        {:else if semis !== 0}
          <button class="chip" onclick={() => (semis = 0)}>Tonalité d'origine ({chordFrName(original.key).replace(' majeur', '')})</button>
        {/if}
      </div>
    </div>

    <div class="group opts">
      <label class="check"><input type="checkbox" bind:checked={clicks} /> Métronome</label>
      <label class="check"><input type="checkbox" bind:checked={accompany} /> Accompagnement</label>
    </div>
  </div>

  <div class="stage">
    <!-- Paroles -->
    <div class="sheet" aria-label="Paroles et accords">
      {#if loopRange}
        <p class="loopbar small">
          <span class="mono">Boucle {String(lineSpans.get(loopRange.from)?.n).padStart(2, '0')}–{String(lineSpans.get(loopRange.to)?.n).padStart(2, '0')}</span>
          {#if loopB === null}<span class="muted">· touche une autre ligne pour finir la boucle</span>{/if}
          <button class="linkish" onclick={clearLoop}>Retirer la boucle</button>
        </p>
      {:else}
        <p class="small muted hint">Astuce : touche le numéro d'une ligne pour faire une boucle. Touche une ligne pour y sauter.</p>
      {/if}

      {#each s.lines as line, i}
        {#if line.kind === 'section'}
          <h3 class="section-label" class:chorus={line.chorus}>{line.label}</h3>
        {:else if line.kind === 'comment'}
          <p class="comment hand">{line.segments[0]?.text}</p>
        {:else if line.kind === 'blank'}
          <div class="blank"></div>
        {:else}
          {@const span = lineSpans.get(i)}
          {@const inLoop = loopRange && i >= loopRange.from && i <= loopRange.to}
          <div
            class="line"
            class:active={current && pos >= 0 && current.line === i}
            class:past={lineIsPast(i)}
            class:chorus={line.chorus}
            class:inloop={inLoop}
            bind:this={lineEls[i]}
          >
            {#if span}
              <button class="lnum mono" onclick={() => pickLine(i)} aria-label="Boucle sur la ligne {span.n}">{String(span.n).padStart(2, '0')}</button>
            {:else}
              <span class="lnum"></span>
            {/if}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="words" onclick={() => seekLine(i)}>
              {#each line.segments as seg, k}
                <span class="seg">
                  <span class="ch mono" class:on={segActive(line, k)}>{seg.chord ?? ''}</span>
                  <span class="tx">{seg.text || (seg.chord ? ' ' : '')}</span>
                </span>
              {/each}
            </div>
          </div>
        {/if}
      {/each}

      {#if finished}
        <div class="end">
          <p class="hand big">Fin. Encore une ?</p>
          <div class="row">
            <button class="btn" onclick={() => { finished = false; play(); }}>Rejouer</button>
            <button class="btn-quiet" onclick={() => toggleKnownSong(song.id, true)} disabled={known}>{known ? 'Notée dans tes chansons' : 'Je sais la jouer'}</button>
          </div>
        </div>
      {/if}
    </div>

    <!-- Accord en cours, accord suivant -->
    <aside class="now" aria-live="polite" aria-atomic="false">
      <div class="beats" aria-hidden="true">
        {#each Array(s.beatsPerBar) as _, b}
          <span class="beat" class:on={beatInBar === b} class:one={b === 0}></span>
        {/each}
      </div>
      {#if countIn > 0}
        <p class="countin mono" aria-label="Décompte {countIn}">{countIn}</p>
      {/if}
      <div class="pair">
        <div class="cur">
          <span class="kicker">Maintenant</span>
          {#if current}<ChordDiagram name={current.chord} size="lg" />{/if}
        </div>
        <div class="nxt">
          <span class="kicker">
            Ensuite
            {#if countdown !== null}<span class="cd mono" aria-label="changement dans {countdown} temps">dans {countdown}</span>{/if}
          </span>
          {#if nextEvent}<ChordDiagram name={nextEvent.chord} size="md" playable={false} />{:else}<p class="muted small">Dernier accord.</p>{/if}
        </div>
      </div>
      <div class="foot-row">
        <p class="strum mono" aria-label="Rythme conseillé">{s.strum}</p>
        <label class="check known"><input type="checkbox" checked={known} onchange={() => toggleKnownSong(song.id)} /> Je sais la jouer</label>
      </div>
    </aside>
  </div>
</div>

<style>
  .controls {
    display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: end;
    padding: 1rem 0 1.25rem; border-bottom: 1px solid var(--rule);
  }
  .group { display: flex; flex-direction: column; gap: 0.25rem; }
  .group.main { flex-direction: row; gap: 0.5rem; }
  .play { min-width: 8.5rem; }
  .tempo { min-width: 200px; flex: 1 1 200px; max-width: 320px; }
  .val { color: var(--ink); }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .easy { border-color: var(--accent); color: var(--accent-text); }
  .opts { flex-direction: row; flex-wrap: wrap; gap: 0.25rem 1rem; }
  .check { display: inline-flex; align-items: center; gap: 0.45rem; min-height: 44px; font-size: var(--step--1); }

  .stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; padding-top: 1rem; }
  .now {
    order: -1; position: sticky; top: var(--header-h, 57px); z-index: 5;
    background: var(--paper); border-bottom: 1px solid var(--rule);
    padding: 0.5rem 0 0.75rem; display: grid; gap: 0.25rem;
  }
  .pair { display: flex; gap: 1rem; align-items: flex-start; justify-content: center; }
  .pair :global(.lg) { width: 104px; }
  .pair :global(.md) { width: 76px; opacity: 0.8; }
  .foot-row { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0 1.25rem; }
  .cur, .nxt { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; }
  .cd { color: var(--accent-text); margin-left: 0.3rem; }
  .beats { display: flex; gap: 6px; justify-content: center; }
  .beat { width: 8px; height: 8px; border-radius: 50%; border: 1px solid var(--ink); transition: background-color 80ms linear; }
  .beat.one { border-width: 2px; }
  .beat.on { background: var(--ink); }
  .countin { position: absolute; right: 0; top: 0.25rem; font-size: 2.6rem; line-height: 1; color: var(--accent-text); }
  .strum { text-align: center; color: var(--ink-2); letter-spacing: 0.15em; font-size: var(--step--1); }
  .known { justify-content: center; }

  @media (min-width: 900px) {
    .stage { grid-template-columns: minmax(0, 1fr) 300px; gap: 3rem; }
    .now { order: 0; top: calc(var(--header-h, 57px) + 24px); align-self: start; border: 0; border-left: 1px solid var(--rule); padding: 0 0 0 1.75rem; gap: 1rem; }
    .pair { flex-direction: column; align-items: center; }
    .pair :global(.lg) { width: 200px; }
    .pair :global(.md) { width: 132px; }
    .countin { font-size: 4rem; }
    .foot-row { flex-direction: column; gap: 0.5rem; }
  }

  .sheet { min-width: 0; padding-bottom: 40vh; }
  .hint { margin-bottom: 1rem; }
  .loopbar { display: flex; flex-wrap: wrap; gap: 0.5rem 0.75rem; align-items: center; margin-bottom: 1rem; }
  .linkish { background: none; border: 0; color: var(--accent-text); text-decoration: underline; cursor: pointer; min-height: 44px; padding: 0; }
  .section-label {
    font-family: var(--mono); font-size: var(--step--1); font-weight: 400; color: var(--wood);
    margin: 1.75rem 0 0.5rem; letter-spacing: 0.02em;
  }
  .comment { margin: 0.75rem 0 0.25rem 2.6rem; }
  .blank { height: 0.6rem; }
  .line {
    display: grid; grid-template-columns: 2.2rem minmax(0, 1fr); gap: 0.4rem; align-items: end;
    padding: 0.15rem 0; position: relative;
    transition: opacity var(--mid) var(--ease);
  }
  .line.chorus .words { padding-left: 1rem; border-left: 1px solid var(--rule); }
  .line.past { opacity: 0.42; }
  .line.inloop::before { content: ''; position: absolute; left: -0.6rem; top: 0.2rem; bottom: 0.2rem; width: 2px; background: var(--accent); }
  .lnum {
    align-self: end; background: none; border: 0; padding: 0; min-height: 32px; min-width: 2rem;
    color: var(--ink-2); font-size: 0.72rem; text-align: left; cursor: pointer;
  }
  .lnum:hover { color: var(--accent-text); }
  .words { display: flex; flex-wrap: wrap; cursor: pointer; font-size: clamp(1.1rem, 1rem + 0.6vw, 1.45rem); font-family: var(--serif); font-variation-settings: 'opsz' 24; line-height: 1.25; }
  .seg { display: inline-flex; flex-direction: column; }
  .ch { font-size: 0.8rem; min-height: 1.25rem; color: var(--wood); font-weight: 500; padding-right: 0.4em; transition: color var(--fast) var(--ease); }
  .ch.on { color: var(--accent-text); text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 2px; }
  .tx { white-space: pre-wrap; }
  .line.active .tx { color: var(--ink); }
  .line.active .lnum { color: var(--accent-text); }
  .end { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--rule); display: grid; gap: 0.75rem; }
  .big { font-size: var(--step-2); }
</style>
