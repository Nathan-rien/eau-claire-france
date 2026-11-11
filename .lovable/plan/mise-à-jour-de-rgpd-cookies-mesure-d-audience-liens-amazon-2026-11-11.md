# Mise à jour de /rgpd : cookies, mesure d'audience, liens Amazon

## 1. Inventaire factuel (lu dans le code)

### Avant tout consentement
| Élément | Où | Détail |
|---|---|---|
| Consent Mode Google (en ligne dans la page, sans script Google) | index.html | `ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage` = denied par défaut. Le script gtag.js **n'est pas téléchargé** tant que le choix n'est pas « granted ». `anonymize_ip: true` est configuré (sans effet réel en GA4, qui ne stocke pas l'IP complète — ne pas en faire un argument). |
| Préconnexion | index.html | `preconnect` vers googletagmanager.com et `dns-prefetch` google-analytics.com : connexion réseau ouverte **sans** envoi de données de mesure, mais l'adresse IP atteint Google. |
| Cookie `visitor_id` (365 j) | utils/cookieUtils.ts, appelé par analyticsService.trackPageView() dans App.tsx au démarrage | Déposé **sans consentement**. Statistiques internes stockées uniquement dans le navigateur (`site_analytics` en localStorage), aucune requête réseau vue. |
| sessionStorage `session_id` | idem | Même compteur interne. |
| localStorage technique | divers | `cookie_consent` (granted/denied), langue (LanguageContext), favoris du classement, alertes masquées du bandeau (préfixe dismiss), `last_activity` et `rate_limit_*` (securityService), stockage intégrité/audit, session Supabase (`sb-…-auth-token`, admin uniquement), progression import OSM (admin). |
| Supabase (xblogttmomuogdhmaztf.supabase.co) | partout | Requêtes de données (prix, qualité, articles, formulaires, Zone d'Eau). L'IP et le navigateur atteignent ce prestataire. |
| Mapbox (api.mapbox.com) | pages cartes | Tuiles et styles chargés dès l'ouverture d'une carte, sans consentement. |
| Chatbot Ondine | OndineChat → fonction `ondine-chat` → passerelle IA Lovable → modèle `google/gemini-3-flash-preview` | Envoie les 20 derniers messages + la commune saisie. Pas d'enregistrement en base vu dans la fonction ; les erreurs sont journalisées. Seulement si l'utilisateur écrit. |
| Polices externes | — | Aucune police Google chargée (seule la règle de sécurité les autorise). |

### Après « Accepter »
- `cookie_consent = granted`, consentement mis à jour à granted **pour l'analyse et aussi pour les signaux publicitaires** (`ad_storage`, `ad_user_data`, `ad_personalization`).
- Chargement de gtag.js (G-2DE2LT87EY) → cookies Google Analytics (`_ga`, `_ga_*`, noms standard de Google, non écrits par le code du site).
- Événements : page_view sur chaque changement de page, `ranking_cta_click`, `affiliate_click` (page, emplacement, produit, position, langue), `official_source_click`, événements calculateurs.

### « Refuser » ou croix
- `cookie_consent = denied`, GA jamais chargé.

### Revenir sur son choix
- `openCookieConsent()` existe mais **n'est appelé nulle part** : aucun bouton ou lien ne permet de modifier ou retirer son consentement. **Défaut à corriger dans un lot séparé** (ex. lien « Gérer les cookies » en pied de page). Seul contournement : vider les données du site dans le navigateur.

## 2. Section « Cookies et mesure d'audience » (nouvelle carte)

FR :
- « Lors de votre première visite, un bandeau vous demande votre accord. Tant que vous n'avez pas accepté, l'outil Google Analytics n'est pas chargé et ne dépose aucun cookie. »
- « Si vous acceptez, Google Analytics mesure la fréquentation (pages vues, type d'appareil, pays approximatif) et les clics sur certains liens, y compris les liens affiliés. Les données sont pseudonymisées : elles ne contiennent ni votre nom ni votre e-mail, mais reposent sur un identifiant attribué à votre navigateur. »
- « Votre choix est enregistré dans votre navigateur (clé cookie_consent). »
- Éléments nécessaires sans consentement : langue, favoris, alertes masquées, choix de consentement, compteur de visites interne conservé dans votre navigateur.
- Retrait : « Pour modifier votre choix, effacez les données de ce site dans les réglages de votre navigateur ; le bandeau réapparaîtra. » (texte provisoire tant que le lien dédié n'existe pas).

EN : traduction symétrique.

## 3. Section « Liens affiliés Amazon » (nouvelle carte)

FR :
- « Certaines pages contiennent des liens affiliés vers Amazon.fr (programme Partenaires d'Amazon). En tant que Partenaire Amazon, InfoEau réalise un bénéfice sur les achats remplissant les conditions requises. »
- « En cliquant, vous quittez InfoEau.fr. Amazon peut alors déposer ou lire des cookies pour attribuer l'achat, selon sa propre politique de confidentialité et sa politique cookies. »
- « Si vous avez accepté la mesure d'audience, ces clics sont comptés dans Google Analytics à des fins statistiques. »
- Aucune phrase sur l'absence de données reçues d'Amazon.
- Liens vers les politiques Amazon : **sans lien** par défaut (URLs non vérifiables depuis le code) ; ajout si le propriétaire fournit les adresses.

EN : symétrique (« Amazon Associates programme », « qualifying purchases »).

## 4. Corrections de textes existants sur /rgpd (même lot, proposées)
- « Données de navigation » : ajouter que la collecte Google n'a lieu qu'après accord.
- **Inexacts ou non vérifiables, à retirer ou reformuler** : « Géolocalisation approximative (ville) » (aucun code ne la collecte ; GA déduit ville/pays) ; « Conservées 25 mois maximum » et « Anonymisées après 12 mois » (non établis par le code) → remplacés par « à confirmer » uniquement si le propriétaire donne les valeurs, sinon retirés ; « Sauvegardes régulières » (non vérifiable).
- Ajouter une ligne « Prestataires » : Supabase (données du site), Mapbox (cartes), Google (mesure d'audience, et modèle IA d'Ondine via la passerelle Lovable), Amazon (liens affiliés).
- Ajouter une phrase Ondine : messages et commune envoyés pour générer la réponse ; ne pas y saisir d'informations personnelles.

## 5. Mentions légales (signalé, non modifié)
- Contact `contact@infoeau.fr` vs adresse de contact enregistrée `nth.orso@gmail.com` : à confirmer.
- Hébergeur « Lovable.dev » sans raison sociale, adresse ni téléphone (exigés par la LCEN).
- « Services cloud conformes aux standards européens » : non vérifié (Supabase, Google, Mapbox peuvent traiter hors UE).
- Aucune mention de l'affiliation Amazon ni de Google Analytics.
- Adresse « Bordeaux, France » sur /rgpd : à confirmer.

## Fichiers touchés
- `src/pages/RGPD.tsx` : deux cartes ajoutées avant « Exercer vos droits », même structure Card/CardHeader/CardContent et icônes Lucide (Cookie, ShoppingCart), contenu statique.
- `src/i18n/translations.ts` : nouvelles clés `rgpd.cookies.*`, `rgpd.affiliate.*`, `rgpd.providers.*`, `rgpd.ondine.*` en FR et EN ; mise à jour des clés `rgpd.navItems`, `rgpd.ret.*`, `rgpd.sec.t4`.
- Aucun changement de CookieConsent, ga.ts, index.html, title/meta/H1.

## Risques
- SEO : aucun (page légale, title/meta/H1 inchangés, contenu ajouté).
- CLS : nul, texte statique rendu avec la page.
- Juridique : texte limité aux faits du code ; les points marqués « à confirmer » ne figurent pas dans la page.
- Rollback : retirer les deux cartes et les nouvelles clés ; restaurer les anciennes valeurs des clés modifiées.

## À confirmer par le propriétaire
1. Durée de conservation GA4 réglée dans la propriété (2, 14 mois…).
2. Localisation des données Supabase, Mapbox, passerelle IA.
3. Raison sociale et adresse exactes de l'hébergeur.
4. E-mail de contact officiel (contact@infoeau.fr ou nth.orso@gmail.com) et adresse postale.
5. URLs des politiques confidentialité/cookies d'Amazon.fr à lier.
6. Si les signaux publicitaires Google doivent rester accordés lors de l'acceptation (le site n'affiche pas de publicité Google) — à traiter dans le lot consentement.

## Défauts à corriger séparément (hors lot)
- Aucun moyen dans l'interface de retirer son consentement.
- Cookie `visitor_id` (365 j) et compteur interne déposés sans consentement.
- Consentement publicitaire accordé en même temps que l'analyse.
