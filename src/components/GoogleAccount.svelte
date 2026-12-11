<script lang="ts">
  import { googleConfigured, account, lastSync, syncState, syncMessage, signIn, signOut, syncNow, reconnect } from '../lib/google';

  let busy = $state(false);
  let error = $state('');
  async function run(fn: () => Promise<void>) {
    busy = true;
    error = '';
    try {
      await fn();
    } catch (e) {
      error = e instanceof Error ? e.message : 'La connexion a échoué.';
    } finally {
      busy = false;
    }
  }
  const ago = (t: number) => {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'à l’instant';
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(t);
  };
</script>

<div class="acct">
  {#if !googleConfigured}
    <p class="small muted">
      La connexion avec Google n'est pas encore activée sur ce site. En attendant, tout reste sur cet appareil,
      et tu peux exporter ta progression plus bas.
    </p>
  {:else if !$account}
    <p class="small">
      Facultatif. Connecte-toi pour retrouver tes chansons, ta progression et tes réglages sur tous tes appareils.
    </p>
    <button class="gbtn" onclick={() => run(signIn)} disabled={busy}>
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
        <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.2-8.5 2.2-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
      </svg>
      {busy ? 'Connexion…' : 'Se connecter avec Google'}
    </button>
    <p class="small muted">
      Koa n'a pas de serveur : tes données sont copiées dans un dossier caché de ton Google Drive, que seul Koa peut
      lire. Koa ne voit pas tes autres fichiers. Les morceaux audio et les partitions restent sur l'appareil.
    </p>
  {:else}
    <div class="me">
      {#if $account.picture}<img src={$account.picture} alt="" width="44" height="44" referrerpolicy="no-referrer" />{/if}
      <div>
        <p class="name">{$account.name}</p>
        <p class="small muted">{$account.email}</p>
      </div>
    </div>
    <p class="small" role="status">
      {#if $syncState === 'syncing'}Synchronisation…
      {:else if $syncState === 'expired'}Pour continuer à synchroniser, confirme ta connexion (Google le demande toutes les heures).
      {:else if $syncState === 'error'}{$syncMessage}
      {:else if $lastSync}Synchronisé {ago($lastSync)}.{$syncMessage ? ' ' + $syncMessage : ''}
      {:else}Connecté.{/if}
    </p>
    <div class="row">
      {#if $syncState === 'expired' || $syncState === 'idle'}
        <button class="btn" onclick={() => run(reconnect)} disabled={busy}>{$syncState === 'idle' ? 'Synchroniser' : 'Confirmer et synchroniser'}</button>
      {:else}
        <button class="btn-quiet" onclick={() => run(syncNow)} disabled={busy || $syncState === 'syncing'}>Synchroniser maintenant</button>
      {/if}
      <button class="btn-quiet" onclick={signOut}>Se déconnecter</button>
    </div>
    <p class="small muted">Tes chansons, ta progression, tes réglages et « Ma liste » sont gardés dans ton Google Drive (dossier caché de Koa). Se déconnecter ne supprime rien sur cet appareil.</p>
  {/if}
  {#if error}<p class="small warn" role="alert">{error}</p>{/if}
</div>

<style>
  .acct { display: grid; gap: 0.75rem; max-width: 60ch; }
  .gbtn {
    justify-self: start; display: inline-flex; align-items: center; gap: 0.75rem; min-height: 44px; padding: 0 1rem;
    border: 1px solid #747775; border-radius: 4px; background: #fff; color: #1f1f1f; font: 500 15px/1 var(--sans); cursor: pointer;
  }
  .gbtn:hover:not(:disabled) { background: #f2f2f2; }
  .gbtn:disabled { opacity: 0.6; cursor: wait; }
  .me { display: flex; gap: 0.75rem; align-items: center; }
  .me img { border-radius: 50%; }
  .name { font-family: var(--serif); font-size: var(--step-1); }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .warn { color: var(--accent-text); }
</style>
