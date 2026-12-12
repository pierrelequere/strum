# Koa

Apprendre le ukulélé ou la guitare avec de vraies chansons. Site web installable (PWA), utilisable hors ligne, sans compte ni serveur.

Un sélecteur **Ukulélé / Guitare** en haut de chaque page change tout : diagrammes (4 ou 6 cordes), son, accordeur, manche, chansons, exercices. Chaque instrument garde sa propre progression.

- **Accords** : 192 accords par instrument (12 fondamentales × 16 couleurs), dessinés en SVG comme dans une vieille méthode imprimée. Au clic, l'accord est joué corde par corde puis gratté (synthèse Karplus-Strong, aucun fichier audio). Mode gaucher, Sol grave (ukulélé), vue « main ».
- **Chansons** : 8 chansons du domaine public, plus 4 grilles de chansons récentes auxquelles tu ajoutes tes propres paroles (elles restent sur l'appareil), au format ChordPro, classées par difficulté pour chaque instrument. À la guitare, elles démarrent dans la tonalité la plus simple (sans barré), la tonalité d'origine reste à un clic. Import de tes propres chansons (texte collé ou fichier `.cho`).
- **Lecteur** : accords au-dessus des syllabes, défilement au tempo, accord en cours et suivant en grand, compte à rebours avant chaque changement, tempo de 40 % à 100 %, boucle sur un passage, transposition avec suggestion de la tonalité la plus facile, écran « Ce qu'il te faut », écran maintenu allumé (Wake Lock).
- **Exercices** : changement éclair (record par paire), rythmiques en flèches avec métronome visuel et sonore, quiz au diagramme ou à l'oreille.
- **Outils** : accordeur au micro (G C E A ou E A D G B E, autocorrélation, aiguille SVG), métronome précis (planifié sur l'horloge audio), manche de 12 cases avec mode « trouve la note ».
- **Les bases** : un cours express par instrument (notes, accords, fondamentale, rythme), avec des exemples à écouter.
- **Lecteur** : bibliothèque de 747 fichiers Guitar Pro (ukulélé et guitare), ou ouvre une chanson en MP3 (Koa l'écoute et trouve ses accords, sur l'appareil) ou un fichier Guitar Pro ; Koa montre l'accord à jouer maintenant et le suivant, au fil de la musique, avec capodastre conseillé.
- **Progrès** : chemin dessiné à la main, chaque chanson apprise ouvre la suivante. Pas de points ni de badges.
- **Thèmes** : Carnet (défaut), Nuit, Plage 1962. Mémorisés dans `localStorage`, `prefers-color-scheme` respecté au premier lancement.

Lighthouse (mobile, build de production) : 95 à 100 en performance, 100 en accessibilité, bonnes pratiques et SEO, sur les 8 pages.

## Démarrer

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run build      # vérification TypeScript (svelte-check) puis build dans dist/
npm run preview    # sert dist/ sur http://localhost:4173, service worker compris
```

Le service worker n'est actif qu'en build de production (`npm run build` puis `npm run preview`), pas en `npm run dev`.

## Déployer

### Netlify

1. Pousse le dossier sur GitHub, GitLab ou Bitbucket.
2. Sur Netlify : **Add new site → Import an existing project**, choisis le dépôt.
3. Les réglages sont lus dans `netlify.toml` (commande `npm run build`, dossier `dist`, redirections et en-têtes). Clique sur **Deploy**.

Sans dépôt : `npm run build`, puis glisse le dossier `dist/` sur https://app.netlify.com/drop. Le fichier `public/_redirects` (copié dans `dist/`) garde les adresses comme `/chansons` valides au rechargement.

### Vercel

1. Sur Vercel : **Add New → Project**, importe le dépôt.
2. Framework : *Vite* (détecté). Les réglages sont dans `vercel.json`. Clique sur **Deploy**.

En ligne de commande : `npx vercel` puis `npx vercel --prod`.

### GitHub Pages (dans un sous-dossier)

Koa peut vivre dans un sous-dossier grâce à la variable `BASE` :

```bash
npm run build:gh   # BASE=/strum/ et copie index.html en 404.html
```

Publie ensuite le contenu de `dist/` sur la branche `main` du dépôt `strum` (le code source vit sur la branche `source`). Le site est sur `https://pierrelequere.github.io/strum/`. Pour un autre nom de dépôt, change `/strum/` dans le script `build:gh` du `package.json`. Sous Windows, lance plutôt `set BASE=/strum/&& npx vite build` puis copie `dist/index.html` en `dist/404.html`.

## Structure

```
koa/
├── index.html                 page unique, thème appliqué avant l'affichage
├── vite.config.ts             Vite, Svelte, PWA (manifest + Workbox), préchargement des polices
├── netlify.toml / vercel.json déploiement
├── public/                    favicon.svg, icônes PNG (192, 512, maskable), robots.txt, _redirects
├── scripts/                   SVG sources des icônes + icons.mjs pour les régénérer
└── src/
    ├── main.ts / App.svelte   point d'entrée, en-tête, routeur, mises à jour du service worker
    ├── styles/                fonts.css (woff2 auto-hébergés), base.css (thèmes en variables)
    ├── lib/
    │   ├── theory.ts          notes, accords, doigtés (livre + recherche automatique), transposition
    │   ├── chordpro.ts        lecture du ChordPro, minutage, difficulté, tonalité la plus facile
    │   ├── audio.ts           Karplus-Strong, grattage, clics, métronome planifié
    │   ├── pitch.ts           détection de hauteur par autocorrélation
    │   ├── db.ts              IndexedDB (réglages, progression, chansons importées)
    │   ├── catalog.ts         catalogue, liens vers les sites d'accords, de paroles et d'écoute
    │   ├── scores.ts          fichiers Guitar Pro / MusicXML gardés sur l'appareil
    │   ├── gpchords.ts        accords d'un fichier (écrits ou devinés) et position de lecture
    │   ├── stores.ts          état partagé, thème, chemin de progression
    │   └── router.ts          routeur sans dépendance, compatible sous-dossier
    ├── components/            ChordDiagram, HandView, SongPlayer, Tuner, MetronomeTool,
    │                          Fretboard, Scribble (annotations tracées), InstallPrompt
    ├── pages/                 Home, Bases, Chords, Songs, SongPage, Catalog, Lecteur, Exercises, Tools, Progress, Settings
    └── songs/                 les 8 chansons .cho
```

## Les chansons

| Chanson | Origine | Accords (ukulélé, tonalité d’origine) |
|---|---|---|
| Au clair de la lune | Traditionnel français | C G7 |
| Frère Jacques | Traditionnel français | C G7 |
| Clementine | Percy Montrose, 1884 | C G7 |
| Aloha ʻOe | Liliʻuokalani, 1878 | C F G7 |
| Oh! Susanna | Stephen Foster, 1848 | C G7 F |
| À la claire fontaine | Traditionnel français | C G7 F |
| Amazing Grace | John Newton, 1779 | C C7 F G7 |
| When the Saints Go Marching In | Traditionnel | C G7 C7 F |

Toutes sont du domaine public. *You Are My Sunshine* (1940) n'est pas incluse : elle est encore protégée.

### Les cours et le parcours de 1 à 7

- **Accueil** : un parcours en 7 étapes (ton instrument, notes et diagrammes, premiers accords, rythme, première chanson, gammes et blues, rock), avec l'étape à faire maintenant et un bouton « Continuer ». Une étape est faite quand ses leçons sont cochées (« J'ai compris, leçon terminée »), gardées sur l'appareil (clé `lessons`).
- **`/cours`** : Les bases (`/bases`), puis trois cours écrits en données dans `src/lib/courses.ts`, avec des variantes ukulélé et guitare :
  - **Les gammes** : gamme majeure (Do), pentatonique mineure (La, la « boîte » de la 5ᵉ case à la guitare), gamme blues, première improvisation sur une grille ;
  - **Le blues** : grille de 12 mesures en La (I–IV–V), accords de septième, shuffle, riff de boogie ;
  - **Le rock** : rythmique en croches, power chords (tablatures), grilles I–IV–V et I–♭VII–IV, premier solo.
- Composants : `ScaleView` (la gamme sur le manche, à écouter en montant et en descendant, fondamentale en couleur), `ProgressionPlayer` (une grille jouée en boucle, rythmiques pop, rock ou shuffle, tempo réglable, mesure en cours en surbrillance), `LessonDone`.

### Les bases : un cours express par instrument

`/bases` (`src/pages/Bases.svelte`) : sept petites leçons qui suivent l'instrument choisi en haut de la page (ukulélé ou guitare) : l'instrument et ses cordes (à écouter), les notes (Do = C… et un manche cliquable sur les premières cases), lire un diagramme d'accord et une tablature, les accords et la fondamentale (majeur, mineur, septième, à écouter), le rythme (temps, mesure, durées, et trois rythmiques jouées avec le métronome), changer d'accord, et la suite.

### « Envoyer à Koa » (bouton des favoris)

`/importer` donne un bouton à glisser dans la barre de favoris. Sur la page d'une chanson (accords et paroles, sur n'importe quel site), un clic envoie le texte de la page à Koa dans l'adresse (partie après `#`, jamais transmise à un serveur). `src/pages/Importer.svelte` en extrait **seulement les accords** et les parties (`src/lib/paste.ts`), jette les paroles, devine le titre et l'artiste, puis enregistre la grille **sur l'appareil**, pour l'usage personnel de la personne, ou la joue sans l'enregistrer. La fiche de la chanson renvoie vers les paroles sur Genius, Musixmatch et Paroles.net. Rien n'est partagé ni publié.

