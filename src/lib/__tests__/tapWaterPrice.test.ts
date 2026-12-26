import {
  annualBill, annualVolumeM3, classifyPrice, clampPersons, compareToReference, estimationBasis,
  canSelectFirstResult, FRANCE_OFFICIAL, referenceBill, summarizeSide, summarizeTotal, tariffsOfLink,
} from '../tapWaterPrice';

const link = (
  service_id: number, price: number | null, zones?: Array<{ label: string | null; price: number | null }>,
  competence: 'AEP' | 'AC' = 'AEP', missions: string[] = [],
) => ({
  service_id,
  competence,
  missions,
  price_ttc_m3: price,
  price_anomaly: null,
  zones: zones ?? (price === null ? [] : [{ label: 'Indicateur tarif', price }]),
});
const side = (...links: ReturnType<typeof link>[]) => summarizeSide(links.flatMap(tariffsOfLink));

describe('Prix de l\u2019eau du robinet — règles d\u2019affichage', () => {
  test('prix à 0 = non renseigné ; prix > 10 €/m³ conservé avec alerte', () => {
    expect(classifyPrice(0)).toEqual({ price: null, anomaly: 'zero' });
    expect(classifyPrice(30.02)).toEqual({ price: 30.02, anomaly: 'above_10' });
    expect(classifyPrice(10)).toEqual({ price: 10, anomaly: null });
    expect(classifyPrice(null)).toEqual({ price: null, anomaly: null });
  });

  test('prix total unique seulement si tous les services ont un prix et un tarif unique de chaque côté (Brest)', () => {
    const total = summarizeTotal(side(link(86787, 2.6)), side(link(86785, 2.92)));
    expect(total).toEqual({ kind: 'unique', value: 5.52, hasAlert: false });
  });

  test('un secteur sans prix : jamais présenté comme unique', () => {
    const ac = side(link(97298, 2.28), link(97296, null));
    expect(ac.status).toBe('single');
    expect(ac.partial).toBe(true);
    expect(summarizeTotal(side(link(176855, 2.03)), ac)).toEqual({ kind: 'partial', value: 4.31, hasAlert: false });
  });

  test('service sans prix et sans mission facturée à l\u2019usager : ignoré du décompte (Paris, Lille)', () => {
    const acParis = side(link(97298, 2.28, undefined, 'AC', ['Collecte']), link(97296, null, undefined, 'AC', ['Transport', 'Dépollution']));
    expect(acParis).toMatchObject({ status: 'single', partial: false, missingCount: 0, tariffCount: 1 });
    const aepParis = side(link(176855, 2.03, undefined, 'AEP', ['Production', 'Transfert', 'Distribution']));
    expect(summarizeTotal(aepParis, acParis)).toEqual({ kind: 'unique', value: 4.31, hasAlert: false });
    const aepLille = side(link(217814, 2.42, undefined, 'AEP', ['Distribution']), link(138445, null, undefined, 'AEP', ['Production', 'Transfert']));
    expect(aepLille.partial).toBe(false);
  });

  test('sans prix mais avec la mission facturée à l\u2019usager, ou missions vides : compte comme manquant', () => {
    expect(side(link(1, 2.1, undefined, 'AEP', ['Distribution']), link(2, null, undefined, 'AEP', ['Distribution'])).partial).toBe(true);
    expect(side(link(1, 2.1, undefined, 'AC', ['Collecte']), link(2, null, undefined, 'AC', [])).partial).toBe(true);
    // « Collecte » n'est pas la mission usager de l'eau potable.
    expect(side(link(1, 2.1, undefined, 'AEP', ['Distribution']), link(2, null, undefined, 'AEP', ['Collecte'])).partial).toBe(false);
  });

  test('un lien avec prix est toujours pris en compte, même sans mission usager', () => {
    const aep = side(link(1, 2.1, undefined, 'AEP', ['Distribution']), link(2, 2.6, undefined, 'AEP', ['Production']));
    expect(aep).toMatchObject({ status: 'range', min: 2.1, max: 2.6 });
    const zoned = side(link(3, 2, [{ label: 'A', price: 2 }, { label: 'B', price: null }], 'AEP', ['Production']));
    expect(zoned).toMatchObject({ status: 'single', partial: true, missingCount: 1 });
  });

  test('services de production seuls, sans prix : la commune reste « non renseignée », pas « sans service »', () => {
    expect(side(link(1, null, undefined, 'AEP', ['Production'])).status).toBe('unknown');
  });

  test('Entrée ne sélectionne le premier résultat que si la recherche porte sur le texte saisi', () => {
    expect(canSelectFirstResult('Brest', 'Brest', true)).toBe(true);
    expect(canSelectFirstResult('Bres', 'Bre', true)).toBe(false);
    expect(canSelectFirstResult('Brest', 'Brest', false)).toBe(false);
    expect(canSelectFirstResult(' 29200 ', '29200', true)).toBe(true);
    expect(canSelectFirstResult('B', 'B', true)).toBe(false);
  });

  test('un prix à 0 compte comme secteur non renseigné', () => {
    const aep = side(link(1, 2.1), link(2, 0, [{ label: null, price: 0 }]));
    expect(aep.partial).toBe(true);
    expect(summarizeTotal(aep, side(link(3, 2))).kind).toBe('partial');
  });

  test('plusieurs tarifs : fourchette, aucun total, aucune moyenne', () => {
    const aep = side(link(155888, 2.57), link(155944, 2.84));
    expect(aep).toMatchObject({ status: 'range', min: 2.57, max: 2.84 });
    expect(summarizeTotal(aep, side(link(155887, 2.43)))).toEqual({ kind: 'multiple', value: null, hasAlert: false });
  });

  test('zones tarifaires différentes d\u2019un même service = plusieurs tarifs', () => {
    const aep = side(link(1, 2, [{ label: 'Bourg', price: 2 }, { label: 'Hameaux', price: 2.4 }]));
    expect(aep).toMatchObject({ status: 'range', min: 2, max: 2.4, tariffCount: 2 });
  });

  test('sans assainissement collectif : pas de total', () => {
    const aep = side(link(63211, 3.11));
    const ac = side();
    expect(ac.status).toBe('absent');
    const total = summarizeTotal(aep, ac);
    expect(total).toEqual({ kind: 'no_ac', value: null, hasAlert: false });
    expect(estimationBasis(aep, ac, total)).toEqual({ ok: true, price: 3.11, scope: 'aep_only', partial: false });
  });

  test('prix supérieur à 10 €/m³ : alerte, pas d\u2019estimation', () => {
    const aep = side(link(1, 30.02));
    const ac = side(link(2, 8.46));
    const total = summarizeTotal(aep, ac);
    expect(total).toEqual({ kind: 'unique', value: 38.48, hasAlert: true });
    expect(estimationBasis(aep, ac, total)).toEqual({ ok: false, reason: 'alert' });
  });

  test('estimation : 145 L par personne et par jour, bornée de 1 à 10 personnes', () => {
    expect(annualVolumeM3(1)).toBe(52.9);
    expect(annualVolumeM3(4)).toBe(211.7);
    expect(clampPersons(0)).toBe(1);
    expect(clampPersons(25)).toBe(10);
    expect(annualBill(5.52, annualVolumeM3(2))).toBe(585);
    expect(estimationBasis(side(link(1, 2.57), link(2, 2.84)), side(link(3, 2.43)), { kind: 'multiple', value: null, hasAlert: false }))
      .toEqual({ ok: false, reason: 'multiple' });
  });

  test('facture de référence = prix × 120 m³', () => {
    expect(referenceBill(5.52)).toBe(662);
    expect(referenceBill(FRANCE_OFFICIAL.total)).toBe(587);
  });

  test('comparaison à la France : chiffres officiels, écart nul si une valeur manque', () => {
    expect(FRANCE_OFFICIAL).toMatchObject({ aep: 2.5, ac: 2.39, total: 4.89 });
    expect(compareToReference(5.52, FRANCE_OFFICIAL.total)).toEqual({ delta: 0.63, percent: 13 });
    expect(compareToReference(null, 4.89)).toBeNull();
    expect(compareToReference(5.52, null)).toBeNull();
  });
});
