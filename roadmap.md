# Roadmap SEO (plan validé 15/09)

## Crise de l’eau — Finistère
- [x] Ajouter l’article FR sourcé, sa route et son entrée partagée sitemap/prérendu ; inclusion FR uniquement vérifiée.
- [x] Ajouter le calculateur indicatif et tester les formules, bornes et gains : 23 tests réussis avec les règles d’alerte.
- [x] Ajouter l’alerte FR et l’encadré d’accueil ; parcours mobile et bureau vérifié, sans erreur JavaScript ni débordement à 320px ; compilation automatique réussie.

- [x] P1 — Liens de langue crawlables (Header + Footer)
- [x] P2 — Version anglaise de /classement (routes, seoData, traductions)
- [x] Régénérer le sitemap après P1/P2 (147 URLs, /en/classement inclus)
- [x] P3 — Refonte /prix-eaux vers les requêtes larges (encadré moins cher, tableau prix/type, coût annuel, FAQ, title/desc)
- [x] P4 — Titres/meta des pages Europe (carte-europe, classement-europe)

## Suites possibles
- Traduire le détail des recommandations par profil santé (seuils, contre-indications) pour /en/classement
- Inspection GSC de /en/classement et /en/traiter-eau-robinet dans 2-3 semaines

## Zone d’Eau
- [x] Ajouter les états des 256 secteurs, l’affichage progressif, la reprise automatique bornée et la reprise après rechargement dans le même navigateur ; 3 tests réussis.
- [x] Relancer Bordeaux et Lyon : premier lot de 24 points traité, 12 nouveaux points après dédoublonnage ; 1 775 points publics vérifiés en SQL et sur la carte.
- [x] Importer une première série de 100 points OpenStreetMap réels et enrichir les informations disponibles.
- [x] Corriger le chargement exhaustif et la synchronisation de la carte.
- [x] Vérifier le nombre en base et l’affichage public (100 points).
- [x] Ajouter suivi des succès, classification des erreurs, pause et reprise persistée des zones échouées (256 zones).
- [x] Reprendre l’import réel : Paris, 1 668 points traités ; 1 763 points publics vérifiés après dédoublonnage.
- [ ] Achever le périmètre national : lancement depuis le compte administrateur requis (appel protégé refusé en 401 ici) ; Lille échoue en HTTP 504. Bordeaux et Lyon disposent encore de points à importer. Vérification du suivi connecté indisponible (Supabase externe).
- [x] CLS /prix-eaux < 0,1
- [x] Page /calculateur-consommation-eau FR/EN (mode generic, 145 L SISPEA, liens)

## Accélération /prix-eaux — étapes 0 à 3 uniquement
- [x] Mesurer la référence Lighthouse mobile locale sur /prix-eaux, /classement et / avant modification.
- [x] Charger les prix par lots de 50 (pageSize explicite respecté), avec une seule présentation selon l’écran.
- [x] Paralléliser les références et le dernier relevé, avec cache court et mutualisation.
- [x] Différer Ondine, les actualités et la surveillance sécurité, en réservant la hauteur du bandeau.
- [x] Vérifier 3 tests, compilation automatique OK, parcours mobile/bureau et Lighthouse après modification (CLS 0, TBT réduit, LCP non amélioré).
- [ ] Contrôler l’artefact HTML prérendu de production et le résultat de typage distinct : artefact dist et rapport de typage non exposés dans cet environnement ; H1, FAQ, 21 liens marques et 5 liens régions vérifiés dans le HTML rendu local.

## Prix de l'eau du robinet (/prix-eau-robinet)
- [x] Lot 1 — tables, script d'import SISPEA, premier import 2024 (20 705 services, 70 445 liens, 34 891 communes, 101 moyennes départementales).
- [x] Lot 2 — page, recherche et fiche commune, comparaison, estimation, communes proches, route, menu, SEO, sitemap, llms.txt ; 11 tests des règles ; vérifié en aperçu, non publié.
- [ ] Lot 3 — bloc Régions avec les chiffres officiels France / régions de l'observatoire : en attente du feu vert.
- [ ] Lot 4 — lancement annuel de l'import : en attente du feu vert (communes proches déjà à l'écran).
