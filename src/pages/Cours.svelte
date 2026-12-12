<script lang="ts">
  // Les cours : la liste, ou un cours avec ses leçons sur une seule page.
  import { href, route } from '../lib/router';
  import { COURSES, lessonsDone, courseProgress, type Block } from '../lib/courses';
  import { instrument, prefs } from '../lib/stores';
  import { INSTRUMENT_LE, type Instrument } from '../lib/theory';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import ScaleView from '../components/ScaleView.svelte';
  import ProgressionPlayer from '../components/ProgressionPlayer.svelte';
  import LessonDone from '../components/LessonDone.svelte';

  const course = $derived(COURSES.find((c) => c.id === $route.params.id) ?? null);
  const inst = $derived($instrument);
  const forInst = <T,>(v: T[] | Record<Instrument, T[]>): T[] => (Array.isArray(v) ? v : v[inst]);
  const BASES_LESSONS = ['instrument', 'notes', 'lire', 'accords', 'rythme', 'changer', 'suite'];
  const basesDone = $derived(BASES_LESSONS.filter((l) => $lessonsDone.includes('bases/' + l)).length);
  const idx = $derived(course ? COURSES.indexOf(course) : -1);
  const nextCourse = $derived(idx >= 0 ? COURSES[idx + 1] ?? null : null);
  const blockKey = (b: Block, i: number) => `${b.type}-${i}`;
</script>

