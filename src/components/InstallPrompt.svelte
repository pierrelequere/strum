<script lang="ts">
  // Invite d'installation discrète, jamais en plein milieu d'une chanson.
  import { onMount } from 'svelte';

  interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
  let deferred = $state<BIPEvent | null>(null);
  let ios = $state(false);
  let hidden = $state(true);

  onMount(() => {
    let dismissed = false;
    try { dismissed = localStorage.getItem('koa-install-dismissed') === '1'; } catch { /* rien */ }
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (dismissed || standalone) return;
    ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (ios) hidden = false;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferred = e as BIPEvent;
      hidden = false;
    };
    addEventListener('beforeinstallprompt', onPrompt);
    addEventListener('appinstalled', () => (hidden = true));
    return () => removeEventListener('beforeinstallprompt', onPrompt);
  });

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    hidden = true;
  }
  function dismiss() {
    hidden = true;
    try { localStorage.setItem('koa-install-dismissed', '1'); } catch { /* rien */ }
  }
</script>

{#if !hidden}
  <div class="install">
    {#if deferred}
      <p class="small">Garde Koa sur ton écran d'accueil : il marche même sans réseau, au fond du jardin.</p>
      <div class="row">
        <button class="btn-quiet" onclick={install}>Installer Koa</button>
        <button class="link small" onclick={dismiss}>Non merci</button>
      </div>
    {:else if ios}
      <p class="small">Sur iPhone : touche <span class="mono">Partager</span>, puis <em>Sur l'écran d'accueil</em>. Koa marchera hors ligne.</p>
      <button class="link small" onclick={dismiss}>Compris</button>
    {/if}
  </div>
{/if}

<style>
  .install { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; max-width: 560px; }
  .row { display: flex; gap: 0.5rem; align-items: center; }
  .link { background: none; border: 0; color: var(--ink-2); text-decoration: underline; text-underline-offset: 0.2em; cursor: pointer; min-height: 44px; padding: 0 0.4rem; }
</style>
