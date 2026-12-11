<script lang="ts">
  import { route, href } from '../lib/router';
  import { allSongs, songsReady, knownChords, toggleKnownChord, prefs, isTempSong, importSong, removeTempSong } from '../lib/stores';
  import { navigate } from '../lib/router';
  import { chordFrName, chordShape, FINGER_NAMES } from '../lib/theory';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import SongPlayer from '../components/SongPlayer.svelte';
  import Scribble from '../components/Scribble.svelte';
  import LyricsMerge from '../components/LyricsMerge.svelte';

  import { bbSong } from '../lib/billboard';
  import type { Song } from '../lib/chordpro';

  let ready = $state(false);
  songsReady.then(() => (ready = true));

  // Les grilles du catalogue (McGill Billboard, « bb-123 ») se chargent à la demande.
  const isBB = $derived(/^bb-\d+$/.test($route.params.id ?? ''));
  let bb = $state<Song | null>(null);
  let bbDone = $state(false);
  $effect(() => {
    const id = $route.params.id ?? '';
    const inst = $prefs.instrument;
    if (!/^bb-\d+$/.test(id)) return;
    bbDone = false;
    bbSong(Number(id.slice(3)), inst).then((s) => {
      bb = s;
      bbDone = true;
    });
  });
  const song = $derived(isBB ? (bb?.id === $route.params.id && bb.instrument === $prefs.instrument ? bb : null) : $allSongs.find((s) => s.id === $route.params.id));
  let stage = $state<'prep' | 'play'>('prep');

  const knownSet = $derived($knownChords);
  const missing = $derived(song ? song.chords.filter((c) => !knownSet.has(c)) : []);

  function tipFor(name: string): string {
    const s = chordShape(name, $prefs.instrument);
    if (!s) return '';
    const used = s.fingers.filter(Boolean);
    if (s.barre) return `Un barré avec l'${FINGER_NAMES[s.barre.finger]}. Appuie près de la frette, pas dessus.`;
    if (used.length === 1) return `Un seul doigt : l'${FINGER_NAMES[used[0]]}.`;
    if (used.length === 0) return 'Aucun doigt : toutes les cordes à vide.';
    return `${used.length} doigts. Pose d'abord le plus éloigné du sillet.`;
  }
  import { lyricsSitesFor } from '../lib/catalog';
</script>

