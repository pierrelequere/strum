<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { Metronome } from '../lib/audio';

  let bpm = $state(80);
  let beats = $state(4);
  let running = $state(false);
  let beat = $state(-1);
  const m = new Metronome();
  let raf = 0;
  let taps: number[] = [];

  function start() {
    m.bpm = bpm;
    m.beatsPerBar = beats;
    m.subdivision = 1;
    m.start();
    running = true;
    const tick = () => {
      const t = m.current();
      beat = t ? t.beat % beats : -1;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    m.stop();
    cancelAnimationFrame(raf);
    running = false;
    beat = -1;
  }
  $effect(() => {
    bpm;
    beats;
    untrack(() => {
      m.bpm = bpm;
      if (running && m.beatsPerBar !== beats) {
        stop();
        start();
      }
    });
  });
  function tap() {
    const now = performance.now();
    taps = [...taps.filter((t) => now - t < 2500), now];
    if (taps.length >= 2) {
      const gaps = taps.slice(1).map((t, i) => t - taps[i]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      bpm = Math.max(40, Math.min(220, Math.round(60000 / avg)));
    }
  }
  const name = $derived(bpm < 60 ? 'Largo' : bpm < 76 ? 'Adagio' : bpm < 108 ? 'Andante' : bpm < 120 ? 'Moderato' : bpm < 156 ? 'Allegro' : 'Presto');
  onDestroy(stop);
</script>

<div class="metro">
  <div class="top">
    <p class="bpm mono" aria-live="off">{bpm}<span class="small">bpm</span></p>
    <p class="hand">{name}</p>
  </div>
  <div class="dots" aria-hidden="true">
    {#each Array(beats) as _, i}
      <span class:on={beat === i} class:one={i === 0}></span>
    {/each}
  </div>
  <label class="slider">
    <span class="visually-hidden">Tempo en battements par minute</span>
    <input type="range" min="40" max="220" bind:value={bpm} />
  </label>
  <div class="row">
    <button class="btn" onclick={() => (running ? stop() : start())} aria-pressed={running}>{running ? 'Arrêter' : 'Démarrer'}</button>
    <button class="chip" onclick={() => (bpm = Math.max(40, bpm - 1))} aria-label="Moins un">−1</button>
    <button class="chip" onclick={() => (bpm = Math.min(220, bpm + 1))} aria-label="Plus un">+1</button>
    <button class="btn-quiet" onclick={tap}>Taper le tempo</button>
  </div>
  <div class="row" role="group" aria-label="Temps par mesure">
    {#each [2, 3, 4, 6] as n}
      <button class="chip mono" aria-pressed={beats === n} onclick={() => (beats = n)}>{n}/4</button>
    {/each}
  </div>
  <p class="small muted">Les clics sont planifiés sur l'horloge audio : ils restent réguliers même si la page rame.</p>
</div>

<style>
  .metro { display: grid; gap: 1rem; max-width: 520px; }
  .top { display: flex; align-items: baseline; gap: 1rem; }
  .bpm { font-size: var(--step-4); line-height: 1; }
  .bpm .small { margin-left: 0.3rem; color: var(--ink-2); }
  .dots { display: flex; gap: 0.6rem; }
  .dots span { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--ink); transition: background-color 60ms linear; }
  .dots span.one { border-width: 2px; }
  .dots span.on { background: var(--ink); }
  .dots span.on.one { background: var(--accent); border-color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
</style>
