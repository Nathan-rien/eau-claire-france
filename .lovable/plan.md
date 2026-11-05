# Mise en conformité Amazon Partenaires + activation du tag infoeau-21

Un seul lot. Le tag réel n'est activé qu'une fois les points 2 à 5 appliqués dans le même changement.

## Inventaire (vérifié par recherche dans le code)

Liens Amazon : ils sont construits à un seul endroit, `getAmazonUrl` dans `src/config/affiliateProducts.ts` (amazon.fr/s?k=… ou /dp/ASIN, `tag=AMAZON_AFFILIATE_TAG`). Ils ne sont affichés que par deux composants :
- `src/components/affiliate/AffiliateProductPick.tsx` : prix (`priceRange`), « Coût annuel » (`annualCost`), note /5 et nombre d'avis, `rel="nofollow sponsored noopener noreferrer"`.
- `src/components/affiliate/AffiliateComparisonTable.tsx` : colonnes « Prix », « Coût annuel » et « Note » (avec les avis), bouton « Trier par prix » (`parseMinPrice`), même `rel`.

Pages qui utilisent ces composants (8) :
- Tableau : `/classement` (Classement.tsx), `/comparatif-filtres-eau` (traiter/ComparatifFiltresEau.tsx).
- Cartes produits : `/diagnostic`, `/prix-eaux`, et les guides plomb, nitrates, chlore et calcaire (traiter/Guide*.tsx).
- Aucun autre lien amazon.fr ni amzn n'existe dans les pages (le scraper `amazon_fresh_fr` sert au comparateur de prix des bouteilles et n'est pas concerné).

Mention d'affiliation : `AffiliateDisclosure` s'affiche automatiquement en tête de chaque composant (`showDisclosure` vaut true par défaut et aucune page ne le désactive), donc sur les 8 pages. Aujourd'hui elle est en `text-xs` gris (`muted-foreground`) : c'est trop discret pour l'exigence « clair et visible ».

Notes et avis dans la config : 2 produits seulement ont `rating`/`reviewCount`.

Texte écrit en dur près des liens Amazon :
- `ComparatifFiltresEau.tsx` lignes 97 (FR) et 186 (EN), réponse de FAQ : « Une carafe à 12€ avec 35€/an de cartouches… filtre robinet à 35€ ». Ces prix sont génériques et ne visent aucun produit ni lien, mais ils sont affichés sur la même page que le tableau Amazon. Ils figurent aussi dans le JSON-LD FAQPage, qui ne doit pas changer dans ce lot. **Je propose de les signaler et de ne pas y toucher** ; décision à prendre par toi.
- Les guides et le Diagnostic ne contiennent ni prix, ni note, ni avis en dur. Les traductions `rankPage.affiliate*` non plus.

Politique de confidentialité : la page `/rgpd` (RGPD.tsx et les clés `rgpd.*`) **ne mentionne ni les cookies, ni Amazon, ni l'affiliation**. Les mentions légales (MentionsLegales.tsx) ne mentionnent pas non plus Amazon ni l'affiliation.

## 1) Tag
- `src/config/affiliateProducts.ts` : `AMAZON_AFFILIATE_TAG = 'infoeau-21'`. Le commentaire « TODO à remplacer » devient « Tag Amazon Partenaires (Club Partenaires FR) : seul endroit à modifier ». Aucun ASIN ni produit ajouté.
- Risque : aucun pour le SEO ou le CLS. Rollback : remettre l'ancienne valeur.

## 2) Mention obligatoire
`src/components/affiliate/AffiliateDisclosure.tsx` :
- FR : « En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises. Cette page contient des liens affiliés Amazon : InfoEau perçoit une commission sur les achats effectués via ces liens, sans coût supplémentaire pour vous. Les produits présentés sont choisis par la rédaction ; pour chacun, nous indiquons ce qu'il traite et ce qu'il ne traite pas, y compris lorsque son efficacité n'est pas démontrée. »
- EN : « As an Amazon Associate I earn from qualifying purchases. This page contains Amazon affiliate links: InfoEau earns a commission on purchases made through these links, at no extra cost to you. Products are selected by our editorial team; for each one we state what it treats and what it does not, including when its effectiveness is not proven. »
- La phrase « basées uniquement sur l'efficacité prouvée… » est supprimée.
- Visibilité : la mention reste toujours dépliée et placée avant les produits. La phrase Amazon est en gras. Le texte passe de `text-xs` à `text-sm`, en couleur `text-foreground`, dans un encadré à bordure (couleurs du thème uniquement). Aucun changement de placement, donc aucun saut de mise en page ajouté.
- Risques : la mention prend un peu plus de hauteur, mais elle fait partie du rendu initial, donc le CLS ne bouge pas. Accessibilité : meilleur contraste. SEO : neutre, c'est du texte ajouté dans le corps, sans toucher aux titres ni aux données structurées. Rollback : restaurer le fichier.

