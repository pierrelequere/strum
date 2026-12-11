<script lang="ts">
  import { route, href } from '../lib/router';
  import { allSongs, songsReady, progress, toggleKnownChord, prefs } from '../lib/stores';
  import { chordFrName, chordShape, FINGER_NAMES } from '../lib/theory';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import SongPlayer from '../components/SongPlayer.svelte';
  import Scribble from '../components/Scribble.svelte';

  let ready = $state(false);
  songsReady.then(() => (ready = true));

  const song = $derived($allSongs.find((s) => s.id === $route.params.id));
  let stage = $state<'prep' | 'play'>('prep');

  const knownSet = $derived(new Set($progress.knownChords));
  const missing = $derived(song ? song.chords.filter((c) => !knownSet.has(c)) : []);

  function tipFor(name: string): string {
    const s = chordShape(name);
    if (!s) return '';
    const used = s.fingers.filter(Boolean);
    if (s.barre) return `Un barré avec l'${FINGER_NAMES[s.barre.finger]}. Appuie près de la frette, pas dessus.`;
    if (used.length === 1) return `Un seul doigt : l'${FINGER_NAMES[used[0]]}. Facile, profites-en.`;
    if (used.length === 0) return 'Rien à appuyer. Gratte, c’est tout.';
    return `${used.length} doigts. Pose d'abord le plus éloigné du sillet.`;
  }
</script>

{#if !song}
  <div class="page">
    {#if ready}
      <h1>Chanson introuvable</h1>
      <p class="muted" style="margin-top:1rem">Elle a peut-être été retirée. <a href={href('/chansons')}>Retour aux chansons</a>.</p>
    {:else}
      <p class="muted">On cherche la partition…</p>
    {/if}
  </div>
{:else}
  <div class="page song">
    <header class="head">
      <a class="back small" href={href('/chansons')}>← Chansons</a>
      <h1>{song.title}</h1>
      <p class="meta mono small">
        {song.artist}{song.artist ? ' · ' : ''}{song.level.label} · {song.chords.length} accords · {song.tempo} bpm · {song.level.rhythm}
      </p>
    </header>

    {#if stage === 'prep'}
      <section class="prep" aria-labelledby="need">
        <div class="prep-head">
          <span class="num">01</span>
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
              <p class="hand">Tu as tout ce qu'il faut.</p>
            </div>
          {:else}
            <p class="small muted">
              Encore {missing.length === 1 ? 'un accord' : `${missing.length} accords`} à apprivoiser :
              {missing.map(chordFrName).join(', ')}. Touche les diagrammes pour les entendre.
            </p>
          {/if}
          <div class="row">
            <button class="btn" onclick={() => { stage = 'play'; window.scrollTo({ top: 0 }); }}>Je suis prêt</button>
            <a class="btn-quiet" href={href('/exercices?pair=' + encodeURIComponent(song.chords.slice(0, 2).join('>')))}>M'entraîner aux changements</a>
          </div>
          <p class="small muted">Rythme conseillé : <span class="mono">{song.strum}</span> · Tempo de départ : {$prefs.tempoPct} %</p>
        </div>
      </section>
    {:else}
      <div class="play-head">
        <button class="linkish small" onclick={() => { stage = 'prep'; window.scrollTo({ top: 0 }); }}>← Revoir les accords</button>
      </div>
      <SongPlayer {song} />
    {/if}
  </div>
{/if}

<style>
  .head { display: grid; gap: 0.5rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--rule-strong); }
  .back { color: var(--ink-2); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; width: fit-content; }
  .back:hover { color: var(--ink); }
  h1 { font-size: var(--step-4); }
  .meta { color: var(--ink-2); }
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
