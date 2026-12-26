# Page « Prix de l'eau du robinet » (/prix-eau-robinet)

## Objectif
Nouvelle page FR, entrée « Prix de l'eau du robinet » dans le menu Prix, distincte de /prix-eaux (bouteilles), qui ne change pas. Données : open data SISPEA (OFB), Licence Ouverte, millésime 2024.

## Faits vérifiés sur les fichiers 2024 (téléchargés et lus)
Les 7 fichiers ont été récupérés (HTTP 200) depuis `https://www.services.eaufrance.fr/documents/<dossier>/<fichier>` :

| Fichier | Dossier | Contenu utile |
|---|---|---|
| tarifs_AEP_2024.xls, tarifs_AC_2024.xls | tarifsDescriptions | feuilles « Détail tarifaire » (1 ligne par service) et « Zones tarifaires » (1 ligne par commune × service) |
| CompositionCommunaleServices_AEP/AC_2024.zip (xlsx) | serviceMembers | commune × service, avec opérateur |
| SISPEA_FR_2024_AEP/AC.zip (xls 41-48 Mo) | openData | tous les indicateurs + dictionnaire ; non nécessaire à la page |
| Collectivité_Compétences_2024.zip | collectivityDescriptions | liste des collectivités ; non nécessaire à la page |

Colonnes réelles retenues :
- Détail tarifaire : `DPT du siège de la coll.`, `Id SISPEA de la collectivité`, `Nom collectivité`, `Type collectivité`, `Id SISPEA de l'entité de gestion`, `Nom de l'entité de gestion`, `Mode de gestion`, `Pop de l'entité de gestion sans double compte`, `Statut`, `D102.0` (eau potable) / `D204.0` (assainissement) = prix TTC au m³ pour 120 m³, `VP.177` / `VP.178` / `VP.179` (facture 120 m³ : part délégataire HT, part collectivité HT, taxes et redevances), `VP.190` / `VP.191` (parts fixes annuelles), `VP.213` (TVA), tranches 1 à 10.
- Zones tarifaires : `DPT de la commune`, `Nom de la commune adhérente`, `Code INSEE de la commune adhérente`, `Population de la commune`, `Type d'adhésion`, identifiant et nom du service, `Zone tarifaire 1..5` + `Tarif zone tarifaire 1..5`.
- Composition communale : mêmes clés + `Secteur desservi`, `Type du mode de gestion`, `Statut de l'opérateur`, `Nom de l'opérateur`, dates de début et de fin du mode de gestion.

Réponses aux trois questions :
- Nom de l'opérateur : oui, par service (composition communale et feuille « Entités de gestion »). Absent des fichiers tarifs. En eau potable, 16 672 lignes en délégation sur 19 339 ont un nom (SAUR, VEOLIA, SUEZ en tête) ; le reste est vide.
- Code INSEE : oui. Texte à 5 caractères dans les fichiers tarifs (`01233`, `2A279`, `97133`). Nombre sans zéro initial dans la composition (`1001`), à recompléter à l'import.
- Communes à plusieurs services : une ligne par couple commune × service, sans arbitrage. Eau potable : 33 855 communes avec tarif, 1 680 ont plusieurs lignes, dont 1 588 avec des tarifs différents. Assainissement : 23 049 communes, 755 à plusieurs lignes, 672 avec tarifs différents. `Secteur desservi` n'est renseigné que sur 1 750 lignes (eau potable).

Autres constats :
- 22 677 communes ont un tarif eau potable et un tarif assainissement ; 21 036 ont un tarif unique de chaque côté. 11 178 communes n'ont qu'un tarif eau potable.
- Prix renseigné pour 8 349 services d'eau potable sur 9 605 et 8 343 services d'assainissement sur 11 100.
- Statut majoritaire : « Publié non vérifié » ; 13 services seulement sont « Confirmé / publié ».
- Valeurs suspectes présentes dans la source : 18 prix à 0 et 9 supérieurs à 10 €/m³ en eau potable (28 et 13 en assainissement).
- Le prix de l'exercice 2024 est celui de la facture au 1er janvier 2025 (définition SISPEA).
- Les fichiers sont régénérés chaque week-end ; chaque fichier porte sa date de jeu de données.
- Aucun code postal, aucune coordonnée et aucun code région dans SISPEA.

Non vérifié : accès à geo.api.gouv.fr pour les codes postaux, coordonnées et régions ; fond de carte départemental déjà présent dans le projet ; hypothèse de consommation par personne du calculateur existant.

