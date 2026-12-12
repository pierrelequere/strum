<script lang="ts">
  import { href } from '../lib/router';
  import { chordOfTheDay, chordFrName, chordShape, FINGER_NAMES, INSTRUMENT_AU } from '../lib/theory';
  import { pathOrder, knownSongs, unlocked, instrument } from '../lib/stores';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import Scribble from '../components/Scribble.svelte';
  import { PATH, lessonsDone } from '../lib/courses';

  // Le parcours de 1 à 7 : l'étape à faire maintenant est la première pas encore faite.
  const steps = $derived(PATH.map((p) => ({ ...p, ok: p.done($lessonsDone, $knownSongs.size) })));
  const doneCount = $derived(steps.filter((s) => s.ok).length);
  const nextStep = $derived(steps.find((s) => !s.ok) ?? null);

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
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
</script>

<div class="page home">
  <h1 class="claim">Deux accords suffisent pour ta première chanson.</h1>

  <section class="path" aria-labelledby="path-title">
    <div class="path-head">
      <h2 id="path-title">Ton parcours, de 1 à 7</h2>
      <p class="small muted">{doneCount} / 7 étapes · coche « J'ai compris » à la fin de chaque leçon</p>
    </div>
    {#if nextStep}
      <a class="btn go" href={href(nextStep.href)}>{doneCount ? 'Continuer' : 'Commencer'} : {nextStep.n}. {nextStep.title} →</a>
    {:else}
      <p class="bravo">Bravo, tu as fait tout le parcours. Choisis une chanson et joue !</p>
    {/if}
    <ol class="steps">
      {#each steps as st (st.n)}
        <li class:ok={st.ok} class:next={nextStep?.n === st.n}>
          <a href={href(st.href)}>
            <span class="n mono" aria-hidden="true">{st.ok ? '✓' : st.n}</span>
            <span class="st-body">
              <span class="st-t">{st.title}</span>
              <span class="small muted">{st.text}</span>
            </span>
            <span class="state small">{st.ok ? 'fait' : nextStep?.n === st.n ? 'maintenant' : ''}</span>
          </a>
        </li>
      {/each}
    </ol>
  </section>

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


</div>

<style>
  .path { display: grid; gap: 1rem; margin-bottom: 2.5rem; }
  .path-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.25rem 1rem; }
  .path-head h2 { font-size: var(--step-2); }
  .go { justify-self: start; font-size: var(--step-0); }
  .bravo { font-family: var(--serif); font-size: var(--step-1); }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.4rem; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 880px) { .steps { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1rem; } }
  .steps a { display: grid; grid-template-columns: 2.4rem minmax(0, 1fr) auto; gap: 0.75rem; align-items: center; padding: 0.7rem 0.9rem; border: 1px solid var(--rule); color: var(--ink); text-decoration: none; min-height: 64px; }
  .steps a:hover { border-color: var(--ink); }
  .n { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 50%; border: 1px solid var(--rule-strong); font-size: var(--step-0); }
  .st-body { display: grid; gap: 0.1rem; }
  .st-t { font-family: var(--serif); font-size: var(--step-1); line-height: 1.15; }
  .state { color: var(--ink-2); }
  .ok .n { background: var(--ink); border-color: var(--ink); color: var(--paper); }
  .ok .st-t { color: var(--ink-2); }
  .next a { border-color: var(--accent); box-shadow: inset 4px 0 0 var(--accent); }
  .next .n { background: var(--accent); border-color: var(--accent); color: var(--paper); }
  .next .state { color: var(--accent-text); font-weight: 600; }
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
</style>