<div class="page">
  {#if !course}
    <header class="page-head">
      <h1>Cours</h1>
      <p class="lede">
        Des leçons courtes, à écouter et à jouer {INSTRUMENT_LE[inst]}. Commence par les bases, puis choisis : les gammes,
        le blues, le rock. Pour changer d'instrument, utilise le choix en haut de la page.
      </p>
    </header>
    <ol class="courses">
      <li>
        <a class="card" href={href('/bases')}>
          <span class="num mono">1</span>
          <span class="body">
            <span class="t">Les bases</span>
            <span class="small muted">Ton instrument, les notes, les accords, le rythme. Par là qu'on commence.</span>
            <span class="meter" aria-label="{basesDone} leçons sur {BASES_LESSONS.length}"><span style="width:{(100 * basesDone) / BASES_LESSONS.length}%"></span></span>
            <span class="small">{basesDone} / {BASES_LESSONS.length} leçons</span>
          </span>
        </a>
      </li>
      {#each COURSES as c, i (c.id)}
        {@const n = courseProgress(c, $lessonsDone)}
        <li>
          <a class="card" href={href('/cours/' + c.id)}>
            <span class="num mono">{i + 2}</span>
            <span class="body">
              <span class="t">{c.title}</span>
              <span class="small muted">{c.intro}</span>
              <span class="meter" aria-label="{n} leçons sur {c.lessons.length}"><span style="width:{(100 * n) / c.lessons.length}%"></span></span>
              <span class="small">{n} / {c.lessons.length} leçons · {c.level}</span>
            </span>
          </a>
        </li>
      {/each}
    </ol>
    <p class="small muted">
      Pour t'entraîner : les <a href={href('/exercices')}>exercices</a> et ta <a href={href('/progres')}>progression</a>.
    </p>
  {:else}
    <header class="page-head">
      <a class="back small" href={href('/cours')}>← Cours</a>
      <h1>{course.title}</h1>
      <p class="lede">{course.intro}</p>
      <nav class="toc" aria-label="Leçons">
        <ol>
          {#each course.lessons as l, i (l.id)}
            <li>
              <a href="#{l.id}"><span class="mono">{i + 1}</span> {l.title}</a>
              {#if $lessonsDone.includes(`${course.id}/${l.id}`)}<span class="ok" aria-label="terminée">✓</span>{/if}
            </li>
          {/each}
        </ol>
      </nav>
    </header>

    {#each course.lessons as l, i (course.id + l.id)}
      <section id={l.id} class="lesson" aria-labelledby="h-{l.id}">
        <h2 id="h-{l.id}"><span class="num mono">{i + 1}</span> {l.title}</h2>
        <div class="body">
          {#each l.blocks as b, k (blockKey(b, k))}
            {#if b.type === 'text'}
              <p>{b.text}</p>
            {:else if b.type === 'list'}
              <ul class="facts">{#each b.items as it}<li>{it}</li>{/each}</ul>
            {:else if b.type === 'tip'}
              <p class="tip"><span class="kicker">Astuce</span> {b.text}</p>
            {:else if b.type === 'chords'}
              <div class="diagrams">
                {#each forInst(b.chords) as name (name + inst)}<ChordDiagram {name} size="md" instrument={inst} showFr />{/each}
              </div>
              <p class="small muted">Touche un diagramme pour l'entendre.</p>
            {:else if b.type === 'scale'}
              {#key inst}<ScaleView name={b.name} root={b.root} positions={b.positions[inst]} instrument={inst} lowG={$prefs.lowG} />{/key}
              {#if b.note}<p class="small muted">{b.note}</p>{/if}
            {:else if b.type === 'progression'}
              <ProgressionPlayer bars={forInst(b.bars)} bpm={b.bpm} swing={b.swing} strum={b.strum} label={b.label} instrument={inst} lowG={$prefs.lowG} />
            {:else if b.type === 'tab'}
              <figure class="tabfig">
                <figcaption><strong>{b.title}</strong></figcaption>
                <pre class="tab mono" aria-label="Tablature : {b.title}">{b.tab[inst]}</pre>
                {#if b.note}<p class="small muted">{b.note}</p>{/if}
              </figure>
            {/if}
          {/each}
          <LessonDone id="{course.id}/{l.id}" />
        </div>
      </section>
    {/each}

    <section class="lesson end">
      <p>Bravo, tu as fait le tour de « {course.title} ». Le mieux maintenant : une chanson qui utilise tout ça.</p>
      <div class="row">
        <a class="btn" href={href('/catalogue?accords=1')}>Trouver une chanson</a>
        {#if nextCourse}<a class="btn-quiet" href={href('/cours/' + nextCourse.id)}>Cours suivant : {nextCourse.title}</a>{/if}
        <a class="btn-quiet" href={href('/cours')}>Tous les cours</a>
      </div>
    </section>
  {/if}
</div>

<style>
  .courses { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.75rem; max-width: 760px; }
  .card { display: flex; gap: 1rem; padding: 1rem 1.25rem; border: 1px solid var(--rule-strong); background: var(--paper); color: var(--ink); text-decoration: none; }
  .card:hover { border-color: var(--ink); }
  .card .num { font-size: var(--step-2); color: var(--accent-text); min-width: 1.5ch; }
  .card .body { display: grid; gap: 0.3rem; }
  .card .t { font-family: var(--serif); font-size: var(--step-2); line-height: 1.1; }
  .meter { display: block; height: 5px; background: var(--paper-2); border: 1px solid var(--rule); max-width: 260px; margin-top: 0.3rem; }
  .meter span { display: block; height: 100%; background: var(--accent); }
  .back { display: inline-block; margin-bottom: 0.75rem; }
  .toc ol { list-style: none; margin: 1.25rem 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35rem 1.25rem; }
  .toc a { min-height: 40px; display: inline-flex; gap: 0.4rem; align-items: center; }
  .toc .mono, .num { color: var(--accent-text); }
  .ok { color: var(--accent-text); margin-left: 0.25rem; }
  .lesson { display: grid; gap: 1rem; padding-block: 2rem; border-top: 1px solid var(--rule-strong); scroll-margin-top: calc(var(--header-h, 57px) + 0.5rem); }
  .lesson h2 { font-size: var(--step-2); display: flex; gap: 0.75rem; align-items: baseline; }
  .lesson .num { font-size: var(--step-0); }
  .body { display: grid; gap: 1rem; max-width: 76ch; }
  .facts { display: grid; gap: 0.4rem; padding-left: 1.1rem; margin: 0; }
  .tip { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .tip .kicker { display: block; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; }
  .tabfig { margin: 0; display: grid; gap: 0.4rem; }
  .tab { margin: 0; padding: 1rem; border: 1px solid var(--rule); background: var(--paper); overflow-x: auto; line-height: 1.5; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .end p { font-family: var(--serif); font-size: var(--step-1); }
</style>
