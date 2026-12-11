<script lang="ts">
  import { href } from '../lib/router';
  import { chordOfTheDay, chordFrName, chordShape, FINGER_NAMES, INSTRUMENT_AU } from '../lib/theory';
  import { pathOrder, knownSongs, knownChords, unlocked, instrument } from '../lib/stores';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import Scribble from '../components/Scribble.svelte';

  const today = $derived(chordOfTheDay($instrument));
  const shape = $derived(chordShape(today, $instrument));
  const todayTip = $derived.by(() => {
    if (!shape) return '';
    const used = new Set(shape.fingers.filter(Boolean)).size;
    if (shape.barre && shape.barre.to - shape.barre.from >= 3) return `Un barré. Couche l'${FINGER_NAMES[shape.barre.finger]} bien à plat, juste derrière la frette, et ne force pas avec le pouce.`;
    if (shape.barre) return `Un petit barré avec l'${FINGER_NAMES[shape.barre.finger]}. Appuie près de la frette.`;
    if (used <= 1) return 'Un seul doigt. Vérifie que les cordes à vide sonnent bien.';
    return `${used} doigts. Pose d'abord celui qui est le plus loin du sillet, les autres suivent.`;
  });

  const next = $derived($pathOrder.find((s) => $unlocked.has(s.id) && !$knownSongs.has(s.id)) ?? $pathOrder[0]);
  const close = $derived(
    $pathOrder
      .filter((s) => s.id !== next.id)
      .map((s) => ({ song: s, missing: s.chords.filter((c) => !$knownChords.has(c)) }))
      .sort((a, b) => a.missing.length - b.missing.length || a.song.level.score - b.song.level.score)
      .slice(0, 4)
  );
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
</script>

<div class="page home">
  <h1 class="claim">Deux accords suffisent pour ta première chanson.</h1>

  <a class="start" href={href('/bases')}>
    <span class="label">Tu débutes ?</span>
    <span class="start-t">Commence par les bases : les notes, les accords, le rythme.</span>
    <span class="small muted">Sept petites leçons, environ dix minutes, avec des exemples à écouter. →</span>
  </a>

  <div class="top">
    <section class="now" aria-labelledby="now-title">
      <p class="label">À jouer maintenant, {INSTRUMENT_AU[$instrument]}</p>
      <h2 id="now-title"><a href={href('/chanson/' + next.id)}>{next.title}</a></h2>
      <p class="muted meta">
        {next.chords.map(chordFrName).join(', ')} · {next.tempo} bpm · {next.level.label.toLowerCase()}
      </p>
      <div class="mini">
        {#each next.chords as c}<ChordDiagram name={c} size="sm" />{/each}
      </div>
      <div class="row">
        <a class="btn" href={href('/chanson/' + next.id)}>Ouvrir la chanson</a>
        <a class="plain" href={href('/chansons')}>Toutes les chansons</a>
      </div>
    </section>

    <figure class="daily" aria-labelledby="daily-title">
      <h2 id="daily-title" class="label">Accord du jour, {date}</h2>
      <div class="daily-body">
        <ChordDiagram name={today} size="lg" showFr />
        <div class="note">
          <Scribble kind="arrow-down" width={40} height={40} />
          <p class="hand">touche-le pour l'entendre</p>
        </div>
      </div>
      <figcaption>{todayTip}</figcaption>
    </figure>
  </div>

  <section class="close" aria-labelledby="close-title">
    <h2 id="close-title">Ensuite</h2>
    <ul>
      {#each close as { song, missing }}
        <li>
          <a href={href('/chanson/' + song.id)}>{song.title}</a>
          <span class="mono chords">{song.chords.join(' ')}</span>
          <span class="small muted">
            {missing.length === 0 ? 'Tu as tous les accords.' : missing.length === 1 ? `Il te manque ${chordFrName(missing[0])}.` : `${missing.length} accords à apprendre.`}
          </span>
        </li>
      {/each}
    </ul>
  </section>
</div>

<style>
  .start {
    display: grid; gap: 0.25rem; margin-bottom: 2rem; padding: 1rem 1.25rem; max-width: 640px;
    border: 1px solid var(--accent); box-shadow: inset 4px 0 0 var(--accent); color: var(--ink); text-decoration: none;
  }
  .start:hover { background: var(--paper-2); }
  .start-t { font-family: var(--serif); font-size: var(--step-1); }
  .claim {
    font-size: var(--step-3);
    max-width: 22ch;
    padding-bottom: clamp(1.5rem, 1rem + 2vw, 2.5rem);
  }
  .top {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 2.5rem;
    border-top: 1px solid var(--rule-strong);
    padding-block: clamp(1.75rem, 1rem + 2vw, 3rem);
  }
  @media (min-width: 880px) {
    .top { grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); gap: 3.5rem; }
    .daily { border-left: 1px solid var(--rule); padding-left: 2.5rem; }
  }
  .label { font: 400 var(--step--1) / 1.4 var(--sans); color: var(--ink-2); margin: 0 0 0.6rem; }
  .now h2 { font-size: var(--step-4); }
  .now h2 a { color: var(--ink); text-decoration: none; }
  .now h2 a:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.12em; }
  .meta { margin-top: 0.6rem; }
  .mini { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; margin: 1.25rem 0 1.5rem; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.5rem; }
  .plain { color: var(--ink); min-height: 44px; display: inline-flex; align-items: center; }
  .daily { margin: 0; display: grid; justify-items: start; align-content: start; }
  .daily-body { display: flex; align-items: flex-end; gap: 0.25rem; }
  .note { display: flex; flex-direction: column; gap: 0.15rem; padding-bottom: 2.75rem; max-width: 8rem; }
  .note p { line-height: 1.2; }
  figcaption { margin-top: 0.75rem; max-width: 34ch; font-size: var(--step--1); color: var(--ink-2); }
  .close { border-top: 1px solid var(--rule); padding-top: 1.5rem; }
  .close h2 { font: 600 var(--step-0) var(--sans); margin-bottom: 0.5rem; }
  .close ul { list-style: none; margin: 0; padding: 0; }
  .close li {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.1rem 1.5rem; align-items: baseline;
    padding: 0.85rem 0; border-bottom: 1px solid var(--rule);
  }
  @media (min-width: 720px) { .close li { grid-template-columns: minmax(0, 5fr) minmax(0, 2fr) minmax(0, 3fr); } }
  .close a { font-family: var(--serif); font-size: var(--step-1); color: var(--ink); text-decoration: none; }
  .close a:hover { text-decoration: underline; text-decoration-thickness: 1px; }
  .chords { font-size: var(--step--1); }
</style>
