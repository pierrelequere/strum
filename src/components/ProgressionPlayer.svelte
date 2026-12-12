<script lang="ts">
  // Une grille d'accords qui se joue en boucle : une case par mesure, la mesure en cours en surbrillance.
  // Rythmiques : pop (bas, bas-haut, haut, bas-haut), rock (8 coups vers le bas), shuffle (croches inégales).
  import { onDestroy, untrack } from 'svelte';
  import ChordDiagram from './ChordDiagram.svelte';
  import { Metronome, strumAt, audio } from '../lib/audio';
  import { chordShape, shapeMidis, type Instrument } from '../lib/theory';

  let {
    bars,
    bpm: startBpm = 90,
    swing = false,
    strum = 'pop',
    label = '',
    instrument,
    lowG = false
  }: { bars: string[]; bpm?: number; swing?: boolean; strum?: 'pop' | 'rock' | 'shuffle'; label?: string; instrument: Instrument; lowG?: boolean } = $props();

  // 8 croches par mesure : D = bas, U = haut, '' = silence
  const PATTERNS = {
    pop: ['D', '', 'D', 'U', '', 'U', 'D', 'U'],
    rock: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D'],
    shuffle: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U']
  } as const;
  let bpm = $state(untrack(() => startBpm));
  let playing = $state(false);
  let current = $state(-1);
  const metro = new Metronome();
  let raf = 0;
  const unique = $derived([...new Set(bars)]);

  function start() {
    const pattern = PATTERNS[strum];
    const beat = () => 60 / bpm;
    metro.bpm = bpm;
    metro.beatsPerBar = 4;
    metro.subdivision = 2;
    metro.sound = true;
    metro.onTick = (t) => {
      const step = (t.beat % 4) * 2 + t.sub;
      const bar = Math.floor(t.beat / 4) % bars.length;
      const dir = pattern[step];
      if (!dir) return;
      const shape = chordShape(bars[bar], instrument);
      if (!shape) return;
      // shuffle : la deuxième croche de chaque temps arrive plus tard (aux deux tiers du temps)
      const when = swing && t.sub === 1 ? t.time + beat() / 6 : t.time;
      const accent = strum === 'rock' ? (step === 2 || step === 6 ? 0.55 : 0.38) : t.sub === 0 ? 0.5 : 0.34;
      strumAt(shapeMidis(shape, lowG, instrument), when, dir === 'U', accent);
    };
    audio();
    metro.start();
    playing = true;
    const loop = () => {
      const t = metro.current();
      if (t) current = Math.floor(t.beat / 4) % bars.length;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    metro.stop();
    cancelAnimationFrame(raf);
    playing = false;
    current = -1;
  }
  $effect(() => {
    bpm; instrument;
    untrack(() => { if (playing) { stop(); start(); } });
  });
  onDestroy(stop);
</script>

<figure class="prog">
  {#if label}<figcaption><strong>{label}</strong>{swing ? ' · en shuffle' : ''}</figcaption>{/if}
  <div class="bars" role="list" aria-label="Grille : {bars.join(', ')}">
    {#each bars as c, i}
      <div class="bar" class:on={current === i} role="listitem"><span class="mono">{c}</span><span class="small muted">{i + 1}</span></div>
    {/each}
  </div>
  <div class="ctl">
    <button class="btn" onclick={() => (playing ? stop() : start())}>{playing ? 'Arrêter' : 'Jouer la grille'}</button>
    <label class="tempo">
      <span class="kicker">Tempo <span class="mono">{bpm}</span></span>
      <input type="range" min="50" max="160" step="5" bind:value={bpm} />
    </label>
  </div>
  <div class="diagrams">
    {#each unique as name (name + instrument)}<ChordDiagram {name} size="sm" {instrument} />{/each}
  </div>
</figure>

<style>
  .prog { margin: 0; display: grid; gap: 0.75rem; padding: 1rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .bars { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; max-width: 560px; }
  .bar { display: flex; justify-content: space-between; align-items: baseline; padding: 0.6rem 0.7rem; border: 1px solid var(--rule); }
  .bar .mono { font-size: 1.15rem; color: var(--wood); }
  .bar.on { background: var(--ink); border-color: var(--ink); }
  .bar.on .mono, .bar.on .muted { color: var(--paper); }
  .ctl { display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; align-items: end; }
  .tempo { display: grid; min-width: 160px; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 0.75rem; }
</style>
