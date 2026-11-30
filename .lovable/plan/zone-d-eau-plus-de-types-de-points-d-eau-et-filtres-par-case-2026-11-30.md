# Zone d'Eau : plus de types de points d'eau et filtres par cases à cocher

## Constats vérifiés
- Import actuel : seuls les nœuds `amenity=drinking_water`, tous typés `fontaine_publique`, `source_ref` = `osm:<id>` (sans préfixe node/way/relation), grille 8×8 (64 tuiles), 1 tuile par appel, timeout Overpass 8 s.
- Page : chargement de tous les points validés par pages de 1000, triés par id.
- Route déclarée en FR et EN (`/zone-eau` et `/en/zone-eau`) ; présence dans le prérendu à confirmer en début de lot 1.
- Tests existants : osm_test.ts et overpass_test.ts (dont « pas de water_tap seul », qui sera inversé).

## Nouveaux types (enum `water_point_type`)
Conservés : `fontaine_publique` (fontaine potable), `source`, `point_recharge`, `autre`.
Ajoutés :

| Type | Tags OSM | Potabilité par défaut | Groupe |
|---|---|---|---|
| robinet | man_made=water_tap | selon drinking_water, sinon non vérifié | Potables / à vérifier |
| point_eau_campingcar | amenity=water_point | selon drinking_water, sinon non vérifié | Potables / à vérifier |
| puits | man_made=water_well | non vérifié (potable seulement si drinking_water=yes) | Non vérifiés |
| fontaine_decorative | amenity=fountain sans drinking_water=yes | non potable | Non potables |
| lac | natural=water + water=lake | toujours non potable | Plans d'eau |
| etang | natural=water + water=pond | toujours non potable | Plans d'eau |
| reservoir | natural=water + water=reservoir/basin, landuse=reservoir | toujours non potable | Plans d'eau |
| autre_plan_eau | natural=water + autre/absent (oxbow, lagoon, canal…) | toujours non potable | Plans d'eau |

Autres tags proposés (optionnels) : `amenity=watering_place` (abreuvoir, non potable), `man_made=water_well` + `pump=*` (pompe), `natural=spring` + `drinking_water=*`, `amenity=drinking_water` sur ways (rare), `leisure=bathing_place` (baignade, non potable).
Mapping `source` : natural=spring. `point_recharge` : refill=yes / `amenity=drinking_water` + `bottle=yes` (ou laissé pour contributions citoyennes).

