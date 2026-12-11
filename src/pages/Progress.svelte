<script lang="ts">
  import { href } from '../lib/router';
  import { pathOrder, progress, unlocked, allSongs, toggleKnownSong } from '../lib/stores';
  import { chordFrName } from '../lib/theory';

  const W = 640;
  const GAP = 132;
  // Un chemin dessiné à la main : les étapes zigzaguent, la ligne tremble un peu.
  const nodes = pathOrder.map((s, i) => ({
    song: s,
    x: [170, 430, 250, 470, 150, 380, 220, 450][i % 8],
    y: 70 + i * GAP
  }));
  const H = 70 + (nodes.length - 1) * GAP + 90;
  function wobble(i: number) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const mx = (a.x + b.x) / 2 + (i % 2 ? 46 : -46);
    return `M${a.x} ${a.y + 18} C ${a.x + (i % 2 ? -30 : 30)} ${a.y + 70}, ${mx} ${b.y - 80}, ${b.x} ${b.y - 20}`;
  }
  const knownSongs = $derived(new Set($progress.knownSongs));
  const mySongs = $derived($allSongs.filter((s) => knownSongs.has(s.id)));
</script>

<div class="page">
  <header class="page-head">
    <div>
      <span class="num">Carnet de route</span>
      <h1>Progrès</h1>
    </div>
    <p class="lede">Pas de points, pas de médailles. Juste les chansons que tu sais jouer, et la prochaine sur le chemin.</p>
  </header>

  <div class="layout">
    <section class="map" aria-labelledby="map-t">
      <h2 id="map-t" class="visually-hidden">Carte du chemin</h2>
      <svg viewBox="0 0 {W} {H}" class="path">
        {#each nodes.slice(0, -1) as _, i}
          <path d={wobble(i)} class="trail" class:done={knownSongs.has(nodes[i].song.id)} />
        {/each}
        {#each nodes as n, i}
          {@const known = knownSongs.has(n.song.id)}
          {@const open = $unlocked.has(n.song.id)}
          {@const right = n.x > W / 2}
          <g class="node" class:known class:open class:locked={!open}>
            {#if open}
              <a href={href('/chanson/' + n.song.id)} aria-label="{n.song.title}, {known ? 'tu sais la jouer' : 'à jouer'}">
                <circle cx={n.x} cy={n.y} r="17" class="dot" />
                {#if known}<path d="M{n.x - 7} {n.y} l5 5 l9 -11" class="check" />{:else}<text x={n.x} y={n.y + 4} class="idx">{i + 1}</text>{/if}
                <text x={right ? n.x - 30 : n.x + 30} y={n.y - 2} class="title" text-anchor={right ? 'end' : 'start'}>{n.song.title}</text>
                <text x={right ? n.x - 30 : n.x + 30} y={n.y + 20} class="sub" text-anchor={right ? 'end' : 'start'}>{n.song.chords.join(' · ')}</text>
              </a>
              {#if open && !known}
                <path d="M{n.x + (right ? 24 : -24)} {n.y + 30} q {right ? 30 : -30} 10 {right ? 34 : -34} 34" class="hand-stroke" />
                <text x={n.x + (right ? 46 : -46)} y={n.y + 82} class="next" text-anchor="middle">la prochaine</text>
              {/if}
            {:else}
              <circle cx={n.x} cy={n.y} r="17" class="dot" />
              <text x={n.x} y={n.y + 4} class="idx">{i + 1}</text>
              <text x={right ? n.x - 30 : n.x + 30} y={n.y + 5} class="title faded" text-anchor={right ? 'end' : 'start'}>{n.song.title}</text>
            {/if}
          </g>
        {/each}
      </svg>
      <p class="small muted">Quand tu sais jouer une chanson, coche « Je sais la jouer » dans le lecteur : la suivante s'ouvre.</p>
    </section>

    <aside class="side">
      <section aria-labelledby="mine">
        <h2 id="mine">Chansons que je sais jouer</h2>
        {#if mySongs.length}
          <ol class="mine">
            {#each mySongs as s, i}
              <li>
                <span class="num">{String(i + 1).padStart(2, '0')}</span>
                <a href={href('/chanson/' + s.id)}>{s.title}</a>
                <button class="undo small" onclick={() => toggleKnownSong(s.id, false)} aria-label="Retirer {s.title} de mes chansons">retirer</button>
              </li>
            {/each}
          </ol>
        {:else}
          <p class="muted">Pas encore. La première arrive vite : <a href={href('/chanson/' + pathOrder[0].id)}>{pathOrder[0].title}</a>.</p>
        {/if}
      </section>
      <section aria-labelledby="chords">
        <h2 id="chords">Accords que je connais</h2>
        {#if $progress.knownChords.length}
          <p class="mono chordlist">{$progress.knownChords.join('  ')}</p>
          <p class="small muted">{$progress.knownChords.map(chordFrName).join(', ')}</p>
        {:else}
          <p class="muted">Coche « Je le connais » dans le <a href={href('/accords')}>dictionnaire</a> ou avant une chanson.</p>
        {/if}
      </section>
      <section aria-labelledby="recs">
        <h2 id="recs">Records de changement</h2>
        {#if Object.keys($progress.records).length}
          <table class="recs">
            <tbody>
              {#each Object.entries($progress.records).sort((a, b) => b[1] - a[1]) as [pair, n]}
                <tr><th scope="row" class="mono">{pair.replace('>', ' → ')}</th><td class="mono">{n} / min</td></tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="muted">Aucun pour l'instant. <a href={href('/exercices')}>Une minute, ça te dit ?</a></p>
        {/if}
      </section>
    </aside>
  </div>
</div>

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3rem; }
  @media (min-width: 960px) { .layout { grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); } }
  .path { width: 100%; height: auto; display: block; max-width: 680px; }
  .trail { fill: none; stroke: var(--ink); stroke-width: 1.3; stroke-dasharray: 2 7; stroke-linecap: round; }
  .trail.done { stroke: var(--wood); stroke-dasharray: none; stroke-width: 1.6; }
  .dot { fill: var(--paper); stroke: var(--ink); stroke-width: 1.4; }
  .known .dot { fill: var(--wood); stroke: var(--wood); }
  .locked .dot { stroke-dasharray: 3 4; stroke: var(--ink-2); }
  .check { fill: none; stroke: var(--paper); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .idx { font: 500 13px var(--mono); fill: var(--ink); text-anchor: middle; }
  .locked .idx { fill: var(--ink-2); }
  .title { font: 400 24px var(--serif); fill: var(--ink); }
  .title.faded { fill: var(--ink-2); }
  .sub { font: 13px var(--mono); fill: var(--ink-2); }
  .next { font: italic 17px var(--serif); fill: var(--mark); }
  .node a:hover .title, .node a:focus-visible .title { text-decoration: underline; }
  .node a:focus-visible { outline: none; }
  .node a:focus-visible .dot { stroke: var(--accent); stroke-width: 3; }
  .side { display: grid; gap: 2.5rem; align-content: start; }
  .side h2 { font-size: var(--step-1); font-family: var(--sans); font-weight: 600; margin-bottom: 0.75rem; }
  .mine { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
  .mine li { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; border-bottom: 1px solid var(--rule); min-height: 52px; }
  .mine a { font-family: var(--serif); font-size: var(--step-1); color: var(--ink); text-decoration: none; }
  .mine a:hover { text-decoration: underline; }
  .undo { background: none; border: 0; color: var(--ink-2); text-decoration: underline; cursor: pointer; min-height: 44px; }
  .chordlist { font-size: var(--step-1); word-spacing: 0.4em; }
  .recs { border-collapse: collapse; width: 100%; }
  .recs th, .recs td { text-align: left; padding: 0.6rem 0; border-bottom: 1px solid var(--rule); font-weight: 400; }
  .recs td { text-align: right; }
</style>
