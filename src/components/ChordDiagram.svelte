<script lang="ts">
  // Diagramme d'accord, comme dans une vieille méthode imprimée.
  // Cordes verticales G C E A, sillet en haut, doigts numérotés en couleur.
  import { chordShape, chordFrName, shapeLabel, shapeMidis, STRINGS, type Shape } from '../lib/theory';
  import { playChord } from '../lib/audio';
  import { prefs } from '../lib/stores';

  interface Props {
    name: string;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    playable?: boolean;
    showName?: boolean;
    showFr?: boolean;
    shape?: Shape | null;
    lefty?: boolean;
    caption?: string;
  }
  let { name, size = 'md', playable = true, showName = true, showFr = false, shape, lefty, caption }: Props = $props();

  const s = $derived(shape === undefined ? chordShape(name) : shape);
  const mirror = $derived(lefty ?? $prefs.lefty);
  const label = $derived(shapeLabel(name, s, mirror));
  const frets = 5;
  const W = 120;
  const top = 32;
  const step = 23;
  const xs = [24, 48, 72, 96];
  const X = (i: number) => (mirror ? W - xs[i] : xs[i]);
  const base = $derived(s?.baseFret ?? 1);
  const Y = (f: number) => top + (f - base + 0.5) * step;
  const order = $derived(mirror ? [3, 2, 1, 0] : [0, 1, 2, 3]);

  let ringing = $state<number | null>(null);
  let timers: number[] = [];

  function play() {
    if (!s) return;
    const midis = shapeMidis(s, $prefs.lowG);
    playChord(midis);
    timers.forEach(clearTimeout);
    const strings = s.frets.map((f, i) => (f < 0 ? -1 : i)).filter((i) => i >= 0);
    timers = strings.map((i, k) => window.setTimeout(() => (ringing = i), 30 + k * 320));
    timers.push(window.setTimeout(() => (ringing = -2), 30 + strings.length * 320 + 350));
    timers.push(window.setTimeout(() => (ringing = null), 30 + strings.length * 320 + 900));
  }
</script>

{#snippet diagram()}
  <svg viewBox="0 0 {W} 178" class="svg" role="img" aria-label={label} focusable="false">
    {#if s}
      <!-- cases -->
      {#each Array(frets + 1) as _, k}
        <line x1={xs[0]} x2={xs[3]} y1={top + k * step} y2={top + k * step} class="fret" />
      {/each}
      {#if base === 1}
        <rect x={xs[0] - 1.5} y={top - 4.5} width={xs[3] - xs[0] + 3} height="5" class="nut" />
      {:else}
        <text x={mirror ? W - 6 : 6} y={top + step * 0.5 + 4} class="basefret" text-anchor={mirror ? 'end' : 'start'}>{base}</text>
      {/if}
      <!-- cordes -->
      {#each xs as _, i}
        <line
          x1={X(i)} x2={X(i)} y1={top} y2={top + frets * step}
          class="string" class:ring={ringing === i || ringing === -2}
        />
      {/each}
      <!-- à vide / étouffées -->
      {#each s.frets as f, i}
        {#if f === 0}
          <circle cx={X(i)} cy={top - 14} r="4.6" class="open" />
        {:else if f < 0}
          <path d="M{X(i) - 4.2} {top - 18.2} l8.4 8.4 M{X(i) + 4.2} {top - 18.2} l-8.4 8.4" class="muted" />
        {/if}
      {/each}
      <!-- barré -->
      {#if s.barre}
        {@const b = s.barre}
        {@const x1 = Math.min(X(b.from), X(b.to))}
        {@const x2 = Math.max(X(b.from), X(b.to))}
        <rect x={x1 - 9.5} y={Y(b.fret) - 9.5} width={x2 - x1 + 19} height="19" rx="9.5" class="dot f{b.finger}" />
        <text x={(x1 + x2) / 2} y={Y(b.fret) + 4} class="fnum">{b.finger}</text>
      {/if}
      <!-- doigts -->
      {#each s.frets as f, i}
        {#if f > 0 && !(s.barre && s.fingers[i] === s.barre.finger && f === s.barre.fret)}
          <circle cx={X(i)} cy={Y(f)} r="9.5" class="dot f{s.fingers[i] || 1}" />
          <text x={X(i)} y={Y(f) + 4} class="fnum">{s.fingers[i] || ''}</text>
        {/if}
      {/each}
      <!-- noms des cordes -->
      {#each order as i}
        <text x={X(i)} y={top + frets * step + 18} class="sname">{STRINGS[i].name}{i === 0 && $prefs.lowG ? '₃' : ''}</text>
      {/each}
    {:else}
      <text x="60" y="95" class="sname">?</text>
    {/if}
  </svg>
{/snippet}

<figure class="chord {size}" class:has-name={showName}>
  {#if showName}
    <figcaption class="name">
      <span class="sym">{name}</span>
      {#if showFr}<span class="fr">{chordFrName(name)}</span>{/if}
    </figcaption>
  {/if}
  {#if playable && s}
    <button type="button" class="hit" onclick={play} aria-label="Écouter. {label}">
      {@render diagram()}
    </button>
  {:else}
    {@render diagram()}
  {/if}
  {#if caption}<p class="cap small muted">{caption}</p>{/if}
</figure>

<style>
  .chord { margin: 0; display: inline-flex; flex-direction: column; align-items: center; gap: 0.2rem; }
  .xs { width: 64px; }
  .sm { width: 92px; }
  .md { width: 132px; }
  .lg { width: 200px; }
  .xl { width: min(300px, 70vw); }
  .name { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
  .sym { font-family: var(--serif); font-variation-settings: 'opsz' 72; font-weight: 500; font-size: 1.35em; }
  .xs .sym { font-size: 0.95em; }
  .sm .sym { font-size: 1.1em; }
  .lg .sym { font-size: 2em; }
  .xl .sym { font-size: 2.6em; }
  .fr { font-size: var(--step--1); color: var(--ink-2); }
  .hit {
    display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer;
    border-radius: 4px; transition: background-color var(--fast) var(--ease);
  }
  .hit:hover { background: color-mix(in srgb, var(--paper-2) 70%, transparent); }
  .hit:active .svg { transform: scale(0.985); }
  .svg { display: block; width: 100%; height: auto; overflow: visible; transition: transform var(--fast) var(--ease); }
  .fret { stroke: var(--ink); stroke-width: 1; opacity: 0.55; }
  .nut { fill: var(--ink); }
  .string { stroke: var(--ink); stroke-width: 1.15; transition: stroke-width var(--fast) var(--ease), stroke var(--fast) var(--ease); }
  .string.ring { stroke: var(--accent); stroke-width: 2.4; }
  .open { fill: none; stroke: var(--ink); stroke-width: 1.3; }
  .muted { stroke: var(--ink); stroke-width: 1.4; stroke-linecap: round; }
  .dot { stroke: var(--paper); stroke-width: 1.2; }
  .f1 { fill: var(--f1); }
  .f2 { fill: var(--f2); }
  .f3 { fill: var(--f3); }
  .f4 { fill: var(--f4); }
  .fnum { fill: var(--dot-ink); font: 500 11px var(--mono); text-anchor: middle; pointer-events: none; }
  .sname { fill: var(--ink-2); font: 400 11px var(--mono); text-anchor: middle; }
  .basefret { fill: var(--ink-2); font: 500 11px var(--mono); }
  .cap { text-align: center; max-width: 22ch; }
  @media (prefers-reduced-motion: reduce) { .string.ring { stroke-width: 1.15; } }
</style>
