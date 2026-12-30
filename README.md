# 🎬 NextScenar

Studio d’écriture pour vidéos ciné & séries : un kanban pour suivre ce qu’il reste à tourner, des fiches préremplies par format, des infos TMDB modifiables et un prompteur pour le tournage.

## Fonctionnalités

- **Kanban** Idées → Écriture → Prêt à tourner → Tourné → Montage → Publié, avec glisser-déposer animé, annulation et confettis à la publication.
- **Filtres** par modèle utilisé et par tag ; ce qui ne tient pas sur la ligne passe dans « Plus ».
- **Modèles de fiches** : avis de série, avis de film, top, prochaines sorties, mes visionnages, actu, format libre. Tous modifiables, et supprimables (ceux d'origine se remettent en un clic) ; crée les tiens avec des variables (nombre, texte, choix, oui/non, date, film, et « Film de la fiche »), des blocs répétés ou optionnels, et partage-les en fichier. Rien ne change tant que tu n'as pas cliqué sur « Enregistrer ».
- **Éditeur par sections** (gras, surlignage, listes, citations…), plan réordonnable, sections « spoiler », durée estimée à l’oral.
- **TMDB** : recherche, films à venir, séries en cours. Affiche, synopsis, saisons, épisodes, casting, plateformes, bande-annonce… Tout reste modifiable.
- **Calendrier** : les fiches datées par jour (titre + statut), glisser-déposer vers une autre date ou vers « Sans date ».
- **Prompteur** : compte à rebours, défilement fluide, ligne de lecture, miroir (vitre de prompteur), plein écran, raccourcis clavier compatibles télécommande / pédale.
- Checklist de tournage, date de tournage, tags, priorité, recherche plein texte, export Markdown et sauvegarde JSON.

## Raccourcis

| Où | Touche | Action |
| --- | --- | --- |
| Tableau | `N` | Nouvelle fiche |
| Tableau | `C` | Basculer Kanban / Calendrier |
| Tableau | `/` ou `Ctrl+K` | Rechercher |
| Fiche | `Échap` | Fermer |
| Prompteur | `Espace` | Lecture / pause |
| Prompteur | `↑` `↓` | Vitesse |
| Prompteur | `←` `→` / `PageUp` `PageDown` | Section précédente / suivante |
| Prompteur | `+` `-` | Taille du texte |
| Prompteur | `M` / `F` | Miroir / plein écran |

## Développement

```bash
npm install
npm run dev
```

La clé API TMDB (gratuite sur themoviedb.org) peut être fournie par défaut au build via `VITE_TMDB_KEY` : en local dans un fichier `.env.local` (ignoré par git), et pour GitHub Pages dans le secret du dépôt `TMDB_KEY` (Settings → Secrets and variables → Actions). Une clé saisie dans les réglages de l’appli prend le dessus.

## Firebase (connexion Google + synchro)

Sans configuration Firebase, l’appli fonctionne en local (`localStorage`). Avec, elle demande une connexion Google et synchronise les fiches dans Firestore (`users/{uid}/cards/{id}`, réglages dans `users/{uid}`), avec cache hors ligne.

1. Créer un projet sur console.firebase.google.com (Google Analytics inutile).
2. **Authentication** → Commencer → Méthode de connexion → **Google** → Activer.
3. **Authentication → Paramètres → Domaines autorisés** : ajouter `slunox.github.io` (`localhost` y est déjà).
4. **Firestore Database** → Créer une base (mode production, région `eur3` par ex.), puis onglet **Règles** : coller le contenu de `firestore.rules` et publier.
5. **Paramètres du projet → Vos applications → Web (</>)** : enregistrer l’appli et copier la config dans `.env.local` (voir `.env.example`) et dans les secrets GitHub `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`.

À la première connexion, les fiches déjà présentes dans le navigateur sont ajoutées au compte.

## Publication

Le workflow `.github/workflows/deploy.yml` publie l’appli sur GitHub Pages à chaque push sur `main`.
À faire une fois dans le dépôt : **Settings → Pages → Source : GitHub Actions**.
