# 🎬 NextScenar

Studio d’écriture pour vidéos ciné & séries : un kanban pour suivre ce qu’il reste à tourner, des fiches préremplies par format, des infos TMDB modifiables et un prompteur pour le tournage.

## Fonctionnalités

- **Kanban** Idées → Écriture → Prêt à tourner → Tourné → Montage → Publié, avec glisser-déposer animé, annulation et confettis à la publication.
- **Templates par catégorie** : avis de série, avis de film, Top 5, prochaines sorties, mes visionnages, actu, format libre.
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

Les données sont enregistrées dans le `localStorage`. Le store (`src/store.ts`) est la seule couche de données : c’est là qu’on branchera Firebase.

## Publication

Le workflow `.github/workflows/deploy.yml` publie l’appli sur GitHub Pages à chaque push sur `main`.
À faire une fois dans le dépôt : **Settings → Pages → Source : GitHub Actions**.
