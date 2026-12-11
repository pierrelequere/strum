<script lang="ts">
  import { href, navigate } from '../lib/router';
  import { allSongs, knownChords, knownSongs as knownSongsStore, prefs, importSong, removeSong } from '../lib/stores';
  import { chordFrName, INSTRUMENT_AU } from '../lib/theory';

  let level = $state<0 | 1 | 2 | 3>(0);
  let kind = $state<'all' | 'domaine' | 'grille' | 'perso'>('all');
  let onlyKnown = $state(false);
  let q = $state('');
  let showImport = $state(false);
  let text = $state('');
  let error = $state('');
  let busy = $state(false);

  const known = $derived($knownChords);
  const knownSongs = $derived($knownSongsStore);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = $derived(
    [...$allSongs]
      .sort((a, b) => Number(a.builtIn === false) - Number(b.builtIn === false) || a.level.score - b.level.score)
      .filter((s) => !level || s.level.rank === level)
      .filter((s) => kind === 'all' || (kind === 'grille' ? s.grid : kind === 'perso' ? !s.builtIn : s.builtIn && !s.grid))
      .filter((s) => !onlyKnown || s.chords.every((c) => known.has(c)))
      .filter((s) => !q || norm(s.title + ' ' + s.artist).includes(norm(q)))
  );

  const EXAMPLE = `{title: Ma chanson}
{artist: Moi}
{key: C}
{tempo: 90}
{time: 4/4}

[C]Une ligne de pa[G7]roles,
[F]les accords entre cro[C]chets.
[C:2]Deux temps, [G7:2]deux temps.`;

  async function doImport(source: string) {
    error = '';
    busy = true;
    try {
      const song = await importSong(source);
      text = '';
      showImport = false;
      navigate('/chanson/' + song.id);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Ce texte ne ressemble pas à du ChordPro.';
    } finally {
      busy = false;
    }
  }
  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    if (f.size > 200_000) {
      error = 'Ce fichier est bien gros pour une chanson (plus de 200 Ko).';
      return;
    }
    await doImport(await f.text());
  }
  let pendingDelete = $state<{ id: string; title: string } | null>(null);
  function confirmDelete(id: string, title: string) {
    pendingDelete = { id, title };
  }
  async function doDelete() {
    if (pendingDelete) await removeSong(pendingDelete.id);
    pendingDelete = null;
  }
  const dots = (r: number) => '●'.repeat(r) + '○'.repeat(3 - r);
</script>

