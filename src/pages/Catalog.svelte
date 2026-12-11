<script lang="ts">
  import { href, navigate } from '../lib/router';
  import { loadCatalog, filterSongs, LYRICS_SITES, listenUrl, CATALOG, type FullSong } from '../lib/catalog';
  import { newComposition, saveComposition } from '../lib/studio';
  import { prefs } from '../lib/stores';

  let all = $state<FullSong[]>(CATALOG);
  let loaded = $state(false);
  loadCatalog().then((l) => {
    all = l;
    loaded = true;
  });

  let query = $state('');
  let lang = $state<'all' | 'fr' | 'en'>('all');
  let shown = $state(40);
  const list = $derived(filterSongs(all, query, lang));
  $effect(() => {
    query;
    lang;
    shown = 40;
  });

  function prepare(s: FullSong) {
    const c = newComposition($prefs.instrument);
    c.title = s.title;
    c.author = `d'après ${s.artist}`;
    for (const sec of c.sections) for (const r of sec.rows) for (const b of r.bars) b.chord = '';
    saveComposition(c);
    navigate('/studio?c=' + encodeURIComponent(c.id) + '&gen=1');
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>Catalogue</h1>
    <p class="lede">
      {all.length.toLocaleString('fr-FR')} chansons à chercher. Koa n'affiche et ne garde aucune de leurs paroles :
      chaque chanson renvoie vers Paroles.net, Genius et Musixmatch, qui ont les droits. Pour la jouer dans Koa,
      prépare ta version dans le Studio, ou ajoute tes paroles à une grille.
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
    </div>
  </div>
  <p class="small muted count" aria-live="polite">
    {list.length.toLocaleString('fr-FR')} résultat{list.length > 1 ? 's' : ''}{loaded ? '' : ' (chargement du catalogue complet…)'}
  </p>

  <ul class="cat">
    {#each list.slice(0, shown) as s (s.title + s.artist)}
      <li>
        <div class="id">
          <span class="t">{s.title}</span>
          <span class="small muted">{s.artist}{s.year ? ` · ${s.year}` : ''}</span>
        </div>
        <div class="links small">
          <span class="muted">Paroles :</span>
          {#each LYRICS_SITES as site}
            <a href={site.url(s)} target="_blank" rel="noopener noreferrer" aria-label="Paroles de {s.title} sur {site.name} (nouvel onglet)">{site.name}</a>
          {/each}
          <a href={listenUrl(s)} target="_blank" rel="noopener noreferrer" aria-label="Écouter {s.title} (nouvel onglet)">Écouter</a>
        </div>
        <div class="act">
          {#if s.grid}
            <a class="btn-quiet" href={href('/chanson/' + s.grid)}>Grille Koa</a>
          {/if}
          <button class="btn-quiet" onclick={() => prepare(s)}>Préparer dans le Studio</button>
        </div>
      </li>
    {:else}
      <li class="none"><p class="muted">Aucune chanson trouvée. Essaie un autre mot, ou seulement le nom de l'artiste.</p></li>
    {/each}
  </ul>
  {#if list.length > shown}
    <button class="btn-quiet more" onclick={() => (shown += 60)}>Afficher plus ({(list.length - shown).toLocaleString('fr-FR')} restantes)</button>
  {/if}

  <p class="small muted source">
    Sources : titres anglais tirés des classements Billboard Hot 100 depuis 1958 (chansons entrées dans le top 3,
    données du projet ouvert utdata/rwd-billboard-data) ; titres français choisis à la main. Les liens ouvrent les sites dans un nouvel onglet.
  </p>
</div>

<style>
  .tools { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; align-items: center; }
  .search { flex: 1 1 280px; max-width: 520px; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .count { margin: 1rem 0 0.25rem; }
  .cat { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule-strong); }
  .cat li {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem 1.5rem; align-items: center;
    padding: 0.85rem 0; border-bottom: 1px solid var(--rule);
  }
  @media (min-width: 900px) { .cat li { grid-template-columns: minmax(0, 4fr) minmax(0, 4fr) auto; } }
  .cat li.none { display: block; }
  .id { display: grid; gap: 0.1rem; }
  .t { font-family: var(--serif); font-size: var(--step-1); line-height: 1.15; }
  .links { display: flex; flex-wrap: wrap; gap: 0 0.9rem; align-items: center; }
  .links a { min-height: 40px; display: inline-flex; align-items: center; }
  .act { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .act .btn-quiet { min-height: 40px; }
  .more { margin-top: 1rem; }
  .source { margin-top: 2rem; max-width: 70ch; }
</style>
