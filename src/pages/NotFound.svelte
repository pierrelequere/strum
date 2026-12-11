<script lang="ts">
  import { href } from '../lib/router';
</script>

<div class="page">
  <h1>Page introuvable</h1>
  <p class="muted" style="margin-top:1rem;max-width:40ch">Elle n'existe pas, ou plus. <a href={href('/')}>Retour à l'accueil</a>, ou va droit aux <a href={href('/chansons')}>chansons</a>.</p>
</div>
