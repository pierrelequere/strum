<script lang="ts">
  // Une gamme sur le manche : les notes à jouer, la fondamentale en couleur, et un bouton pour l'écouter.
  import { onDestroy } from 'svelte';
  import { TUNINGS, stringMidi, type Instrument } from '../lib/theory';
  import { audio, playNote } from '../lib/audio';
  import type { Pos } from '../lib/courses';

  let { name, root, positions, instrument, lowG = false }: { name: string; root: string; positions: Pos[]; instrument: Instrument; lowG?: boolean } = $props();

  const FR = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const strings = $derived(TUNINGS[instrument]);
  const midiOf = (p: Pos) => stringMidi(p[0], lowG, instrument) + p[1];
  const minFret = $derived(Math.max(0, Math.min(...positions.map((p) => p[1])) - (Math.min(...positions.map((p) => p[1])) > 0 ? 1 : 0)));
  const maxFret = $derived(Math.max(minFret + 4, ...positions.map((p) => p[1])));
  const frets = $derived(Array.from({ length: maxFret - minFret + 1 }, (_, i) => minFret + i));
  const ordered = $derived([...positions].sort((a, b) => midiOf(a) - midiOf(b)));

  let active = $state(-1);
  let timers: number[] = [];
  function play() {
    stop();
    const ac = audio();
    const seq = [...ordered, ...ordered.slice(0, -1).reverse()];
    const t0 = ac.currentTime + 0.05, step = 0.42;
    seq.forEach((p, i) => {
      playNote(midiOf(p), t0 + i * step, 0.8);
      timers.push(window.setTimeout(() => (active = positions.indexOf(p)), (0.05 + i * step) * 1000));
    });
    timers.push(window.setTimeout(() => (active = -1), (0.05 + seq.length * step) * 1000));
  }
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    active = -1;
  }
  onDestroy(stop);
  const isRoot = (p: Pos) => ((midiOf(p) % 12) + 12) % 12 === PC[root];
</script>

<figure class="scale">
  <figcaption><strong>{name}</strong> <span class="small muted">· {ordered.length} notes, de la plus grave à la plus aiguë</span></figcaption>
  <div class="neck" style="--n: {frets.length}" role="img" aria-label="{name} : {ordered.map((p) => `corde de ${strings[p[0]].fr} case ${p[1]}`).join(', ')}">
    <div class="row head" aria-hidden="true">
      <span></span>
      {#each frets as f}<span class="small mono muted">{f === 0 ? 'à vide' : f}</span>{/each}
    </div>
    {#each [...strings.keys()].reverse() as si}
      <div class="row" aria-hidden="true">
        <span class="small mono muted">{strings[si].name}</span>
        {#each frets as f}
          {@const k = positions.findIndex((p) => p[0] === si && p[1] === f)}
          <span class="cell" class:nut={f === 0}>
            {#if k >= 0}
              <button class="dot" class:root={isRoot(positions[k])} class:on={active === k} onclick={() => playNote(midiOf(positions[k]))} tabindex="-1">
                {FR[((midiOf(positions[k]) % 12) + 12) % 12]}
              </button>
            {/if}
          </span>
        {/each}
      </div>
    {/each}
  </div>
  <div class="ctl">
    <button class="btn" onclick={play}>Écouter la gamme</button>
    <span class="small muted">Touche une note pour l'entendre seule. En couleur : la fondamentale ({FR[PC[root]]}).</span>
  </div>
</figure>

<style>
  .scale { margin: 0; display: grid; gap: 0.6rem; }
  .neck { display: grid; gap: 2px; overflow-x: auto; padding: 0.5rem; background: var(--paper); border: 1px solid var(--rule); }
  .row { display: grid; grid-template-columns: 28px repeat(var(--n, 6), minmax(48px, 1fr)); gap: 2px; align-items: center; }
  .row.head span { text-align: center; }
  .cell { position: relative; height: 38px; display: grid; place-items: center; border-right: 2px solid var(--rule-strong); background: linear-gradient(var(--ink-2), var(--ink-2)) center / 100% 1px no-repeat; }
  .cell.nut { border-right-width: 4px; border-right-color: var(--ink); background: none; }
  .dot { min-width: 40px; height: 30px; border-radius: 15px; border: 1px solid var(--ink); background: var(--paper); color: var(--ink); font-size: 0.75rem; font-weight: 600; cursor: pointer; padding: 0 0.3rem; }
  .dot.root { background: var(--accent); border-color: var(--accent); color: var(--paper); }
  .dot.on { outline: 3px solid var(--ink); outline-offset: 1px; transform: scale(1.1); }
  .ctl { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; }
</style>
