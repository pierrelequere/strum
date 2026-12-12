<script lang="ts">
  // « J'ai compris » : coche la leçon (gardé sur l'appareil, et dans le parcours de l'accueil).
  import { lessonsDone, toggleLesson } from '../lib/courses';
  let { id }: { id: string } = $props();
  const done = $derived($lessonsDone.includes(id));
</script>

<button class="done" class:on={done} aria-pressed={done} onclick={() => toggleLesson(id)}>
  <span aria-hidden="true">{done ? '✓' : '○'}</span> {done ? 'Leçon terminée' : 'J’ai compris, leçon terminée'}
</button>

<style>
  .done { justify-self: start; display: inline-flex; gap: 0.5rem; align-items: center; min-height: 44px; padding: 0 1rem; border: 1px solid var(--rule-strong); background: transparent; color: var(--ink); cursor: pointer; font: inherit; }
  .done:hover { border-color: var(--ink); }
  .done.on { border-color: var(--accent); color: var(--accent-text); }
</style>