## 3) Notes et avis
- AffiliateProductPick : supprimer le bloc rating/reviewCount et le libellé `reviews`.
- AffiliateComparisonTable : supprimer la colonne « Note » (en-tête et cellule) et le libellé `reviews`. La table passe de 7 à 5 colonnes : réduire `min-w-[900px]` à environ `min-w-[720px]`, en gardant le défilement horizontal sur mobile.
- Les champs restent dans la config sans être rendus. Rollback : restaurer les deux composants.

## 4) Prix
- AffiliateProductPick : supprimer l'affichage de `priceRange` et de « Coût annuel ». Le libellé du palier (Entrée de gamme / Standard / Premium) reste.
- AffiliateComparisonTable : supprimer les colonnes « Prix » et « Coût annuel ». Remplacer « Trier par prix » par « Trier par gamme » / « Sort by tier » (ordre entrée → standard → premium, puis l'inverse), et supprimer `parseMinPrice`. Le palier s'affiche en badge sous le nom du produit.
- Les intitulés « pour tous les budgets » / « Trois options par niveau de budget » restent, car ils ne donnent aucun prix.
- FAQ de ComparatifFiltresEau : non modifiée (voir l'inventaire), sauf si tu décides le contraire.
- Risques : les cartes deviennent plus courtes, mais c'est le rendu initial, donc pas de CLS. Le bouton de tri garde une hauteur de 44 px sur mobile. Rollback : restaurer les composants.

## 5) Attribut rel
- Les deux liens Amazon passent à `rel="nofollow sponsored noopener"`, avec `target="_blank"` conservé. Le `onClick` qui appelle `trackAffiliateClick` et les props `placement` / `position` restent inchangés.
- Risque : Amazon voit désormais la page d'origine (c'est l'effet recherché). `noopener` protège toujours l'onglet. Rollback : remettre `noreferrer`.

## 6) Politique de confidentialité (proposition seulement, non implémentée)
Aucune mention n'existe aujourd'hui. Je propose d'ajouter une carte « Liens affiliés et cookies tiers » sur `/rgpd` (nouvelles clés `rgpd.affiliate*` FR et EN) :
- FR : « Certaines pages d'InfoEau.fr contiennent des liens affiliés vers Amazon.fr (programme Partenaires d'Amazon EU). En tant que Partenaire Amazon, InfoEau réalise un bénéfice sur les achats remplissant les conditions requises. Lorsque vous cliquez sur l'un de ces liens, vous quittez InfoEau.fr et Amazon peut déposer ou lire des cookies sur votre appareil afin d'attribuer l'achat ; ce traitement relève de la politique de confidentialité et de la politique cookies d'Amazon. InfoEau ne reçoit aucune donnée personnelle vous concernant de la part d'Amazon, uniquement des rapports agrégés de ventes. Avec votre consentement, InfoEau mesure de façon anonyme les clics sur ces liens (Google Analytics). »
- EN : « Some InfoEau.fr pages contain affiliate links to Amazon.fr (Amazon EU Associates Programme). As an Amazon Associate, InfoEau earns from qualifying purchases. When you click one of these links, you leave InfoEau.fr and Amazon may set or read cookies on your device to attribute the purchase; this processing is governed by Amazon's privacy and cookie notices. InfoEau receives no personal data about you from Amazon, only aggregated sales reports. With your consent, InfoEau anonymously measures clicks on these links (Google Analytics). »
- Hypothèse à confirmer : Amazon ne transmet que des rapports agrégés. C'est le fonctionnement standard du programme, mais je ne l'ai pas vérifié dans ton compte.
- À noter : la page `/rgpd` ne parle pas non plus des cookies Google Analytics, alors qu'une bannière de consentement existe. Je le signale sans le traiter dans ce lot.

## Contraintes respectées
Le suivi `affiliate_click` et les props `placement` ne changent pas. Le bloc de `/prix-eaux` reste en place. Aucun changement de title, meta, H1 ou JSON-LD. FR et EN restent symétriques. Pas de nouvelle dépendance.

## Vérifications après implémentation
- Typage et build.
- Playwright à 390 et 1280 px, en FR et en EN, sur les 8 pages : la phrase Amazon exacte est visible, aucun « € », « /5 » ou « avis » dans les blocs affiliés, chaque lien contient `tag=infoeau-21` et `rel="nofollow sponsored noopener"`, et un clic envoie toujours `affiliate_click`.
- CLS mesuré sur `/prix-eaux` et `/classement`, qui doit rester à 0 ou à la même valeur qu'avant.
- Un petit test sur `getAmazonUrl` qui vérifie que le tag vaut `infoeau-21`.

## Fichiers touchés
`src/config/affiliateProducts.ts`, `src/components/affiliate/AffiliateDisclosure.tsx`, `src/components/affiliate/AffiliateProductPick.tsx`, `src/components/affiliate/AffiliateComparisonTable.tsx`, plus un test. La mémoire « Amazon Affiliation » sera mise à jour avec les règles : pas de prix, pas de note, mention obligatoire. Le point 6 ne touche aucun fichier tant que tu ne l'as pas validé.
