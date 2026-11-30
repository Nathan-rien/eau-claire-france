# Zone d'Eau — extension européenne pays par pays

Le cadrage France de la carte est terminé (ajustement de zoom livré). Ce plan ne modifie ni la base ni l'import tant qu'il n'est pas validé.

## 1. Périmètre par pays
- Filtre par frontière, pas par bbox seule : requête Overpass `area["ISO3166-1"="BE"][admin_level=2]->.c;` puis `node[...](area.c)(s,w,n,e)`. La bbox du pays sert seulement à générer la grille de tuiles ; l'area garantit qu'aucun point suisse n'est importé lors de l'import Allemagne, etc.
- Bbox de grille (sud, ouest, nord, est) : BE 49.5/2.5/51.5/6.4 · LU 49.4/5.7/50.2/6.6 · CH 45.8/5.9/47.9/10.5 · DE 47.2/5.8/55.1/15.1 · IT 36.6/6.6/47.1/18.6 · ES 36.0/-9.4/43.8/3.4 (hors Canaries) · puis GB 49.9/-8.2/58.7/1.8 · NL 50.7/3.3/53.6/7.3 · PT 36.9/-9.6/42.2/-6.1 · AT 46.3/9.5/49.1/17.2. Pour la France, conserver l'import actuel inchangé.
- Doublons : `source_ref = osm:<type>/<id>` reste la clé d'upsert ; un point situé à une frontière ne peut exister qu'une fois, le premier import l'attribue.
- Attribution pays : nouvelle colonne `country_code text` (ISO alpha-2, nullable), remplie par l'import du pays ; rétro-remplissage `'FR'` pour les points actuels importés d'OSM et les points citoyens en France métropolitaine. **Migration à valider par le propriétaire.**

