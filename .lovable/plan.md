# Import OSM Zone d'Eau : correctif après diagnostic

## Faits constatés (lecture seule)
- Aucun log ni aucun appel HTTP enregistré pour admin-import-osm-water-points sur les 2 dernières heures.
- Overpass, testé depuis le serveur de travail (petit rectangle autour de Brest) : aucune réponse en 30 s sur overpass-api.de et overpass.kumi.systems ; /api/status répond 406 sans User-Agent et 502 avec.
- La fonction coupe chaque appel Overpass au bout de 10 s : chaque zone finit donc en erreur `timeout`, quelle que soit sa densité.
- Le corps envoyé par l'admin (category, grid, tile_start, attempt) correspond à ce que lit index.ts ; bbox n'est pas envoyé (France par défaut).

## Étapes
1. Vérifier d'abord la version déployée : appeler la fonction une fois comme admin et lire ses logs. Si rien n'arrive, la redéployer.
2. Lancer les appels Overpass en POST (`data=` dans le corps) plutôt qu'en GET avec un Content-Type erroné, et utiliser le User-Agent `infoeau.fr water-points import/1.1 (+https://infoeau.fr)`.
3. Ajouter un troisième serveur de secours (overpass.private.coffee) et changer de serveur à chaque nouvelle tentative.
4. Faire passer le délai à 20 s côté Overpass (`[timeout:20]`) et à 25 s côté fonction.
5. Dans l'admin, si 5 zones de suite échouent en `timeout` ou `network`, mettre l'import en pause avec le message « OpenStreetMap ne répond pas, réessayez plus tard » au lieu d'enchaîner les 256 zones.
6. Ajouter des tests sur l'alternance des serveurs et sur la mise en pause.

## Détails techniques
- Fichiers : supabase/functions/admin-import-osm-water-points/index.ts et categories.ts, src/components/waterPoints/WaterPointsAdmin.tsx et osmImportProgress.ts.
- Aucune modification de la base ni de la grille.
