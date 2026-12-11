<script lang="ts">
  import { href } from '../lib/router';
  import { chordOfTheDay, chordFrName, chordShape, FINGER_NAMES } from '../lib/theory';
  import { pathOrder, progress, unlocked } from '../lib/stores';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import Scribble from '../components/Scribble.svelte';

  const today = chordOfTheDay();
  const shape = chordShape(today);
  const fingersUsed = shape ? new Set(shape.fingers.filter(Boolean)).size : 0;
  const todayTip = shape?.barre
    ? `Un barré : couche l'${FINGER_NAMES[shape.barre.finger]} bien à plat, près de la frette.`
    : fingersUsed <= 1
      ? 'Un doigt, pas plus. Le genre d’accord qui donne confiance.'
      : `${fingersUsed} doigts. Pose-les un par un, puis gratte doucement.`;

  const next = $derived(pathOrder.find((s) => $unlocked.has(s.id) && !$progress.knownSongs.includes(s.id)) ?? pathOrder[0]);
  const count = $derived($progress.knownSongs.length);
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
</script>

<div class="page home">
  <section class="hero">
    <div class="say">
      <p class="kicker">Koa · méthode de ukulélé</p>
      <h1>Trois accords, et tu joues déjà une <em>vraie</em> chanson.</h1>
      <p class="lede">Pas de solfège pour commencer. Des accords bien dessinés, des chansons qui défilent à ton rythme, et un peu de patience.</p>
    </div>

    <figure class="daily" aria-labelledby="daily-title">
      <p class="kicker" id="daily-title">Accord du jour · <span class="cap">{date}</span></p>
      <div class="daily-body">
        <ChordDiagram name={today} size="xl" showFr />
        <div class="note">
          <Scribble kind="arrow-down" width={44} height={44} />
          <p class="hand">Touche-le pour l'entendre.</p>
        </div>
      </div>
      <figcaption class="small muted">{todayTip}</figcaption>
    </figure>
  </section>

  <section class="start">
    <div class="start-num"><span class="num">À jouer maintenant</span></div>
    <div class="start-main">
      <h2><a href={href('/chanson/' + next.id)}>{next.title}</a></h2>
      <p class="muted">{next.artist} · {next.level.label} · {next.chords.map(chordFrName).join(', ')}</p>
      <div class="mini">
        {#each next.chords as c}<ChordDiagram name={c} size="sm" />{/each}
      </div>
      <a class="btn" href={href('/chanson/' + next.id)}>Ouvrir la chanson</a>
    </div>
  </section>

  <section class="how" aria-labelledby="how-title">
    <h2 id="how-title" class="visually-hidden">Comment on avance</h2>
    <ol>
      <li>
        <span class="num">01</span>
        <div><h3>Apprends deux accords</h3><p class="muted">Do et Sol 7 suffisent pour une dizaine de chansons. Le <a href={href('/accords')}>dictionnaire</a> te montre où poser chaque doigt.</p></div>
      </li>
      <li>
        <span class="num">02</span>
        <div><h3>Change sans t'arrêter</h3><p class="muted">Le <a href={href('/exercices')}>changement éclair</a> compte tes passages propres en une minute. Bats ton record, pas celui des autres.</p></div>
      </li>
      <li>
        <span class="num">03</span>
        <div><h3>Joue lentement, puis moins lentement</h3><p class="muted">Le lecteur démarre à 70 % du tempo. Monte quand ça sonne. {count ? `Tu sais déjà jouer ${count} chanson${count > 1 ? 's' : ''}.` : ''}</p></div>
      </li>
    </ol>
  </section>
</div>

<style>
  .hero {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 2.5rem;
    padding-bottom: clamp(2rem, 1rem + 4vw, 4.5rem); border-bottom: 1px solid var(--rule-strong);
  }
  .say { display: grid; gap: 1.25rem; align-content: start; }
  h1 { max-width: 13ch; }
  h1 em { color: var(--wood); }
  .lede { max-width: 40ch; font-family: var(--serif); font-variation-settings: 'opsz' 24; font-size: var(--step-1); line-height: 1.4; color: var(--ink-2); }
  .daily { margin: 0; display: grid; gap: 0.75rem; justify-items: start; }
  .cap { text-transform: none; }
  .daily-body { display: flex; align-items: flex-end; gap: 0.5rem; }
  .note { display: flex; flex-direction: column; align-items: flex-start; gap: 0.2rem; padding-bottom: 3rem; max-width: 9rem; }
  .note p { font-size: var(--step-0); line-height: 1.2; }
  .daily figcaption { max-width: 32ch; }
  @media (min-width: 880px) {
    .hero { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); align-items: end; }
    .daily { padding-left: 2rem; border-left: 1px solid var(--rule); }
  }

  .start {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem;
    padding-block: clamp(2rem, 1rem + 3vw, 3.5rem); border-bottom: 1px solid var(--rule);
  }
  .start-main { display: grid; gap: 0.75rem; justify-items: start; }
  .start h2 a { color: var(--ink); text-decoration: none; }
  .start h2 a:hover { text-decoration: underline; text-decoration-thickness: 1px; }
  .mini { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-block: 0.5rem; }
  @media (min-width: 880px) { .start { grid-template-columns: minmax(0, 3fr) minmax(0, 9fr); } }

  .how ol { list-style: none; margin: 0; padding: 0; }
  .how li {
    display: grid; grid-template-columns: 3rem minmax(0, 1fr); gap: 1rem;
    padding: 1.5rem 0; border-bottom: 1px solid var(--rule);
  }
  .how li { align-content: start; }
  .how li div { display: grid; gap: 0.35rem; max-width: 56ch; }
  .how h3 { font-size: var(--step-1); }
  @media (min-width: 880px) {
    .how ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 2.5rem; }
    .how li { grid-template-columns: minmax(0, 1fr); border-bottom: 0; }
  }
</style>
