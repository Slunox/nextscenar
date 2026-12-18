# Tests de bout en bout

Ils ouvrent la vraie appli dans un navigateur et rejouent les parcours importants :
écriture, palette, recherche, prompteur (répétition, reprise, prises), télécommande
entre deux appareils, dictée et prompteur à la voix.

```
npm run e2e
```

- L'appli tourne sans compte (ni Firebase ni TMDB), sur le port 5179.
- La télécommande est testée avec deux navigateurs reliés par un faux document
  partagé, et la reconnaissance vocale est simulée (`e2e/helpers.ts`).
- En local, les tests utilisent Microsoft Edge déjà installé ; sur GitHub, Chromium.
  Le site n'est déployé que si ces tests passent.
