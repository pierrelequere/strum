<script lang="ts">
  // Éditeur de tablature d'une mesure : cordes (aiguë en haut) × croches.
  // Clavier : chiffres pour la case, flèches pour se déplacer, Retour arrière pour effacer.
  import { tick } from 'svelte';
  import { TUNINGS } from '../lib/theory';
  import { playNote } from '../lib/audio';
  import { prefs } from '../lib/stores';
  import { noteMidi, stepsPerBar, type Bar, type Composition } from '../lib/studio';

  interface Props {
    comp: Composition;
    bar: Bar;
    barNumber: number;
    playStep?: number; // pas en cours de lecture dans cette mesure (-1 sinon)
    onchange: () => void;
  }
  let { comp, bar, barNumber, playStep = -1, onchange }: Props = $props();

  const strings = $derived(TUNINGS[comp.instrument]);
  const order = $derived(strings.map((_, i) => strings.length - 1 - i)); // aiguë en haut
  const steps = $derived(stepsPerBar(comp));
  let cur = $state({ step: 0, string: 0 });
  let typed = '';
  let typedAt = 0;
  let grid: HTMLElement;

  function set(step: number, string: number, fret: number | null) {
    bar.tab[step][string] = fret;
    onchange();
    if (fret !== null) playNote(noteMidi(comp, string, fret, $prefs.lowG), 0, 0.8);
  }
  function digit(d: number) {
    const now = performance.now();
    // Deux chiffres tapés vite = une case à deux chiffres (10, 12…)
    if (typed && now - typedAt < 700 && Number(typed + d) <= 24) typed = typed + d;
    else typed = String(d);
    typedAt = now;
    set(cur.step, cur.string, Number(typed));
  }
  async function move(ds: number, dstr: number, focus = true) {
    cur = {
      step: (cur.step + ds + steps) % steps,
      string: Math.max(0, Math.min(strings.length - 1, cur.string + dstr))
    };
    typed = '';
    if (focus) {
      await tick();
      grid?.querySelector<HTMLElement>('.sel')?.focus();
    }
  }
  function onKey(e: KeyboardEvent) {
    if (/^[0-9]$/.test(e.key)) { digit(Number(e.key)); e.preventDefault(); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { set(cur.step, cur.string, null); typed = ''; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { move(1, 0); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { move(-1, 0); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { move(0, 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { move(0, -1); e.preventDefault(); }
  }
  function pick(step: number, string: number) {
    cur = { step, string };
    typed = '';
    const f = bar.tab[step][string];
    if (f !== null) playNote(noteMidi(comp, string, f, $prefs.lowG), 0, 0.8);
  }
  const count = (s: number) => (s % 2 === 0 ? String(s / 2 + 1) : 'et');
</script>

<div class="tab">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="grid" bind:this={grid} role="grid" tabindex="-1" aria-label="Tablature de la mesure {barNumber}" style="--steps:{steps}" onkeydown={onKey}>
    <div class="head" role="row">
      <span class="sn" role="columnheader"></span>
      {#each Array(steps) as _, s}<span class="cnt mono" class:on={playStep === s} role="columnheader">{count(s)}</span>{/each}
    </div>
    {#each order as k}
      <div class="line" role="row">
        <span class="sn mono" role="rowheader">{strings[k].name}</span>
        {#each Array(steps) as _, s}
          {@const f = bar.tab[s][k]}
          <button
            role="gridcell"
            class="cell mono"
            class:sel={cur.step === s && cur.string === k}
            class:play={playStep === s}
            class:beat={s % 2 === 0}
            tabindex={cur.step === s && cur.string === k ? 0 : -1}
            aria-label="Temps {count(s)}, corde {strings[k].fr} : {f === null ? 'rien' : 'case ' + f}"
            onclick={() => pick(s, k)}
          >{#if f !== null}<span class="fn">{f}</span>{/if}</button>
        {/each}
      </div>
    {/each}
  </div>

  <div class="pad" role="group" aria-label="Choisir une case">
    {#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as n}
      <button class="key mono" onclick={() => { set(cur.step, cur.string, n); grid?.querySelector<HTMLElement>('.sel')?.focus(); }}>{n}</button>
    {/each}
    <button class="key" onclick={() => set(cur.step, cur.string, null)} aria-label="Effacer la note">Effacer</button>
    <button class="key" onclick={() => move(-1, 0)} aria-label="Pas précédent">←</button>
    <button class="key" onclick={() => move(1, 0)} aria-label="Pas suivant">→</button>
  </div>
  <p class="small muted">Touche une case de la grille, puis un numéro (la case du manche). Au clavier : chiffres, flèches, Retour arrière.</p>
</div>

<style>
  .tab { display: grid; gap: 0.6rem; }
  .grid { display: grid; gap: 0; overflow-x: auto; padding-bottom: 0.25rem; }
  .head, .line { display: grid; grid-template-columns: 1.6rem repeat(var(--steps), minmax(34px, 1fr)); align-items: center; }
  .cnt { font-size: 0.7rem; color: var(--ink-2); text-align: center; padding-bottom: 0.2rem; }
  .cnt.on { color: var(--accent-text); }
  .sn { font-size: 0.75rem; color: var(--ink-2); }
  .cell {
    height: 34px; min-width: 34px; border: 0; cursor: pointer; padding: 0;
    font-size: 0.9rem; color: var(--ink);
    /* la corde : un trait au milieu de chaque case */
    background: linear-gradient(var(--ink), var(--ink)) center / 100% 1px no-repeat;
  }
  .cell.beat { box-shadow: inset 1px 0 0 var(--rule); }
  .fn { display: inline-block; min-width: 1.4em; padding: 0 0.15em; background: var(--paper); font-weight: 500; line-height: 1.3; }
  .cell.sel { outline: 2px solid var(--accent); outline-offset: -2px; }
  .cell.play { background-color: color-mix(in srgb, var(--accent) 16%, var(--paper)); }
  .cell.play .fn { background: transparent; }
  .pad { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .key { min-width: 44px; min-height: 44px; border: 1px solid var(--rule-strong); background: transparent; cursor: pointer; font-size: 0.9rem; color: var(--ink); }
  .key:hover { background: var(--paper-2); }
</style>
