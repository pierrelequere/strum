<script lang="ts">
  import { tick } from 'svelte';
  import { href, route, navigate } from '../lib/router';
  import { extractChords, pastedToChordPro } from '../lib/paste';
  import { allSongs, importSong, addTempSong } from '../lib/stores';
  import {
    loadCatalog, filterSongs, lyricsSitesFor, chordSitesFor, LISTEN_SITES, CATALOG, DECADES, songKey,
    favorites, recent, toggleFavorite, markRecent, type FullSong, type Sort
  } from '../lib/catalog';

  let all = $state<FullSong[]>(CATALOG);
  let loaded = $state(false);
  loadCatalog().then((l) => {
    all = l;
    loaded = true;
    const s = $route.query.get('s');
    if (s) {
      const found = l.find((x) => songKey(x) === s);
      if (found) void show(found);
    }
  });

  // La recherche est gardée dans l'adresse : le bouton « retour » la retrouve.
  let query = $state($route.query.get('q') ?? '');
  let lang = $state<'all' | 'fr' | 'en'>('all');
  let decade = $state<number | null>(null);
  let sort = $state<Sort>('default');
  let onlyMine = $state(false);
  let withChords = $state($route.query.get('accords') === '1');
  const chordCount = $derived(all.filter((s) => s.grid).length);
  let shown = $state(40);

  const favSet = $derived(new Set($favorites));
  const list = $derived(filterSongs(all, { query, lang, decade, sort, withChords, only: onlyMine ? favSet : null }));
  const byKey = $derived(new Map(all.map((s) => [songKey(s), s])));
  const recentSongs = $derived($recent.map((k) => byKey.get(k)).filter((s): s is FullSong => !!s));

  $effect(() => {
    query; lang; decade; sort; onlyMine; withChords;
    shown = 40;
  });
  $effect(() => {
    const url = new URL(location.href);
    if (query.trim()) url.searchParams.set('q', query.trim());
    else url.searchParams.delete('q');
    if (withChords) url.searchParams.set('accords', '1');
    else url.searchParams.delete('accords');
    history.replaceState(history.state, '', url);
  });

  // Les grilles que tu as collées toi-même, par chanson du catalogue
  const mine = $derived(new Map($allSongs.filter((x) => x.from?.startsWith('catalogue:')).map((x) => [x.from!.slice(10), x.id])));
  let pasteText = $state('');
  let pasteBeats = $state(4);
  const pasted = $derived(extractChords(pasteText));
  async function savePasted(s: FullSong, temporary = false) {
    if (!pasted.count) return;
    const cho = pastedToChordPro(pasted, s.title, s.artist, pasteBeats, 90, (temporary ? 'temp:' : 'catalogue:') + songKey(s));
    const song = temporary ? addTempSong(cho) : await importSong(cho);
    pasteText = '';
    close();
    navigate('/chanson/' + song.id);
  }

  // La fiche d'une chanson
  let dialog = $state<HTMLDialogElement>();
  let current = $state<FullSong | null>(null);
  let opener: HTMLElement | null = null;
  async function show(s: FullSong) {
    opener = document.activeElement as HTMLElement | null;
    current = s;
    markRecent(songKey(s));
    await tick();
    if (!dialog?.open) dialog?.showModal();
  }
  function close() {
    dialog?.close();
  }
  function onClose() {
    current = null;
    opener?.focus();
  }
  function byArtist(artist: string) {
    query = artist;
    lang = 'all';
    decade = null;
    onlyMine = false;
    close();
  }

  const decadeLabel = (d: number) => `Années ${String(d).slice(2)}`;
</script>

