# Suivi Réorganisation Routes

Application web de suivi des réorganisations NRO (étapes A à G) pour l’équipe Optimisation des itinéraires.

- **Étapes NRO** : avancement de chaque tâche et sous-tâche, notes, documents de référence.
- **Routes et pré-préparation** : routes du bureau, choix d’horaires du bureau, statut temps plein / temps partiel,
  et grille de suivi des tâches de l’étape A pour chaque route.
- **Vérification bande casier** (onglet Suivi par route) : pour chaque route, bande à refaire, brouillons et
  validation (régulière / route 1000), directoire, feuille détail des adresses corrigées, points à vérifier,
  et rapport imprimable des changements apportés à la route.
- Site : https://elcrossato.github.io/suivi-reorganisation-routes/

## Où sont les données ?

- Dans **Cloud Firestore**, projet Firebase `cpc-compte-depenses`, collection `nro_reorganisations`
  (un document par réorganisation : détails, avancement, notes, horaires, routes et vérifications `verifs`).
- Les données sont **partagées** entre les membres de l’équipe. Un membre est un document de la collection
  `nro_membres` dont l’identifiant est son adresse Gmail (ex. `karl.exemple@gmail.com`).
- Les règles d’accès sont dans `firestore.rules` (à copier dans Firebase → Firestore Database → Règles).

## Ajouter un membre de l’équipe

Firebase → Firestore Database → Données → collection `nro_membres` → **Ajouter un document** :
- ID du document : l’adresse Gmail exacte de la personne (en minuscules)
- un champ quelconque, par exemple `nom` (chaîne) = son nom

## Mise en ligne

Chaque modification poussée sur la branche `main` est publiée automatiquement par GitHub Actions
(`.github/workflows/deploy.yml`) sur GitHub Pages (Settings → Pages → Source : GitHub Actions).

## Travailler sur le code (facultatif)

```bash
npm install
npm run dev      # aperçu local
npm run build    # vérifie les types et génère dist/
```