## 2. Catégories Europe
- Importées : potables, robinets_campingcar, sources_puits, fontaines.
- Exclues : plans_eau (verrouillé côté fonction pour tout pays ≠ FR via une liste d'autorisation par pays, réactivable plus tard).
- Même classification pure qu'aujourd'hui (seul `drinking_water=yes` → potable).

## 3. Admin
- Sélecteur de pays (FR + liste ci-dessus) dans WaterPointsAdmin ; la fonction accepte `country` et en déduit bbox + area + catégories autorisées (le client n'envoie plus de bbox libre pour ces pays).
- Progression et reprise par clé `(pays × catégorie)` dans le stockage local existant, mêmes règles : tuiles terminées sautées, échecs transitoires réessayés avec backoff, arrêt sur erreur d'authentification ou de base.
- Ordre recommandé : LU → BE → CH → NL → AT → PT → ES → IT → GB → DE (petits pays d'abord pour valider, Allemagne en dernier, la plus dense).
- Grille par densité : LU 2×2, BE/CH/NL 4×4, AT/PT 6×6, ES/IT/GB 8×8, DE 10×10 pour potables/fontaines. Une tuile en timeout est redécoupée en 4 (une seule fois) avant d'être marquée échouée.
- Estimation : appels = tuiles × 4 catégories, ≥1,1 s entre requêtes + 2–15 s de réponse. DE ≈ 400 appels ≈ 30–60 min ; IT/ES/GB ≈ 256 appels ≈ 20–40 min ; BE/CH ≈ 64 appels ≈ 5–10 min ; LU ≈ 16 appels ≈ 1–2 min. Affichage de l'estimation avant lancement.

## 4. Volumétrie
Ordres de grandeur OSM (potables + robinets + sources/puits + fontaines, à confirmer par un comptage Overpass `out count` avant import) : DE 60–90 k, IT 40–60 k, ES 30–50 k, GB 15–25 k, CH 20–30 k (fontaines très denses), AT 10–15 k, NL 5–10 k, BE 3–6 k, PT 5–10 k, LU < 1 k. Total ≈ 200–300 k lignes.
- Stockage : ~1 ko/ligne avec index → 200–300 Mo, compatible avec l'offre gratuite (500 Mo) mais proche de la limite ; à surveiller.
- Index existants lat/lon et type sur points validés : suffisants pour `water_points_in_bbox` à zoom élevé.
- `water_points_grid` à zoom faible (vue Europe) balaie toutes les lignes : acceptable jusqu'à ~100 k (< 300 ms estimés), au-delà prévoir une table pré-agrégée `water_points_grid_cache (zoom_level, cell_lat, cell_lon, type, n)` rafraîchie après chaque import (fonction admin). Seuil proposé : 150 k lignes validées ou une requête grille > 500 ms mesurée.

## 5. Carte et langue
- Vue initiale : France (inchangé) ; bouton « Voir l'Europe » / « View Europe » qui cadre l'Europe ; l'URL garde la priorité.
- Filtre pays optionnel (lot 3) : liste déroulante qui recadre sur le pays, sans filtrer les données (le chargement reste par zone affichée).
- Langue : libellés de types, groupes, compteurs, popups et avertissements via les clés de traduction FR/EN sur /zone-eau et /en/zone-eau ; noms/descriptions OSM non traduits. Les deux routes restent noindex et hors sitemap.

## 6. Sanitaire
- Avertissement mis à jour : « Potabilité déclarée par les contributeurs OpenStreetMap ; les normes varient selon les pays ; non vérifiée officiellement. Vérifiez la signalisation sur place. » (+ EN).
- Popup : pays affiché ; « non potable » explicite conservé ; aucune promesse de potabilité.

## 7. Licence et usage Overpass
- Attribution ODbL « © contributeurs OpenStreetMap » conservée sur la carte et les popups.
- ≥ 1,1 s entre requêtes, une seule requête à la fois, User-Agent identifié avec contact (`infoeau.fr water-points import/1.1 (nth.orso@gmail.com)`), respect des 429 avec attente.

## 8. Lots
- Lot 1 — Fondations (validation requise : migration) : colonne country_code + rétro-remplissage, fonction d'import par pays (area ISO, catégories autorisées, redécoupage en timeout), sélecteur de pays et progression par pays × catégorie dans l'admin, tests de la table des pays et de l'exclusion des plans d'eau.
- Lot 2 — Carte multilingue : bouton « Voir l'Europe », i18n FR/EN complète de /zone-eau, avertissement sanitaire révisé, pays dans la popup.
- Lot 3 — Import piloté par le propriétaire (LU, BE, CH puis les autres), mesure des temps des RPC après chaque pays ; filtre pays.
- Lot 4 (si seuil atteint) — table grille pré-agrégée et son rafraîchissement.

## Risques
- Timeouts Overpass sur DE/IT/CH denses → grille fine + redécoupage.
- Quota de stockage Supabase → comptage avant import, possibilité de s'arrêter après les voisins proches.
- Performance de la vue Europe → seuil et table pré-agrégée.
- Bannissement temporaire Overpass si plusieurs onglets lancent un import → verrou « un import à la fois » côté admin.

## Coûts
- Crédits Lovable : lots 1 et 2 sont des changements moyens ; lot 4 modéré. Overpass gratuit ; exécution des fonctions comprise dans l'offre Supabase, sauf dépassement du stockage.

## À valider par le propriétaire
- Migration country_code et son rétro-remplissage.
- Liste des pays et ordre ; inclusion de GB/NL/PT/AT.
- Volume total accepté (stockage) et seuil de pré-agrégation.
- Texte de l'avertissement sanitaire FR/EN.

## Détails techniques
- `supabase/functions/admin-import-osm-water-points/countries.ts` : table pure `{code, bbox, grid, allowedCategories}` ; `overpass.ts` : construction de requête avec `area` ISO.
- Upsert inchangé sur `source_ref`, ajout de `country_code`.
- RPC inchangées en lot 1 ; option `p_country` uniquement si le filtre pays doit filtrer les données.