## Règles d'affichage
- Prix total = eau potable + assainissement collectif, uniquement si la commune a un tarif unique de chaque côté.
- Plusieurs services ou tarifs différents : aucune moyenne. Liste des services (nom, secteur si renseigné, prix) et fourchette « de X à Y selon le secteur ».
- Assainissement absent : prix eau potable seul, « Assainissement collectif : non renseigné », pas de total.
- Mode de gestion et opérateur affichés par service ; « non renseigné » si vide.
- Facture annuelle = prix total × 120 m³, présentée comme facture de référence 120 m³.
- Estimation par nombre de personnes = prix au m³ × volume estimé, encadrée « Estimation », avec l'hypothèse de volume affichée et la limite (la part fixe fait varier le prix réel au m³).
- Mentions fixes : millésime 2024, « tarifs au 1er janvier 2025 », statut de la donnée, date du jeu de données, source SISPEA – OFB, Licence Ouverte.
- France et régions : chiffres officiels publiés par l'observatoire SISPEA, avec leur source ; aucun recalcul. Seules les moyennes départementales sont calculées par InfoEau (pondérées par la population, libellées comme telles, avec le nombre de communes couvertes).
- Prix à 0 : traité comme « non renseigné » (valeur brute et indicateur d'anomalie conservés). Prix supérieur à 10 €/m³ : affiché avec alerte, exclu des moyennes.
- Opérateur : affiché avec l'année de la donnée et les dates du mode de gestion si présentes.
- Communes voisines : les communes les plus proches à vol d'oiseau, libellées « communes proches ».

## Schéma Supabase (lecture publique seule)
- `tap_water_services` : année, compétence (eau potable / assainissement), id service, collectivité (id, nom, type), nom du service, département du siège, mode de gestion, statut et nom de l'opérateur, population, prix TTC/m³, composantes de la facture 120 m³, parts fixes, statut de la donnée. Clé : année + compétence + id service.
- `tap_water_commune_services` : année, compétence, code INSEE, id service, type d'adhésion, secteur desservi, libellé et tarif de chaque zone tarifaire. Clé : année + compétence + INSEE + id service.
- `tap_water_communes` : année, code INSEE, nom, département, région, population, codes postaux, latitude, longitude, nombre de services et prix min / max par compétence, prix total si unique. Table de recherche pré-calculée.
- `tap_water_aggregates` : année, niveau (France, région, département, mode de gestion), code, prix moyens pondérés, nombre de communes et de services, population couverte.
- `tap_water_imports` : année, fichier, date du jeu de données, nombre de lignes, statut, horodatage.
- Chaque table : GRANT SELECT à anon et authenticated, GRANT ALL à service_role, RLS activée, une seule policy SELECT publique, aucune policy d'écriture. Index sur code INSEE, nom (trigramme, extension déjà présente), codes postaux, département.
- Deux RPC en lecture : recherche de commune (nom ou code postal) et communes proches (distance sur latitude / longitude).
- Volume : environ 20 000 services, 65 000 liens, 35 000 communes, 150 agrégats.

## Import annuel rejouable
- Script `scripts/import-sispea.ts`, paramètre année, exécuté hors navigateur avec la clé service en variable d'environnement (jamais côté client). Les fichiers de 14 à 18 Mo sont trop lourds pour une Edge Function.
- Étapes : téléchargement des 4 fichiers (tarifs et composition, eau potable et assainissement) → lecture → normalisation INSEE → jointure opérateur par id de service → enrichissement codes postaux, coordonnées, région → upsert par clés → suppression des lignes de l'année absentes du nouveau jeu → recalcul des agrégats → ligne dans `tap_water_imports`.
- Rejouable sans doublon (mise à jour par clés, lignes périmées retirées en fin d'import). Écriture uniquement par la fonction serveur `admin-import-sispea` (clé service ou administrateur connecté).
- Contrôles avant écriture : colonnes attendues présentes, nombre de lignes dans une plage attendue, sinon arrêt.
- Premier import lancé en build après validation de la migration ; ensuite un lancement manuel par an (workflow GitHub Actions à déclenchement manuel, comme le scraping des prix).
- Test du script sur un extrait des vrais fichiers : multi-services, INSEE corses et outre-mer, valeurs vides.

## Page et intégration
- `src/pages/PrixEauRobinet.tsx`, route `/prix-eau-robinet` dans `App.tsx`, FR uniquement (pas d'entrée dans `i18nRoutes.ts`, pas de hreflang).
- Menu Prix : entrée dans `Header.tsx` et `Navigation.tsx`.
- `SEOHead` + entrée `seoData.ts`, canonical `/prix-eau-robinet`. Commune choisie portée par un paramètre d'URL avec canonical inchangé : aucune page indexable par commune.
- `scripts/routes.ts` : une entrée dans `staticEntries` (sitemap et prérendu). Ligne dans `public/llms.txt`.
- Bloc 1 : recherche, fiche commune, comparaison, communes proches, estimation.
- Bloc 2 « Régions » : chiffres nationaux, carte par département, classement, régie contre délégation (nombre de services, population, prix moyen pondéré).
- Mobile : cibles de 44 px, tableaux en défilement horizontal, hauteurs réservées pour éviter tout décalage.
- Aucun changement sur /prix-eaux.

## Lots
1. Migration (5 tables, RLS, index, RPC) + script d'import + premier import 2024 + contrôle des volumes contre les chiffres ci-dessus.
2. Page : recherche et fiche commune, états « non renseigné », multi-services, estimation ; route, menu, SEO, sitemap, prérendu ; tests des règles de calcul.
3. Bloc Régions : agrégats, classement, régie contre délégation, carte.
4. Communes proches et workflow d'import annuel.

## Arbitrages validés
- France et régions : chiffres officiels SISPEA ; moyennes départementales seules calculées par InfoEau.
- Prix à 0 : non renseigné ; prix supérieur à 10 €/m³ : alerte, hors moyennes.
- Opérateur stocké et affiché avec l'année et les dates du mode de gestion.
- Communes proches par distance.

## État
- Lot 1 fait : 5 tables, 2 fonctions de lecture, script `scripts/import-sispea.ts`, import 2024 chargé (20 705 services, 70 445 liens, 34 891 communes, 101 moyennes départementales).
- Lot 2 fait (aperçu, non publié) : page `/prix-eau-robinet`, recherche, fiche commune, comparaison département / France, estimation, communes proches, menu Prix (FR), SEO, sitemap, llms.txt, tests des règles. Signature ponctuelle retirée de `admin-import-sispea`.
- Règles ajoutées au lot 2 : prix total unique seulement si tous les services et secteurs ont un prix ; sinon « certains secteurs non renseignés ». Zones tarifaires différentes d'un même service = plusieurs tarifs. France : 2,50 / 2,39 / 4,89 €/m³ (rapport national SISPEA, données 2024).
- Reste : lot 3 (bloc Régions) et lancement annuel de l'import.