<div class="page">
  <header class="page-head">
    <h1>Catalogue</h1>
    <p class="lede">
      {all.length.toLocaleString('fr-FR')} chansons. Touche une chanson : sa fiche ouvre ses accords et ses paroles
      sur les sites spécialisés, qui ont les droits. Koa n'en copie rien.
    </p>
  </header>

  <div class="tools">
    <label class="search">
      <span class="visually-hidden">Chercher un titre, un artiste ou une année</span>
      <input type="search" placeholder="Titre, artiste ou année (ex. Beatles, 1985, Stromae)" bind:value={query} autocomplete="off" />
    </label>
    <div class="chips" role="group" aria-label="Langue">
      {#each [['Tout', 'all'], ['Français', 'fr'], ['Anglais', 'en']] as [label, v]}
        <button class="chip" aria-pressed={lang === v} onclick={() => (lang = v as typeof lang)}>{label}</button>
      {/each}
      <button class="chip" aria-pressed={withChords} onclick={() => (withChords = !withChords)}>♪ Accords dans Koa ({chordCount.toLocaleString('fr-FR')})</button>
      <button class="chip" aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>★ Ma liste ({$favorites.length})</button>
    </div>
    <div class="selects">
      <label class="sel">
        <span class="kicker">Époque</span>
        <select value={decade ?? ''} onchange={(e) => (decade = e.currentTarget.value ? +e.currentTarget.value : null)}>
          <option value="">Toutes</option>
          {#each DECADES as d}<option value={d}>{decadeLabel(d)}</option>{/each}
        </select>
      </label>
      <label class="sel">
        <span class="kicker">Ordre</span>
        <select bind:value={sort}>
          <option value="default">Français d'abord</option>
          <option value="title">Titre (A–Z)</option>
          <option value="artist">Artiste (A–Z)</option>
          <option value="new">Les plus récentes</option>
          <option value="old">Les plus anciennes</option>
        </select>
      </label>
    </div>
  </div>

  {#if recentSongs.length && !query && !onlyMine}
    <div class="recent">
      <span class="kicker">Consultées récemment</span>
      <div class="chips">
        {#each recentSongs.slice(0, 6) as s (songKey(s))}
          <button class="chip" onclick={() => show(s)}>{s.title}</button>
        {/each}
      </div>
    </div>
  {/if}

  <p class="small muted count" aria-live="polite">
    {list.length.toLocaleString('fr-FR')} résultat{list.length > 1 ? 's' : ''}{loaded ? '' : ' (chargement du catalogue complet…)'}
    {#if decade && loaded}· les années ne sont connues que pour les titres anglais{/if}
  </p>

  <ul class="cat">
    {#each list.slice(0, shown) as s (songKey(s))}
      <li>
        <button class="open" onclick={() => show(s)}>
          <span class="t">{s.title}</span>
          <span class="small muted">{s.artist}{s.year ? ` · ${s.year}` : ''}</span>
        </button>
        {#if s.grid || mine.has(songKey(s))}
          <a class="play small" href={href('/chanson/' + (s.grid ?? mine.get(songKey(s))))} aria-label="Jouer les accords de {s.title} dans Koa">♪ Jouer</a>
        {:else}
        <a class="quick small" href={chordSitesFor(s)[0].url(s)} target="_blank" rel="noopener noreferrer" aria-label="Accords de {s.title} sur {chordSitesFor(s)[0].name} (nouvel onglet)">
          Accords <span aria-hidden="true">↗</span>
        </a>
        {/if}
        <a class="quick small" href={lyricsSitesFor(s)[0].url(s)} target="_blank" rel="noopener noreferrer" aria-label="Paroles de {s.title} sur {lyricsSitesFor(s)[0].name} (nouvel onglet)">
          Paroles <span aria-hidden="true">↗</span>
        </a>
        <button class="star" aria-pressed={favSet.has(songKey(s))} onclick={() => toggleFavorite(songKey(s))} aria-label="{favSet.has(songKey(s)) ? 'Retirer de' : 'Ajouter à'} ma liste : {s.title}">
          {favSet.has(songKey(s)) ? '★' : '☆'}
        </button>
      </li>
    {:else}
      <li class="none">
        <p class="muted">
          {onlyMine && !$favorites.length ? 'Ta liste est vide : touche ☆ à côté d’une chanson pour l’y garder.' : 'Aucune chanson trouvée. Essaie un autre mot, ou seulement le nom de l’artiste.'}
        </p>
      </li>
    {/each}
  </ul>
  {#if list.length > shown}
    <button class="btn-quiet more" onclick={() => (shown += 60)}>Afficher plus ({(list.length - shown).toLocaleString('fr-FR')} restantes)</button>
  {/if}

  <p class="small muted source">
    Sources : titres anglais tirés des classements Billboard Hot 100 depuis 1958 (chansons entrées dans le top 3,
    données du projet ouvert utdata/rwd-billboard-data) ; titres français choisis à la main. Accords dans Koa : grilles du
    McGill Billboard Project (Burgoyne, Wild et Fujinaga, ISMIR 2011), versées dans le domaine public (CC0), simplifiées
    pour débuter. Les liens ouvrent les sites dans un nouvel onglet.
  </p>
</div>

<dialog class="sheet" bind:this={dialog} onclose={onClose} aria-labelledby="sheet-title" onclick={(e) => { if (e.target === dialog) close(); }}>
  {#if current}
    {@const s = current}
    <div class="sheet-in">
      <header class="sh-head">
        <div>
          <h2 id="sheet-title">{s.title}</h2>
          <p class="meta">
            <button class="link" onclick={() => byArtist(s.artist)}>{s.artist}</button>
            {#if s.year}<span class="muted"> · {s.year}</span>{/if}
            <span class="muted"> · {s.lang === 'fr' ? 'en français' : 'en anglais'}</span>
          </p>
        </div>
        <button class="mini" onclick={close} aria-label="Fermer la fiche">×</button>
      </header>

      <section aria-labelledby="sh-chords">
        <h3 id="sh-chords" class="kicker">Voir les accords</h3>
        {#if s.grid}
          <a class="btn big-play" href={href('/chanson/' + s.grid)} onclick={close}>♪ Jouer les accords dans Koa</a>
          {#if s.grid.startsWith('bb-')}
            <a class="btn-quiet big-play" href={href('/lecteur?bib=' + s.grid)} onclick={close}>Ouvrir en Guitar Pro (ukulélé et guitare)</a>
          {/if}
          <p class="small muted">
            {s.grid.startsWith('bb-') ? 'Grille transcrite par des musicologues (McGill Billboard Project, domaine public), simplifiée pour débuter.' : 'Grille Koa, sans paroles.'}
            Diagrammes, défilement au tempo, transposition dans une tonalité facile.
          </p>
        {/if}
        {#if mine.has(songKey(s))}
          <a class="btn{s.grid ? '-quiet' : ''} big-play" href={href('/chanson/' + mine.get(songKey(s)))} onclick={close}>♪ Jouer ma grille</a>
        {/if}
        {#if !s.grid}
          <details class="paste" open={!mine.has(songKey(s))}>
            <summary>{mine.has(songKey(s)) ? 'Refaire ma grille' : 'Jouer les accords dans Koa : colle-les ici'}</summary>
            <p class="small muted">
              Ouvre les accords sur un site ci-dessous, sélectionne tout et colle ici (ou tape-les : « Am F C G »).
              Sur ordinateur, encore plus simple : le bouton <a href={href('/importer')} onclick={close}>« Envoyer à Koa »</a>.
              Koa ne garde que les accords, jamais les paroles, et seulement sur ton appareil.
            </p>
            <textarea rows="5" bind:value={pasteText} placeholder={'Intro : Am F C G\nCouplet\nAm   F   C   G\nRefrain\nF G C Am'} aria-label="Accords à coller"></textarea>
            <div class="row">
              <span class="small">Chaque accord dure</span>
              {#each [[4, '1 mesure'], [2, '2 temps']] as [b, l]}<button class="chip" aria-pressed={pasteBeats === b} onclick={() => (pasteBeats = b as number)}>{l}</button>{/each}
            </div>
            {#if pasteText.trim()}
              <p class="small" role="status">
                {pasted.count ? `${pasted.count} accords trouvés : ${[...new Set(pasted.sections.flatMap((x) => x.chords))].join(', ')}` : 'Aucun accord reconnu pour l’instant. Exemples : Am, F, C7, ou Lam, Fa, Do7.'}
              </p>
            {/if}
            <div class="row">
              <button class="btn" disabled={!pasted.count} onclick={() => savePasted(s)}>Créer ma grille et jouer</button>
              <button class="btn-quiet" disabled={!pasted.count} onclick={() => savePasted(s, true)}>Jouer sans enregistrer</button>
            </div>
          </details>
        {/if}
        <p class="small kicker sub">Les accords sur les sites spécialisés</p>
        <ul class="sites">
          {#each chordSitesFor(s) as site, i}
            <li>
              <a class="site" class:first={i === 0 && !s.grid && !mine.has(songKey(s))} href={site.url(s)} target="_blank" rel="noopener noreferrer">
                <span class="sn">{site.name} <span aria-hidden="true">↗</span></span>
                <span class="small muted">{site.about}</span>
                <span class="small mono dom">{site.domain}<span class="visually-hidden"> (nouvel onglet)</span></span>
              </a>
            </li>
          {/each}
        </ul>
        <p class="small muted hint">
          Tu ne connais pas un accord ? Cherche-le dans <a href={href('/accords')} onclick={close}>Accords</a>.
          Tu as la chanson en MP3 ? Ouvre-la dans le <a href={href('/lecteur')} onclick={close}>Lecteur</a> : Koa l'écoute et trouve les accords.
        </p>
      </section>

      <section aria-labelledby="sh-lyrics">
        <h3 id="sh-lyrics" class="kicker">Lire les paroles</h3>
        <ul class="sites">
          {#each lyricsSitesFor(s) as site}
            <li>
              <a class="site" href={site.url(s)} target="_blank" rel="noopener noreferrer">
                <span class="sn">{site.name} <span aria-hidden="true">↗</span></span>
                <span class="small muted">{site.about}</span>
                <span class="small mono dom">{site.domain}<span class="visually-hidden"> (nouvel onglet)</span></span>
              </a>
            </li>
          {/each}
        </ul>
        <p class="small muted">Astuce : garde l'onglet des paroles à côté de Koa pour jouer en lisant.</p>
      </section>

      <section aria-labelledby="sh-listen">
        <h3 id="sh-listen" class="kicker">Écouter</h3>
        <div class="row">
          {#each LISTEN_SITES as site}
            <a class="btn-quiet" href={site.url(s)} target="_blank" rel="noopener noreferrer" aria-label="Écouter {s.title} sur {site.name} (nouvel onglet)">{site.name} <span aria-hidden="true">↗</span></a>
          {/each}
        </div>
      </section>

      <div class="row">
        <button class="btn-quiet" aria-pressed={favSet.has(songKey(s))} onclick={() => toggleFavorite(songKey(s))}>
          {favSet.has(songKey(s)) ? '★ Dans ma liste' : '☆ Garder dans ma liste'}
        </button>
      </div>
    </div>
  {/if}
</dialog>

<style>
  .tools { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; align-items: end; }
  .search { flex: 1 1 280px; max-width: 520px; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .selects { display: flex; gap: 1rem; flex-wrap: wrap; }
  .sel { display: grid; gap: 0.15rem; }
  .sel select { min-height: 40px; }
  .recent { display: grid; gap: 0.35rem; margin-top: 1.25rem; }
  .count { margin: 1rem 0 0.25rem; }
  .cat { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule-strong); }
  .cat li { display: flex; align-items: center; gap: 0.5rem 1rem; border-bottom: 1px solid var(--rule); }
  .cat li.none { display: block; padding: 0.85rem 0; }
  .open {
    flex: 1; min-width: 0; display: grid; gap: 0.1rem; text-align: left; padding: 0.75rem 0.25rem;
    background: none; border: 0; color: var(--ink); cursor: pointer; min-height: 56px;
  }
  .open:hover .t { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
  .t { font-family: var(--serif); font-size: var(--step-1); line-height: 1.15; }
  .quick { min-height: 44px; display: inline-flex; align-items: center; white-space: nowrap; }
  .star { min-width: 44px; min-height: 44px; border: 0; background: none; font-size: 1.25rem; cursor: pointer; color: var(--ink-2); }
  .star[aria-pressed='true'] { color: var(--accent); }
  .more { margin-top: 1rem; }
  .source { margin-top: 2rem; max-width: 70ch; }

  .sheet {
    width: min(640px, 100vw); max-height: min(92vh, 900px); padding: 0; border: 1px solid var(--rule-strong);
    background: var(--paper); color: var(--ink); box-shadow: 0 18px 60px rgb(0 0 0 / 0.25);
  }
  .sheet::backdrop { background: rgb(20 15 10 / 0.45); }
  @media (max-width: 640px) {
    .sheet { margin: auto 0 0; width: 100vw; max-width: 100vw; max-height: 90vh; border-width: 1px 0 0; }
  }
  .sheet-in { display: grid; gap: 1.5rem; padding: 1.25rem 1.25rem 1.5rem; }
  .sh-head { display: flex; justify-content: space-between; gap: 1rem; align-items: start; border-bottom: 1px solid var(--rule-strong); padding-bottom: 1rem; }
  .sh-head h2 { font-family: var(--serif); font-size: var(--step-3); line-height: 1.05; }
  .meta { margin-top: 0.35rem; }
  .link { background: none; border: 0; padding: 0; color: var(--accent-text); cursor: pointer; font: inherit; text-decoration: underline; text-underline-offset: 3px; min-height: 32px; }
  section { display: grid; gap: 0.6rem; }
  .sites { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .site {
    display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 1rem; padding: 0.75rem 0.9rem;
    border: 1px solid var(--rule); color: var(--ink); text-decoration: none;
  }
  .site:hover { border-color: var(--ink); }
  .site.first { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent); }
  .sn { font-weight: 600; }
  .big-play { justify-self: start; font-size: var(--step-0); }
  .play { min-height: 44px; display: inline-flex; align-items: center; white-space: nowrap; font-weight: 600; color: var(--accent-text); }
  .paste { border: 1px solid var(--accent); padding: 0.75rem 0.9rem; display: grid; gap: 0.6rem; }
  .paste[open] { display: grid; }
  .paste summary { cursor: pointer; font-weight: 600; min-height: 36px; display: flex; align-items: center; }
  .paste textarea { width: 100%; font-family: var(--mono); font-size: var(--step--1); min-height: 7rem; }
  .sub { margin-top: 0.5rem; }
  .site .muted { grid-column: 1; }
  .dom { grid-column: 2; grid-row: 1; color: var(--ink-2); }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .mini { min-height: 40px; min-width: 40px; border: 1px solid var(--rule); background: transparent; color: var(--ink); cursor: pointer; font-size: 1.2rem; }
</style>