Règle sanitaire : un plan d'eau est forcé à `declare_non_potable` quels que soient les tags. Un point n'est `declare_potable` que si `drinking_water=yes` (ou amenity=drinking_water sans `drinking_water=no`, comme aujourd'hui).

## Import OSM
- Fonction pure de classement (osm.ts) : tags → type + statut_potabilite, testée cas par cas.
- Une requête Overpass par catégorie (`potables`, `robinets_campingcar`, `sources_puits`, `fontaines`, `plans_eau`) au lieu d'une requête unique ; `out center tags;` pour ways/relations, coordonnées = centre.
- Tuiles : grille 8×8 pour les catégories ponctuelles, 16×16 (256 tuiles) pour les plans d'eau, très denses.
- `source_ref` = `osm:node/123`, `osm:way/456`, `osm:relation/789`. Migration de données : réécrire les `osm:<id>` existants en `osm:node/<id>` pour garder l'idempotence (upsert sur source_ref).
- Ordre : potables d'abord, plans d'eau en dernier.
- Progression locale par catégorie et par tuile (localStorage, comme aujourd'hui) ; reprise des tuiles échouées avec backoff ; arrêt sur erreur d'authentification ou de base ; passes de reprise bornées.
- Admin /admin/zone-eau : liste des catégories avec cases, bouton « Importer » par catégorie et « Tout importer (potables d'abord) », barre de progression tuiles faites / échouées / restantes, bouton « Reprendre » et « Réessayer les tuiles échouées ». Le propriétaire lance lui-même.
- Champ `description` : nom OSM si présent ; mention ODbL conservée.

## Chargement côté page
- Nouvelle RPC `water_points_in_bbox(min_lat, min_lon, max_lat, max_lon, types[], limit)` (security invoker, filtre valide) + RPC `water_points_type_counts(bbox)` pour les compteurs.
- Au zoom faible (France entière) : compteurs agrégés par grille (RPC renvoyant des cellules arrondies lat/lon + total par type) affichés en clusters ; au zoom ≥ 9 : points réels de la vue.
- Requêtes déclenchées au `moveend` avec anti-rebond 300 ms, annulation des requêtes obsolètes, cache par cellule (React Query, staleTime 2 min).
- Ordre : types potables requêtés d'abord, puis non potables, puis plans d'eau.
- Seuls les types cochés sont demandés ; décocher masque immédiatement sans réseau.
- Les données lues par les callbacks Mapbox passent par des refs (règle existante).

## Interface
- Panneau de filtres en deux groupes : « Potables (déclarés) » et « Non potables ou non vérifiés » (avec sous-groupe « Plans d'eau »). Cases à cocher natives (Shadcn Checkbox) avec libellé cliquable, cibles ≥ 44 px, compteur par type dans la vue.
- Boutons « Tout cocher » / « Tout décocher » globaux et par groupe. Tout coché par défaut.
- Mobile : panneau repliable en tiroir sous la carte avec bouton « Filtres (n) ».
- Légende de la carte générée depuis la même liste que les filtres : seuls les types cochés y figurent, couleurs identiques.
- Accessibilité : `fieldset`/`legend` par groupe, navigation Tab/Espace, `aria-live` pour le nombre de points affichés.
- Couleurs : bleus/verts pour potables, oranges/gris pour non vérifiés, teintes violettes/ardoise pour plans d'eau ; icône distincte en plus de la couleur.

## Sécurité sanitaire
- Avertissement « Informations non vérifiées officiellement » conservé en tête et dans chaque popup.
- Plans d'eau : badge « Non potable — ne pas boire » dans la popup et libellé de légende « Plan d'eau (non potable) ».
- Fontaines décoratives et puits : « Non potable » ou « Potabilité inconnue ».
- Aucune formulation promettant la potabilité ; « déclaré potable (OSM) ».

## Base de données
- Migration : `ALTER TYPE water_point_type ADD VALUE` pour chaque nouveau type ; réécriture des source_ref existants.
- Index : `(statut_moderation, type)`, `(latitude, longitude)` btree partiel sur valide ; contrainte unique sur source_ref déjà utilisée par l'upsert (à vérifier).
- RLS inchangée (lecture publique des validés) ; RPC en security invoker pour la respecter ; grants à vérifier sur les nouvelles fonctions.
- Formulaire citoyen : mêmes nouveaux types proposés (plans d'eau forcés non potables).

## i18n, SEO, prérendu, tests
- Libellés FR/EN pour tous les types et groupes ; `/en/zone-eau` mis à jour symétriquement.
- noindex conservé, hors sitemap ; si la page est prérendue, le shell reste sans données.
- Tests : classement des tags (un test par règle, dont « plan d'eau jamais potable », « fountain sans drinking_water=yes non potable », préfixe source_ref), parseur Overpass (ways avec center), test de filtres/légende synchronisés.

## Volume estimé (France, ordres de grandeur OSM à confirmer au premier import)
- drinking_water : 30 000 à 40 000 ; water_tap : 5 000 à 10 000 ; water_point : 2 000 à 4 000
- springs : 40 000 à 60 000 ; water_well : 15 000 à 30 000 ; fountain : 15 000 à 25 000
- plans d'eau (natural=water) : 300 000 à 600 000, dont une grande majorité de petits étangs sans nom
Total possible : 400 000 à 750 000 lignes.

## Risques
- Plans d'eau : volume élevé (stockage, durée d'import de plusieurs heures, saturation Overpass) → tuiles plus fines, catégorie importée en dernier, reprise.
- Ajout de valeurs d'enum irréversible.
- Réécriture des source_ref : à faire en une transaction avant tout nouvel import pour éviter des doublons.
- Requêtes par vue : dépendent des index ; à mesurer.

## Découpage
Lot 1 : enum + migration source_ref + index ; types TS, libellés, couleurs ; classement des tags et import par catégories ponctuelles (potables d'abord) ; admin par catégorie ; cases à cocher groupées, compteurs, légende synchronisée ; popups et avertissements ; tests.
Lot 2 : catégorie plans d'eau (ways/relations, `out center`, tuiles fines) ; RPC par vue + agrégats au zoom faible ; chargement par zone avec priorité aux potables ; mesure des performances.

## Optional ideas
- Stocker le contour des grands lacs pour l'afficher en surface.
- Filtre « nommés seulement » pour les plans d'eau.