{#if !song}
  <div class="page">
    {#if isBB ? bbDone : ready}
      <h1>Chanson introuvable</h1>
      <p class="muted" style="margin-top:1rem">Elle a peut-être été retirée. <a href={href('/chansons')}>Retour aux chansons</a>.</p>
    {:else}
      <p class="muted">On cherche la partition…</p>
    {/if}
  </div>
{:else}
  <div class="page song">
    <header class="head">
      <a class="back small" href={href(isBB ? '/catalogue' : '/chansons')}>← {isBB ? 'Catalogue' : 'Chansons'}</a>
      <h1>{song.title}</h1>
      <p class="meta mono small">
        {song.artist}{song.artist ? ' · ' : ''}{song.level.label} · {song.chords.length} accords · {song.tempo} bpm · {song.level.rhythm}
      </p>
      {#if isTempSong(song.id)}
        <p class="temp small">
          Morceau temporaire : il n'est pas enregistré et disparaîtra quand tu fermeras Koa.
          <button class="btn-quiet" onclick={async () => { const s = song!; const kept = await importSong(s.source.replace(/\{x_from: temp:/, '{x_from: catalogue:')); removeTempSong(s.id); navigate('/chanson/' + kept.id, true); }}>Le garder</button>
        </p>
      {/if}
      {#if song.grid || song.link}
        <p class="flags small">
          {#if song.grid}<span class="tag">{isBB ? 'Accords transcrits par le McGill Billboard Project (CC0)' : "Grille d'accords, sans paroles"}</span>{/if}
          {#if song.from}<span class="tag">Avec tes paroles, sur cet appareil</span>{/if}
          {#if song.link}<a href={song.link} target="_blank" rel="noopener">Écouter la version officielle</a>{/if}
          {#if song.grid}
            <span class="lyr">Paroles :
              {#each lyricsSitesFor({ lang: 'en' }) as site}
                <a href={site.url({ title: song.title, artist: (song.artist ?? '').replace(/\s*\(.*\)$/, '') })} target="_blank" rel="noopener noreferrer" aria-label="Paroles de {song.title} sur {site.name} (nouvel onglet)">{site.name} ↗</a>
              {/each}
            </span>
          {/if}
        </p>
      {/if}
    </header>

    {#if stage === 'prep'}
      <section class="prep" aria-labelledby="need">
        <div class="prep-head">
          <h2 id="need">Ce qu'il te faut</h2>
        </div>
        {#if song.note}
          <div class="note">
            <p class="hand">{song.note}</p>
          </div>
        {/if}
        <ol class="needs">
          {#each song.chords as c, i}
            <li class:ok={knownSet.has(c)}>
              <ChordDiagram name={c} size="md" showFr />
              <div class="need-text">
                <p class="small">{tipFor(c)}</p>
                <label class="check">
                  <input type="checkbox" checked={knownSet.has(c)} onchange={() => toggleKnownChord(c)} />
                  Je le connais
                </label>
              </div>
            </li>
          {/each}
        </ol>
        <div class="go">
          {#if missing.length === 0}
            <div class="ready-note">
              <Scribble kind="arrow" width={70} height={36} />
              <p class="hand">tu connais tous les accords</p>
            </div>
          {:else}
            <p class="small muted">
              {missing.length === 1 ? 'Un accord' : `${missing.length} accords`} à apprendre :
              {missing.map(chordFrName).join(', ')}. Touche les diagrammes pour les entendre.
            </p>
          {/if}
          <div class="row">
            <button class="btn" onclick={() => { stage = 'play'; window.scrollTo({ top: 0 }); }}>Je suis prêt</button>
            <a class="btn-quiet" href={href('/exercices?pair=' + encodeURIComponent(song.chords.slice(0, 2).join('>')))}>M'entraîner aux changements</a>
          </div>
          <p class="small muted">Rythme conseillé : <span class="mono">{song.strum}</span> · Tempo de départ : {$prefs.tempoPct} %</p>
        </div>
        {#if song.grid}<LyricsMerge grid={song} />{/if}
      </section>
    {:else}
      <div class="play-head">
        <button class="linkish small" onclick={() => { stage = 'prep'; window.scrollTo({ top: 0 }); }}>← Revoir les accords</button>
      </div>
      {#key song.instrument}
        <SongPlayer {song} />
      {/key}
    {/if}
  </div>
{/if}

<style>
  .temp { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-top: 0.75rem; padding: 0.5rem 0.75rem; border-left: 3px solid var(--rule-strong); color: var(--ink-2); }
  .lyr { display: inline-flex; flex-wrap: wrap; gap: 0 0.6rem; align-items: center; }
  .head { display: grid; gap: 0.5rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--rule-strong); }
  .back { color: var(--ink-2); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; width: fit-content; }
  .back:hover { color: var(--ink); }
  h1 { font-size: var(--step-4); }
  .meta { color: var(--ink-2); }
  .flags { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; align-items: center; }
  .flags a { min-height: 44px; display: inline-flex; align-items: center; }
  .tag { border: 1px solid var(--rule-strong); padding: 0.15rem 0.5rem; }
  .prep { padding-top: 2rem; display: grid; gap: 1.5rem; }
  .prep-head { display: flex; gap: 0.9rem; align-items: baseline; }
  .prep-head h2 { font-size: var(--step-3); }
  .note { max-width: 46ch; }
  .note p { font-size: var(--step-1); }
  .needs { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); border-top: 1px solid var(--rule); }
  .needs li { display: flex; gap: 1rem; align-items: center; padding: 1.25rem 0.5rem 1.25rem 0; border-bottom: 1px solid var(--rule); }
  .needs li.ok :global(.sym) { text-decoration: underline; text-decoration-color: var(--f3); text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .need-text { display: grid; gap: 0.25rem; min-width: 0; }
  .check { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: var(--step--1); }
  .go { display: grid; gap: 1rem; }
  .ready-note { display: flex; align-items: end; gap: 0.5rem; }
  .ready-note p { font-size: var(--step-1); }
  .row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .play-head { padding-top: 0.75rem; }
  .linkish { background: none; border: 0; color: var(--ink-2); text-decoration: underline; cursor: pointer; min-height: 44px; padding: 0; }
</style>
