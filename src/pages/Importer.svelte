<script lang="ts">
  // « Envoyer à Koa » : le bouton des favoris ouvre cette page avec le texte de la page de la chanson.
  // Koa n'en garde que les accords (les paroles sont jetées) et enregistre la grille sur l'appareil,
  // pour l'usage personnel de la personne, avec un lien vers les paroles sur les sites qui en ont les droits.
  import { href, navigate } from '../lib/router';
  import { extractChords, pastedToChordPro } from '../lib/paste';
  import { importSong, addTempSong } from '../lib/stores';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import { instrument } from '../lib/stores';

  interface Payload { t: string; u: string; x: string }
  const payload: Payload | null = (() => {
    try {
      const h = decodeURIComponent(location.hash.slice(1));
      return h ? (JSON.parse(h) as Payload) : null;
    } catch {
      return null;
    }
  })();
  // Le texte reçu ne reste pas dans l'adresse
  if (payload) history.replaceState(history.state, '', location.pathname);

  /** « Mistral gagnant - Renaud - Accords et paroles | Site » → titre, artiste */
  function guess(t: string, url: string): [string, string] {
    const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    let host = '';
    try { host = fold(new URL(url).hostname.replace(/^www\./, '').split('.')[0]); } catch { /* rien */ }
    const parts = t.split(/\s+[-–—|:]\s+/).map((p) => p.trim()).filter(Boolean);
    const noise = /\b(accords?|paroles?|tabs?|tablatures?|chords?|lyrics|partitions?)\b/i;
    const useful = parts.filter((p) => !noise.test(p) && !(host && fold(p) === host) && !(host && host.length > 4 && fold(p).includes(host)));
    return [useful[0] ?? parts[0] ?? 'Ma chanson', useful[1] ?? ''];
  }
  const [t0, a0] = payload ? guess(payload.t, payload.u) : ['', ''];
  let title = $state(t0);
  let artist = $state(a0);
  let beats = $state(4);
  const grid = $derived(payload ? extractChords(payload.x) : { sections: [], count: 0 });
  const unique = $derived([...new Set(grid.sections.flatMap((s) => s.chords))]);
  const site = payload ? (() => { try { return new URL(payload!.u).hostname.replace(/^www\./, ''); } catch { return ''; } })() : '';

  async function save(keep: boolean) {
    const cho = pastedToChordPro(grid, title.trim() || 'Ma chanson', artist.trim(), beats, 90, (keep ? 'page:' : 'temp:page:') + site);
    const song = keep ? await importSong(cho) : addTempSong(cho);
    navigate('/chanson/' + song.id);
  }

  // Le bouton à glisser dans la barre de favoris
  const target = new URL(import.meta.env.BASE_URL + 'importer', location.origin).href;
  const bookmarklet =
    "javascript:(()=>{const d={t:document.title,u:location.href,x:(document.body.innerText||'').slice(0,60000)};" +
    `window.open('${target}#'+encodeURIComponent(JSON.stringify(d)),'_blank');})()`;
  let link = $state<HTMLAnchorElement>();
  $effect(() => { link?.setAttribute('href', bookmarklet); }); // Svelte refuse les liens « javascript: » en attribut
</script>

<div class="page">
  {#if payload}
    <header class="page-head">
      <h1>Accords reçus</h1>
      <p class="lede">
        Depuis {site || 'la page'} : Koa n'a gardé que les accords. Les paroles ne sont pas conservées ; la fiche de la
        chanson aura des liens vers les paroles sur les sites qui en ont les droits.
      </p>
    </header>

    {#if grid.count}
      <div class="form">
        <label class="f"><span class="kicker">Titre</span><input bind:value={title} /></label>
        <label class="f"><span class="kicker">Artiste</span><input bind:value={artist} /></label>
        <div class="f">
          <span class="kicker">Chaque accord dure</span>
          <div class="row">
            <button class="chip" aria-pressed={beats === 4} onclick={() => (beats = 4)}>1 mesure</button>
            <button class="chip" aria-pressed={beats === 2} onclick={() => (beats = 2)}>2 temps</button>
          </div>
        </div>
      </div>
      <p>{grid.count} accords en {grid.sections.length} partie{grid.sections.length > 1 ? 's' : ''} : {grid.sections.map((s) => s.label).join(', ')}.</p>
      <div class="diagrams">
        {#each unique as name (name + $instrument)}<ChordDiagram {name} size="sm" instrument={$instrument} />{/each}
      </div>
      <div class="row">
        <button class="btn" onclick={() => save(true)}>Enregistrer et jouer</button>
        <button class="btn-quiet" onclick={() => save(false)}>Jouer sans enregistrer</button>
      </div>
      <p class="small muted">La grille reste sur cet appareil, pour toi : elle n'est pas partagée.</p>
    {:else}
      <p>Aucun accord trouvé sur cette page. Ouvre la page d'une chanson qui affiche ses accords (Am, G, C… ou La m, Sol, Do…), puis clique à nouveau sur le bouton.</p>
    {/if}
  {:else}
    <header class="page-head">
      <h1>Envoyer à Koa</h1>
      <p class="lede">
        Un bouton pour ta barre de favoris : sur la page d'une chanson (accords et paroles), un clic, et Koa récupère
        seulement les accords, prêts à jouer, avec un lien vers les paroles. Ta grille reste sur ton appareil.
      </p>
    </header>
    <ol class="steps">
      <li>Affiche la barre de favoris de ton navigateur (Ctrl + Maj + B, ou Cmd + Maj + B sur Mac).</li>
      <li>
        Glisse ce bouton dans la barre :
        <a class="bm" bind:this={link} href="#envoyer" onclick={(e) => e.preventDefault()} draggable="true">♪ Envoyer à Koa</a>
      </li>
      <li>Sur la page d'une chanson, clique sur « ♪ Envoyer à Koa » : la grille s'ouvre dans Koa.</li>
    </ol>
    <p class="small muted">
      Sur ordinateur (Chrome, Edge, Firefox, Safari). Sur téléphone, colle plutôt les accords dans la fiche de la chanson,
      depuis le <a href={href('/catalogue')}>catalogue</a>.
    </p>
  {/if}
</div>

<style>
  .form { display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; margin-bottom: 1rem; }
  .f { display: grid; gap: 0.2rem; min-width: 220px; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 1rem 0 0.5rem; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.75rem; }
  .steps { display: grid; gap: 0.9rem; padding-left: 1.2rem; max-width: 60ch; }
  .bm { display: inline-block; margin-left: 0.5rem; padding: 0.4rem 0.9rem; border: 1px solid var(--accent); background: var(--accent); color: var(--paper); text-decoration: none; font-weight: 600; cursor: grab; }
</style>
