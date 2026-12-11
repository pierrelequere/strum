<script lang="ts">
  import { allChords, chordFrName, chordShape, shapeLabel, shapeMidis, parseChord, INSTRUMENT_LE } from '../lib/theory';
  import { playChord } from '../lib/audio';
  import { prefs, knownChords, toggleKnownChord } from '../lib/stores';
  import { route } from '../lib/router';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import HandView from '../components/HandView.svelte';

  const ALL = allChords();
  const FAMILIES = [
    { id: 'all', label: 'Tous', test: () => true },
    { id: 'maj', label: 'Majeurs', test: (s: string) => s === '' },
    { id: 'min', label: 'Mineurs', test: (s: string) => s === 'm' },
    { id: '7', label: 'Septièmes', test: (s: string) => ['7', 'm7', 'maj7'].includes(s) },
    { id: 'sus', label: 'Sus et add', test: (s: string) => s.includes('sus') || s.includes('add') },
    { id: 'other', label: 'Couleurs', test: (s: string) => ['6', 'm6', '9', 'dim', 'dim7', 'm7b5', 'aug'].includes(s) }
  ];
  const FR_ROOTS: [RegExp, string][] = [
    [/^do\s*(diese|dièse|#)/, 'C#'], [/^re\s*(bemol|bémol)|^ré\s*(bemol|bémol)/, 'C#'], [/^ré|^re/, 'D'], [/^mi\s*(bemol|bémol)/, 'Eb'],
    [/^mi/, 'E'], [/^fa\s*(diese|dièse|#)/, 'F#'], [/^fa/, 'F'], [/^sol\s*(bemol|bémol)/, 'F#'], [/^sol/, 'G'], [/^la\s*(bemol|bémol)/, 'Ab'],
    [/^la/, 'A'], [/^si\s*(bemol|bémol)/, 'Bb'], [/^si/, 'B'], [/^do/, 'C']
  ];

  let query = $state('');
  let family = $state('all');
  let selected = $state($route.query.get('c') && parseChord($route.query.get('c')!) ? $route.query.get('c')! : 'C');
  let showHand = $state($prefs.handView);
  // Les 192 diagrammes arrivent en deux temps, pour que la page réponde tout de suite.
  let limit = $state(30);
  $effect(() => {
    let alive = true;
    const step = () => {
      if (!alive || limit >= ALL.length) return;
      limit += 18;
      setTimeout(step, 30);
    };
    setTimeout(step, 120);
    return () => (alive = false);
  });

  function matches(name: string, q: string): boolean {
    if (!q) return true;
    const n = name.toLowerCase();
    const fr = chordFrName(name).toLowerCase();
    const raw = q.toLowerCase().trim();
    if (fr.includes(raw)) return true;
    let qq = raw.replace(/\s+/g, '');
    for (const [re, root] of FR_ROOTS) {
      if (re.test(raw)) {
        const rest = raw.replace(re, '').trim().replace('mineur', 'm').replace('majeur', '').replace(/\s+/g, '');
        qq = root.toLowerCase() + rest;
        break;
      }
    }
    if (/^[a-g][#b]?/.test(qq)) {
      const p = parseChord(qq.charAt(0).toUpperCase() + qq.slice(1));
      if (p) return name === p.root + p.quality.suffix || (qq.length <= 2 && n.startsWith(qq));
      return n.startsWith(qq);
    }
    // recherche par qualité : « sus4 », « m7 »
    const suffix = name.replace(/^[A-G][#b]?/, '').toLowerCase();
    return suffix === qq || suffix.includes(qq);
  }
  const list = $derived(ALL.filter((n) => {
    const fam = FAMILIES.find((f) => f.id === family)!;
    return fam.test(n.replace(/^[A-G][#b]?/, '')) && matches(n, query);
  }));
  const known = $derived($knownChords);
  const inst = $derived($prefs.instrument);
  const sel = $derived(chordShape(selected, inst));

  function pick(n: string) {
    selected = n;
    const u = new URL(location.href);
    u.searchParams.set('c', n);
    history.replaceState(null, '', u);
    if (matchMedia('(max-width: 899px)').matches) document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>Accords</h1>
    <p class="lede">{ALL.length} accords pour {INSTRUMENT_LE[inst]}. Cherche « Bb », « sus4 », « m7 » ou « fa mineur ».</p>
  </header>

  <div class="layout">
    <section id="detail" class="detail" aria-labelledby="sel-title">
      <div class="detail-top">
        <h2 id="sel-title"><span class="sym">{selected}</span> <span class="fr">{chordFrName(selected)}</span></h2>
      </div>
      <div class="big">
        {#if showHand}
          <HandView name={selected} />
        {:else}
          <ChordDiagram name={selected} size="xl" showName={false} />
        {/if}
      </div>
      <p class="small muted desc">{shapeLabel(selected, sel, $prefs.lefty, inst)}</p>
      <div class="actions">
        <button class="btn" onclick={() => sel && playChord(shapeMidis(sel, $prefs.lowG, inst), 'arpeggio')}>Corde par corde</button>
        <button class="btn-quiet" onclick={() => sel && playChord(shapeMidis(sel, $prefs.lowG, inst), 'strum')}>Gratté</button>
        <button class="chip" aria-pressed={showHand} onclick={() => (showHand = !showHand)}>Vue main</button>
        <button class="chip" aria-pressed={$prefs.lefty} onclick={() => prefs.update((p) => ({ ...p, lefty: !p.lefty }))}>Gaucher</button>
      </div>
      <label class="check">
        <input type="checkbox" checked={known.has(selected)} onchange={() => toggleKnownChord(selected)} />
        Je connais cet accord
      </label>
    </section>

    <section class="browse" aria-label="Liste des accords">
      <div class="filters">
        <label class="search">
          <span class="visually-hidden">Chercher un accord</span>
          <input type="search" placeholder="Chercher : Bb, sus4, m7, sol…" bind:value={query} autocomplete="off" spellcheck="false" />
        </label>
        <div class="chips" role="group" aria-label="Familles">
          {#each FAMILIES as f}
            <button class="chip" aria-pressed={family === f.id} onclick={() => (family = f.id)}>{f.label}</button>
          {/each}
        </div>
      </div>
      <p class="small muted count" aria-live="polite">{list.length} accord{list.length > 1 ? 's' : ''}</p>
      <ul class="grid">
        {#each list.slice(0, limit) as n (n)}
          <li class:sel={n === selected}>
            <button class="pick" onclick={() => pick(n)} aria-label="Voir {chordFrName(n)}" aria-pressed={n === selected}>
              <ChordDiagram name={n} size="sm" playable={false} />
              {#if known.has(n)}<span class="tick" aria-label="connu">✓</span>{/if}
            </button>
          </li>
        {:else}
          <li class="none"><p class="muted">Rien trouvé. Essaie « C », « m7 » ou « do ».</p></li>
        {/each}
      </ul>
    </section>
  </div>
</div>

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2.5rem; }
  @media (min-width: 900px) {
    .layout { grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); gap: 3rem; }
    .detail { position: sticky; top: calc(var(--header-h, 57px) + 24px); align-self: start; }
  }
  .detail { display: grid; gap: 1rem; justify-items: start; }
  .detail h2 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.6rem; }
  .sym { font-size: var(--step-4); }
  .fr { font-size: var(--step-1); font-family: var(--sans); color: var(--ink-2); }
  .big { width: 100%; display: flex; justify-content: flex-start; min-height: 220px; }
  .desc { max-width: 40ch; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .check { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: var(--step--1); }
  .filters { display: grid; gap: 0.75rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .count { margin: 1rem 0 0.25rem; }
  .grid {
    list-style: none; margin: 0; padding: 0;
    display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    border-top: 1px solid var(--rule); border-left: 1px solid var(--rule);
  }
    .grid li { content-visibility: auto; contain-intrinsic-size: auto 150px; }
  .grid li { border-right: 1px solid var(--rule); border-bottom: 1px solid var(--rule); position: relative; }
  .grid li.none { grid-column: 1 / -1; padding: 1.5rem; }
  .pick { width: 100%; background: none; border: 0; padding: 0.6rem 0.25rem; cursor: pointer; display: flex; justify-content: center; transition: background-color var(--fast) var(--ease); }
  .pick:hover { background: var(--paper-2); }
  .sel .pick { background: var(--paper-2); box-shadow: inset 0 -2px 0 var(--accent); }
  .tick { position: absolute; top: 6px; right: 8px; color: var(--f3); font-size: 0.8rem; }
</style>
