<script lang="ts">
  // L'accord à jouer maintenant, le suivant, et la frise de tous les accords.
  // Sert au Lecteur, pour les fichiers Guitar Pro comme pour les enregistrements audio.
  import ChordDiagram from './ChordDiagram.svelte';
  import { chordDifficulty, chordFrName, parseChord, transposeChord, type Instrument } from '../lib/theory';

  export interface FollowEvent {
    at: number; // position, dans l'unité de `pos`
    name: string; // « N » = pas d'accord
    bar: number;
  }
  let {
    events,
    pos,
    beatLen,
    playing,
    instrument,
    ontoggle,
    onseek,
    capoAllowed = true
  }: {
    events: FollowEvent[];
    pos: number;
    beatLen: number; // durée d'un temps, dans l'unité de `pos`
    playing: boolean;
    instrument: Instrument;
    ontoggle: () => void;
    onseek: (at: number) => void;
    capoAllowed?: boolean;
  } = $props();

  function indexAt(at: number): number {
    let lo = 0, hi = events.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].at <= at + 1e-6) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }
  const idx = $derived(indexAt(pos));
  // Avant le début : on montre le premier vrai accord.
  const curIdx = $derived(idx >= 0 ? idx : Math.max(0, events.findIndex((e) => e.name !== 'N')));
  const current = $derived(events[curIdx] ?? null);
  const nextIdx = $derived.by(() => {
    for (let i = curIdx + 1; i < events.length; i++) if (events[i].name !== 'N' && events[i].name !== events[curIdx]?.name) return i;
    return -1;
  });
  const next = $derived(nextIdx >= 0 ? events[nextIdx] : null);
  const beatsToNext = $derived(next && beatLen > 0 ? Math.max(0, Math.ceil((next.at - pos) / beatLen)) : 0);

  // Capodastre : la case qui rend les accords les plus faciles (durée × difficulté).
  const weights = $derived.by(() => {
    const w = new Map<string, number>();
    events.forEach((e, i) => {
      if (e.name === 'N' || !parseChord(e.name)) return;
      const end = events[i + 1]?.at ?? e.at + beatLen * 4;
      w.set(e.name, (w.get(e.name) ?? 0) + Math.max(0, end - e.at));
    });
    return w;
  });
  const costAt = (capo: number) => {
    let c = 0;
    for (const [name, w] of weights) c += w * chordDifficulty(transposeChord(name, -capo), instrument);
    return c;
  };
  const bestCapo = $derived.by(() => {
    if (!capoAllowed || !weights.size) return 0;
    const base = costAt(0);
    let best = 0, bestCost = base;
    for (let k = 1; k <= 7; k++) {
      const c = costAt(k) * (1 + k * 0.02); // à difficulté égale, moins haut sur le manche
      if (c < bestCost) { best = k; bestCost = c; }
    }
    return bestCost < base * 0.8 ? best : 0;
  });
  let useCapo = $state(true);
  const capo = $derived(useCapo ? bestCapo : 0);
  const shown = (name: string) => (name === 'N' ? name : transposeChord(name, -capo));
  const unique = $derived([...new Set(events.filter((e) => e.name !== 'N').map((e) => shown(e.name)))]);

  let strip = $state<HTMLElement>();
  $effect(() => {
    idx;
    if (!playing) return;
    strip?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  });
  const label = (name: string) => (name === 'N' ? 'pas d’accord' : parseChord(name) ? chordFrName(name) : name);
</script>

{#if bestCapo}
  <div class="capo" role="group" aria-label="Capodastre">
    <label class="check small">
      <input type="checkbox" bind:checked={useCapo} />
      Avec un capodastre en case {bestCapo} : des accords plus faciles, qui sonnent comme l'original.
    </label>
  </div>
{/if}

<div class="follow" aria-live="polite">
  <div class="now">
    <span class="kicker">{playing ? 'Joue maintenant' : 'Premier accord'}</span>
    {#if current && current.name !== 'N' && parseChord(shown(current.name))}
      {#key shown(current.name) + instrument}
        <ChordDiagram name={shown(current.name)} size="lg" {instrument} showFr />
      {/key}
    {:else if current}
      <p class="big-name">{current.name === 'N' ? '—' : shown(current.name)}</p>
      {#if current.name === 'N'}<p class="small muted">pas d'accord ici</p>{/if}
    {/if}
  </div>
  <div class="next">
    {#if next}
      <span class="kicker">Ensuite{playing ? `, dans ${beatsToNext} temps` : ''}</span>
      {#if parseChord(shown(next.name))}
        {#key shown(next.name) + instrument}<ChordDiagram name={shown(next.name)} size="md" {instrument} />{/key}
      {:else}
        <p class="mid-name">{shown(next.name)}</p>
      {/if}
    {:else}
      <span class="kicker">Dernier accord</span>
    {/if}
    <button class="btn play" onclick={ontoggle}>{playing ? 'Pause' : 'Jouer'}</button>
  </div>
</div>

<div class="strip" bind:this={strip} role="group" aria-label="Les accords dans l'ordre. Touche un accord pour y aller.">
  {#each events as e, i}
    <button class="ev" class:none={e.name === 'N'} aria-current={i === curIdx} onclick={() => onseek(e.at)} aria-label="Mesure {e.bar} : {label(shown(e.name))}">
      <span class="mono">{e.name === 'N' ? '—' : shown(e.name)}</span>
      <span class="small muted">m. {e.bar}</span>
    </button>
  {/each}
</div>

<details class="all">
  <summary>Les {unique.length} accords du morceau{capo ? ` (capo ${capo})` : ''}</summary>
  <div class="diagrams">
    {#each unique as name (name + instrument)}
      {#if parseChord(name)}<ChordDiagram {name} size="sm" {instrument} />{:else}<span class="mono">{name}</span>{/if}
    {/each}
  </div>
</details>

<style>
  .capo { padding: 0.6rem 0.9rem; border-left: 3px solid var(--accent); background: var(--paper); }
  .check { display: flex; gap: 0.5rem; align-items: center; min-height: 40px; }
  .follow {
    display: flex; flex-wrap: wrap; gap: 1.5rem 3rem; align-items: center;
    padding: 1.25rem 1.5rem; border: 1px solid var(--rule-strong); background: var(--paper);
  }
  .now, .next { display: grid; gap: 0.5rem; justify-items: start; }
  .next { opacity: 0.85; }
  .big-name { font-family: var(--serif); font-size: 4rem; line-height: 1; }
  .mid-name { font-family: var(--serif); font-size: 2rem; }
  .play { margin-top: 0.5rem; min-width: 140px; }
  .strip { display: flex; gap: 0.35rem; overflow-x: auto; padding-bottom: 0.4rem; scrollbar-width: thin; }
  .ev { flex: none; display: grid; gap: 0.05rem; justify-items: center; min-width: 58px; min-height: 52px; padding: 0.3rem 0.5rem; border: 1px solid var(--rule); background: none; color: var(--ink); cursor: pointer; }
  .ev .mono { font-size: 1.05rem; color: var(--wood); }
  .ev.none .mono { color: var(--ink-2); }
  .ev[aria-current='true'] { background: var(--ink); border-color: var(--ink); }
  .ev[aria-current='true'] .mono, .ev[aria-current='true'] .muted { color: var(--paper); }
  .all summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 0.75rem; padding-top: 0.5rem; }
</style>