### Bibliothèque Guitar Pro (747 morceaux, ukulélé et guitare)

`public/bibliotheque/` : un fichier `.gp3` par grille d'accords, avec deux pistes (ukulélé GCEA, guitare EADGBE), un diagramme à chaque changement d'accord, une rythmique grattée (bas, bas-haut, haut, bas-haut, avec le sens des coups), le tempo et les parties (Intro, Couplet, Refrain…) en repères. Les grilles viennent du McGill Billboard Project (739, licence CC0) et des 8 chansons du domaine public de Koa : **ni mélodie ni paroles**, donc aucun droit à demander.

- Fabrication : `npx tsx scripts/bibliotheque/exporter.ts > /tmp/bibliotheque.json` (grilles et doigtés de Koa), puis `python3 scripts/bibliotheque/fabriquer_gp3.py /tmp/bibliotheque.json public/bibliotheque` (PyGuitarPro). `index.json` liste les morceaux.
- Dans le Lecteur : recherche par titre ou artiste, ouverture en un clic sans enregistrer, piste de l'instrument choisi affichée d'abord, accord en cours et suivant pendant la lecture, téléchargement du `.gp3` (s'ouvre dans TuxGuitar et Guitar Pro). Depuis une fiche du catalogue : « Ouvrir en Guitar Pro », ou l'adresse `/lecteur?bib=bb-297`.
- Les fichiers ne sont pas préchargés : chacun est gardé en cache quand on l'ouvre.

### Reconnaissance d'accords par IA (modèle BTC, sur l'appareil)

Les accords des enregistrements (MP3, M4A…) sont reconnus par **BTC**, « A Bi-Directional Transformer for Musical Chord Recognition » (Jonggwon Park et al., ISMIR 2019, [licence MIT](public/models/BTC-LICENSE.txt)), version 170 accords. Il tourne **dans le navigateur**, dans un worker, sans serveur ni abonnement :

- `public/models/btc-chords.bin` (poids en float16, 5,7 Mo) et `btc-chords.json` (formes, normalisation) : téléchargés à la première analyse puis gardés en cache (service worker, `CacheFirst`), jamais préchargés.
- `src/lib/btc-core.ts` : spectre à Q constant identique à `librosa.cqt` (144 bandes, 24 par octave depuis Do1, pas de 2048 à 22 050 Hz, par tranches de 10 s), puis le transformeur (8 couches bidirectionnelles, 128 dimensions, fenêtres de 108 trames), écrits sans dépendance. `src/lib/btc.worker.ts` l'exécute hors de la page, `src/lib/btc.ts` dialogue avec lui.
- `src/lib/chorddetect.ts` : `detectChords` garde l'analyse classique pour le tempo et les temps (et en secours si le modèle ne peut pas être chargé), prend les accords du modèle, supprime les accords de moins de 0,45 s et range la grille en mesures. Les noms sont ramenés à ceux de Koa (C:min7 → Cm7, A#:hdim7 → Bbm7b5…).
- Vérifications : le JavaScript donne le même accord que la référence Python (librosa + numpy, `scripts/btc/reference_numpy.py`) sur 97 % des trames ; le passage en float16 ne change aucune trame. Sur les morceaux de test de grille connue, accord juste **97,8 %** du temps en moyenne (contre 94 % avec l'analyse classique). Environ 3 s pour une minute de musique.
- Les poids viennent du fichier `btc_model_large_voca.pt` du dépôt de l'auteur ; `scripts/btc/extraire_poids.py` les lit sans PyTorch, en refusant tout ce qui n'est pas un tableau de nombres.

### Le Lecteur : les accords d'une chanson à l'écoute

`/lecteur` ouvre aussi un enregistrement (MP3, M4A, AAC, WAV, OGG, Opus, FLAC ; 60 Mo au plus). Koa l'écoute **sur l'appareil** (rien n'est envoyé) et trouve ses accords, puis les montre pendant la lecture : accord en cours en grand, suivant avec le nombre de temps avant le changement, frise cliquable pour réécouter un passage, vitesse 60 à 100 % sans changer la hauteur, et suggestion de **capodastre** quand la tonalité est difficile pour l'instrument (Si♭ Mi♭ Fa7 → capo 3 : Sol Do Ré7). La grille peut être enregistrée dans « Les miennes ».

`src/lib/chorddetect.ts`, sans dépendance :

1. décodage par le navigateur, passage en mono à 11 025 Hz (OfflineAudioContext) ;
2. estimation de l'accordage (pics du spectre, moyenne circulaire de l'écart au demi-ton) ;
3. chromagramme (FFT 4 096 points, pas de 1 024) pour les médiums-aigus et pour la basse ;
4. tempo et temps par flux spectral et autocorrélation (avec les multiples du temps) ;
5. un accord par temps parmi 36 modèles (majeur, mineur, septième), fondamentale renforcée par la basse, lissage par Viterbi ;
6. instant exact de chaque changement recherché trame par trame ; mesures de 4 temps calées sur les changements.

Sur des morceaux de test dont la grille est connue (guitare grattée, basse, mélodie, batterie, de 76 à 140 bpm, y compris désaccordés d'un tiers de demi-ton), l'accord juste est trouvé 91 à 97 % du temps. L'analyse prend moins d'une seconde pour deux minutes de musique. L'analyse est gardée avec le fichier (clé `analysis:<id>`). `src/components/ChordFollow.svelte` affiche l'accord en cours pour les enregistrements comme pour les fichiers Guitar Pro.

### Le Lecteur : les accords d'un fichier Guitar Pro, au fil de la musique

`/lecteur` (l'ancienne adresse `/studio` y mène) ouvre un fichier Guitar Pro (`.gp`, `.gp3`, `.gp4`, `.gp5`, `.gpx`) ou MusicXML (`.xml`, `.musicxml`, `.mxl`) et montre, pendant la lecture, **l'accord à jouer maintenant** (grand diagramme, pour l'instrument choisi) et **le suivant**, avec le nombre de temps avant le changement. Une frise de tous les accords permet de sauter à n'importe quel endroit ; la partition et la tablature défilent en dessous.

- `src/lib/gpchords.ts` lit les accords écrits dans le fichier (diagrammes Guitar Pro ou noms d'accords). Si le fichier n'en a pas, Koa les devine à partir des notes jouées ensemble, par demi-mesure, et le signale.
- Le rendu et le son viennent d'[alphaTab](https://alphatab.net) (MPL-2.0), chargé seulement à l'ouverture d'un fichier (environ 325 Ko compressés). Le plugin `@coderline/alphatab-vite` copie la police Bravura et la SoundFont SONiVOX dans `public/font/` et `public/soundfont/` (ignorés par git) ; le service worker les garde pour jouer hors ligne.
- Les fichiers restent dans IndexedDB (`src/lib/scores.ts`), rien n'est envoyé. Suppression d'un fichier ou de plusieurs (« Gérer »), toujours annulable quelques secondes.
- Exemple : `public/exemples/au-clair-de-la-lune.gp3` (traditionnel, domaine public ; mélodie guitare, mélodie ukulélé, accords), fabriqué par `scripts/make_example_gp3.py` avec PyGuitarPro (`pip install pyguitarpro`). TuxGuitar exporte en .gp5 ou MusicXML (Fichier › Exporter).

Crédits : alphaTab (MPL-2.0, CoderLine), police Bravura (SIL Open Font License), SoundFont SONiVOX EAS (Apache 2.0).

### Le catalogue : 2 391 chansons, accords et paroles chez ceux qui en ont les droits

`/catalogue` cherche parmi 2 391 chansons (titre, artiste, année ; filtres langue, époque, ordre ; « Ma liste » et « Consultées récemment », gardées sur l'appareil). Une fiche par chanson ouvre, dans un nouvel onglet :

- **les accords** : La Boîte à chansons, Ultimate Guitar, Songsterr (la grille Koa en premier quand elle existe) ;
- **les paroles** : Paroles.net, Genius, Musixmatch ;
- **l'écoute** : YouTube, Deezer, Spotify.

Koa n'affiche, ne copie et ne stocke ni accords ni paroles de ces sites.

**Accords dans Koa** (filtre « ♪ Accords dans Koa », lien « ♪ Jouer ») :

- **739 grilles du [McGill Billboard Project](https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset)/)**, transcrites par des musicologues et publiées sous licence CC0 (Burgoyne, Wild et Fujinaga, « An Expert Ground Truth Set for Audio Chord Recognition and Music Analysis », ISMIR 2011). `scripts/make_mcgill.py` les convertit en `public/accords-billboard.json` : parties traduites (Couplet, Refrain, Pont…), accords enrichis ramenés à leur forme simple (C:maj(9) → Cadd9, C:13 → C7…), tempo calculé à partir des minutages. Elles sont rattachées à la chanson du catalogue (même titre, même artiste) ou ajoutées au catalogue. `src/lib/billboard.ts` en fait une grille ChordPro jouée par le lecteur de chansons (`/chanson/bb-<n>`), dans la tonalité la plus facile pour l'instrument.
- **Tes grilles** : pour les autres chansons (la chanson française en particulier), la fiche propose de coller une page d'accords ou de taper les accords. `src/lib/paste.ts` ne garde que les accords (notation anglaise ou française : Lam, Sol7…) et les noms des parties, jette les lignes de paroles, et enregistre la grille sur l'appareil, dans « Les miennes ». Titres anglais : les chansons entrées dans le top 3 du Billboard Hot 100 depuis 1958, extraites du projet ouvert [utdata/rwd-billboard-data](https://github.com/utdata/rwd-billboard-data) (licence MIT) par `scripts/make_catalog.py`, dans `public/catalogue-en.json`. Titres français : une liste choisie à la main dans `src/lib/catalog.ts`.

### Chansons récentes : « tes paroles, nos accords »

Les paroles d'une chanson récente sont protégées par le droit d'auteur ; un enchaînement d'accords simple ne l'est pas. Koa sépare donc les deux :

1. Koa fournit une **grille d'accords sans paroles** (`{x_grid: true}`), avec un lien vers la version officielle (`{x_link: …}`). Quatre grilles sont incluses : *I'm Yours*, *Let It Be*, *Stand by Me*, *Somewhere Over the Rainbow*. Ce sont des grilles simplifiées, à vérifier à l'oreille.
2. La personne colle les paroles depuis une source légale (livret, site ou appli de paroles sous licence), une ligne de paroles par ligne d'accords, une ligne vide entre les parties.
3. `src/lib/merge.ts` place chaque accord sur le mot qui correspond à sa position dans la mesure. On peut ensuite déplacer un accord : on le touche, puis on touche le mot.
4. La chanson complétée est enregistrée **uniquement sur l'appareil** (IndexedDB), avec `{x_from: <id de la grille>}`.

Règles à garder si tu fais évoluer Koa : les paroles ne sont jamais envoyées à un serveur, aucune fonction ne permet de partager une chanson complétée, et Koa ne livre jamais lui-même de paroles d'une chanson protégée. C'est ce qui maintient l'usage dans le cadre de la copie privée (source licite, usage strictement privé). Pour un usage public ou commercial, fais valider par un juriste.

Pour ajouter une grille : un fichier `src/songs/g-<nom>.cho` avec `{x_grid: true}`, des sections, et une ligne d'accords par ligne de paroles (`[C] [G] [Am] [F]`, `[F:2] [C:2]` pour deux accords dans la mesure).

### Écrire une chanson en ChordPro

```
{title: Ma chanson}
{artist: Moi}
{key: C}
{tempo: 90}
{time: 4/4}
{x_strum: ↓ ↓↑ ↑↓↑}

{start_of_verse: Couplet 1}
[C]Une ligne de pa[G7]roles,
[F]les accords entre cro[C]chets.

{start_of_chorus}
[C:2]Deux temps, [G7:2]deux temps.
{end_of_chorus}
```

- `[C]` dure **une mesure** par défaut ; `[C:2]` dure **2 temps**. C'est ce qui permet au lecteur de défiler au bon tempo.
- Directives reconnues : `title` (`t`), `subtitle` (`st`), `artist`, `key`, `tempo`, `time`, `comment` (`c`), `start_of_chorus` / `end_of_chorus` (`soc` / `eoc`), `start_of_verse` (`sov`), et les extensions `x_strum` (rythme conseillé) et `x_note` (conseil affiché avant la chanson).
- Pour ajouter une chanson au livre, dépose un fichier `.cho` dans `src/songs/`. Elle apparaît dans la bibliothèque et sur le chemin de progression, triée par difficulté.

## Connexion avec Google (facultative)

Elle sert uniquement à **synchroniser** entre appareils : réglages, progression, chansons enregistrées et « Ma liste » sont copiés dans le dossier caché de l'application du Google Drive de la personne (`appDataFolder`, portée `drive.appdata`). Koa ne voit aucun autre fichier, n'a pas de serveur, et le jeton d'accès reste en mémoire (seuls le nom, l'e-mail et la photo sont gardés dans `localStorage`). La fusion garde toujours le meilleur des deux côtés : accords et chansons connus réunis, records et scores au maximum, chansons ajoutées. Les fichiers audio et les partitions ne sont pas envoyés. Code : `src/lib/google.ts`, `src/components/GoogleAccount.svelte`.

Pour l'activer :

1. Console Google Cloud › créer un projet › API et services › **activer l'API Google Drive**.
2. Écran de consentement OAuth : type « Externe », portées `openid`, `email`, `profile` et `.../auth/drive.appdata`. En mode « Test », ajouter les adresses autorisées (utilisateurs test).
3. Identifiants › Créer › **ID client OAuth** › « Application Web », origine JavaScript autorisée : `https://pierrelequere.github.io` (et `http://localhost:5173` pour le développement).
4. Mettre l'identifiant dans `.env` (`VITE_GOOGLE_CLIENT_ID=…`, voir `.env.example`) puis reconstruire et republier. L'identifiant client n'est pas un secret : il est visible dans le site.

## Morceaux temporaires

Dans le Lecteur, « Ouvrir sans garder » lit un fichier (audio ou partition) sans l'enregistrer : il reste en mémoire pendant la séance et disparaît à la fermeture de Koa, son analyse n'est pas gardée non plus. Une grille trouvée à l'écoute ou collée depuis le catalogue peut aussi être jouée « sans l'enregistrer » ; la page de la chanson propose alors « Le garder ».

## Notes techniques

- **Doigtés** : les accords courants viennent d'une table « comme dans les méthodes », une par instrument ; les autres sont trouvés par une recherche sur le manche (fenêtre de 4 cases, notes obligatoires présentes, doigts attribués automatiquement, barré détecté ; à la guitare, la basse est la fondamentale et seules les cordes graves peuvent être étouffées). Les 384 doigtés (192 par instrument) ont été vérifiés note par note.
- **Difficulté d'une chanson** : calculée pour chaque instrument à partir du nombre d'accords, de l'accord le plus dur (un barré complet compte lourd à la guitare), de la vitesse des changements, de la densité du rythme et de la mesure à 3 temps.
- **Son** : chaque note est une ligne à retard amortie excitée par un bruit adouci (Karplus-Strong avec interpolation pour la justesse), mise en cache par hauteur.
- **Métronome et lecteur** : un minuteur court planifie les clics 120 ms à l'avance sur `AudioContext.currentTime` ; l'affichage lit la même horloge dans `requestAnimationFrame`.
- **Hors ligne** : Workbox met en cache l'appli, les polices, les icônes et les chansons dès la première visite. Les chansons importées, la progression et les records sont dans IndexedDB (entrées guitare préfixées `g:`).
- **Accessibilité** : navigation clavier complète, lien d'évitement, `aria-label` descriptifs sur chaque diagramme (« Do majeur : annulaire case 3 corde La. À vide : Sol, Do, Mi. »), contrastes AA dans les trois thèmes, `prefers-reduced-motion` respecté. Espace lance ou arrête le lecteur ; pendant le changement éclair, Espace compte un changement.
- **Polices** : Fraunces (titres), IBM Plex Sans (texte), IBM Plex Mono (accords, tempos), en woff2 latin auto-hébergés, `font-display: swap`, les deux du premier écran préchargées.

## Navigateurs

Chrome, Edge, Firefox et Safari récents. L'accordeur demande l'accès au micro (HTTPS obligatoire, `localhost` accepté). Le maintien de l'écran allumé n'existe pas sur tous les navigateurs ; le lecteur fonctionne sans.