<div class="page">
  <header class="page-head">
    <h1>Chansons</h1>
    <p class="catalog-link">
      <a class="btn" href={href('/catalogue?accords=1')}>♪ Plus de 700 chansons avec leurs accords</a>
      <a class="btn-quiet" href={href('/catalogue')}>Tout le catalogue (plus de 2 000 chansons)</a>
    </p>
    <p class="lede">De la plus simple à la plus difficile {INSTRUMENT_AU[$prefs.instrument]}, selon le nombre d'accords, leur difficulté et la vitesse des changements.</p>
  </header>

  <div class="tools">
    <div class="chips" role="group" aria-label="Difficulté">
      {#each [['Toutes', 0], ['Facile', 1], ['Moyen', 2], ['Costaud', 3]] as [label, v]}
        <button class="chip" aria-pressed={level === v} onclick={() => (level = v as 0 | 1 | 2 | 3)}>{label}</button>
      {/each}
    </div>
    <div class="chips" role="group" aria-label="Type de chanson">
      {#each [['Tout', 'all'], ['Domaine public', 'domaine'], ['Grilles récentes', 'grille'], ['Les miennes', 'perso']] as [label, v]}
        <button class="chip" aria-pressed={kind === v} onclick={() => (kind = v as typeof kind)}>{label}</button>
      {/each}
    </div>
    <label class="check"><input type="checkbox" bind:checked={onlyKnown} /> Avec mes accords seulement</label>
    <label class="search">
      <span class="visually-hidden">Chercher une chanson</span>
      <input type="search" placeholder="Titre ou auteur" bind:value={q} />
    </label>
  </div>

  <ol class="songs" aria-live="polite">
    {#each list as s, i (s.id)}
      {@const missing = s.chords.filter((c) => !known.has(c))}
      <li>
        <span class="num">{String(i + 1).padStart(2, '0')}</span>
        <div class="title">
          <a href={href('/chanson/' + s.id)}>{s.title}</a>
          <span class="small muted">{s.artist || 'Chanson importée'}{s.grid ? ' · grille sans paroles' : ''}{s.from ? ' · avec tes paroles' : ''}{knownSongs.has(s.id) ? ' · tu sais la jouer' : ''}</span>
        </div>
        <div class="chords mono small" aria-label="Accords : {s.chords.map(chordFrName).join(', ')}">
          {#each s.chords as c}<span class:miss={!known.has(c)}>{c}</span>{/each}
        </div>
        <div class="lvl small">
          <span class="dots" aria-hidden="true">{dots(s.level.rank)}</span>
          <span>{s.level.label}</span>
          <span class="muted mono">{s.tempo} bpm · {s.beatsPerBar}/4</span>
        </div>
        <div class="end small">
          {#if s.grid}<a class="small" href={href('/chanson/' + s.id)}>Ajouter mes paroles</a>{:else if missing.length === 0}<span class="ok">Prête</span>{:else}<span class="muted">{missing.length} à apprendre</span>{/if}
          {#if !s.builtIn}
            <button class="del" onclick={() => confirmDelete(s.id, s.title)} aria-label="Retirer {s.title}">Retirer</button>
          {/if}
        </div>
      </li>
    {:else}
      <li class="none"><p class="muted">Aucune chanson avec ces filtres. Décoche « avec mes accords seulement », ou apprends-en un de plus.</p></li>
    {/each}
  </ol>

  <section class="section import" aria-labelledby="imp">
    <div class="section-title">
      <span class="num">+</span>
      <h2 id="imp">Ajoute tes chansons</h2>
    </div>
    <p class="muted" style="max-width:60ch">Colle une chanson au format <span class="mono">ChordPro</span> ou choisis un fichier <span class="mono">.cho</span>. Elle reste sur ton appareil. Tu peux noter la durée d'un accord en temps : <span class="mono">[G7:2]</span>.</p>
    {#if !showImport}
      <div class="row">
        <button class="btn-quiet" onclick={() => (showImport = true)}>Coller du ChordPro</button>
        <label class="btn-quiet file">
          Ouvrir un fichier .cho
          <input type="file" accept=".cho,.chopro,.chordpro,.crd,.txt,text/plain" onchange={onFile} />
        </label>
      </div>
    {:else}
      <div class="paste">
        <label for="cho" class="small muted">Texte ChordPro</label>
        <textarea id="cho" rows="12" bind:value={text} placeholder={EXAMPLE}></textarea>
        <div class="row">
          <button class="btn" disabled={!text.trim() || busy} onclick={() => doImport(text)}>Ajouter la chanson</button>
          <button class="btn-quiet" onclick={() => (text = EXAMPLE)}>Mettre un exemple</button>
          <button class="btn-quiet" onclick={() => { showImport = false; error = ''; }}>Annuler</button>
        </div>
      </div>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </section>
</div>

{#if pendingDelete}
  <div class="confirm" role="alertdialog" aria-labelledby="cd-t">
    <p id="cd-t">Retirer « {pendingDelete.title} » de ta bibliothèque ?</p>
    <div class="row">
      <button class="btn" onclick={doDelete}>Retirer</button>
      <button class="btn-quiet" onclick={() => (pendingDelete = null)}>Garder</button>
    </div>
  </div>
{/if}

<style>
  .tools { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; align-items: center; margin-bottom: 1.5rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .check { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: var(--step--1); }
  .search { flex: 1 1 200px; max-width: 320px; }
  .songs { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule-strong); }
  .songs li {
    display: grid; grid-template-columns: 2.5rem minmax(0, 1fr); gap: 0.35rem 1rem;
    padding: 1.1rem 0; border-bottom: 1px solid var(--rule); align-items: baseline;
  }
  .songs li > :not(.num) { grid-column: 2; }
  .songs li.none { display: block; }
  .title { display: grid; gap: 0.15rem; }
  .title a { font-family: var(--serif); font-variation-settings: 'opsz' 48; font-size: var(--step-2); color: var(--ink); text-decoration: none; line-height: 1.1; }
  .title a:hover { text-decoration: underline; text-decoration-thickness: 1px; }
  .chords { display: flex; flex-wrap: wrap; gap: 0.6rem; color: var(--ink); }
  .chords .miss { color: var(--ink-2); text-decoration: underline dotted; text-underline-offset: 3px; }
  .lvl { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: baseline; }
  .dots { color: var(--wood); letter-spacing: 0.1em; }
  .end { display: flex; gap: 0.75rem; align-items: center; }
  .ok { color: var(--f3); font-weight: 600; }
  .del { background: none; border: 0; color: var(--ink-2); text-decoration: underline; cursor: pointer; min-height: 44px; padding: 0; }
  @media (min-width: 900px) {
    .songs li { grid-template-columns: 3rem minmax(0, 5fr) minmax(0, 2fr) minmax(0, 2.4fr) minmax(0, 1.4fr); align-items: center; }
    .songs li > :not(.num) { grid-column: auto; }
    .end { justify-content: flex-end; }
  }
  .import { margin-top: 3rem; display: grid; gap: 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .file { position: relative; overflow: hidden; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .file:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
  .paste { display: grid; gap: 0.6rem; max-width: 720px; }
  .error { color: var(--accent-text); }
  .confirm {
    position: fixed; left: 50%; bottom: 1rem; transform: translateX(-50%); z-index: 90;
    background: var(--paper); border: 1px solid var(--rule-strong); padding: 1rem; display: grid; gap: 0.75rem;
    max-width: calc(100vw - 2rem);
  }
</style>
