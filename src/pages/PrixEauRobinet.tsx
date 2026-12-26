import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Info, Minus, Plus, Search } from 'lucide-react';
import Layout from '@/components/Layout';
import SEOHead from '@/components/SEOHead';
import { Link } from '@/components/LocalizedLink';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { seoData } from '@/utils/seoData';
import {
  annualBill, annualVolumeM3, clampPersons, compareToReference, estimationBasis, formatEuros, formatPrice,
  FRANCE_OFFICIAL, LITRES_PER_PERSON_PER_DAY, PERSONS_MAX, PERSONS_MIN, referenceBill, REFERENCE_VOLUME_M3,
  canSelectFirstResult, summarizeSide, summarizeTotal, TAP_WATER_YEAR, tariffsOfLink,
  type Competence, type SideSummary, type Tariff, type TotalSummary,
} from '@/lib/tapWaterPrice';
import {
  getCommune, getCommuneServices, getDatasetDate, getDepartmentAggregate, getNearbyCommunes, linksOf, searchCommunes,
  type CommuneServiceLine, type TapWaterAggregate, type TapWaterCommune,
} from '@/services/tapWaterApi';

const SEO = seoData.prixEauRobinet;
const NOT_PROVIDED = 'non renseigné';
const SOURCE_URL = 'https://www.services.eaufrance.fr/pro/telechargement';
const STALE = 10 * 60 * 1000;
const DEFAULT_ZONE_LABEL = 'Indicateur tarif';
const COMPETENCE_LABEL: Record<Competence, string> = { AEP: 'Eau potable', AC: 'Assainissement collectif' };

const isInsee = (v: string | null): v is string => !!v && /^[0-9AB]{5}$/.test(v);
const m3 = (n: number) => `${formatPrice(n)}/m³`;
const frDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : null;
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-FR', { minimumFractionDigits: unit === '%' ? 0 : 2, maximumFractionDigits: unit === '%' ? 0 : 2 })} ${unit}`;

const sideText = (s: SideSummary): string => {
  if (s.status === 'absent' || s.status === 'unknown' || s.min === null || s.max === null) return NOT_PROVIDED;
  if (s.status === 'range') return `de ${formatPrice(s.min)} à ${m3(s.max)} selon le secteur`;
  return m3(s.min);
};
const sideShort = (s: SideSummary): string => {
  if (s.min === null || s.max === null) return NOT_PROVIDED;
  return s.status === 'range' ? `${formatPrice(s.min)} à ${formatPrice(s.max)}` : formatPrice(s.min);
};

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p role="note" className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function useDebounced<T>(value: T, delay = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return v;
}

/* ---------- Carte 1 : prix local ---------- */
function LocalPriceCard({ aep, ac, total }: { aep: SideSummary; ac: SideSummary; total: TotalSummary }) {
  const headline: Record<TotalSummary['kind'], string> = {
    unique: 'Prix total',
    partial: 'Prix des secteurs renseignés',
    multiple: 'Pas de prix unique : plusieurs tarifs selon le secteur',
    no_ac: 'Pas de prix total : assainissement collectif non renseigné',
    no_aep: 'Pas de prix total : eau potable non renseignée',
  };
  return (
    <Card data-testid="card-local">
      <CardHeader className="pb-3"><CardTitle className="text-lg">Prix dans la commune</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground">{headline[total.kind]}</p>
          {total.value !== null && (
            <>
              <p className="text-4xl font-bold text-foreground" data-testid="total-price">{m3(total.value)}</p>
              <p className="text-sm text-muted-foreground">
                Eau potable + assainissement collectif, TTC, sur la base d’une facture de {REFERENCE_VOLUME_M3} m³.
              </p>
            </>
          )}
        </div>
        {total.kind === 'partial' && (
          <Warning>Certains secteurs non renseignés : ce montant n’est pas le prix unique de la commune.</Warning>
        )}
        {total.hasAlert && (
          <Warning>Prix supérieur à 10 €/m³ dans la source : valeur atypique, à vérifier auprès du service d’eau.</Warning>
        )}
        <dl className="divide-y divide-border text-sm">
          {([['AEP', aep], ['AC', ac]] as const).map(([k, s]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-muted-foreground">{COMPETENCE_LABEL[k]}</dt>
              <dd className="text-right font-medium text-foreground">
                {sideText(s)}
                {s.partial && <span className="block text-xs font-normal text-muted-foreground">{s.missingCount} secteur{s.missingCount > 1 ? 's' : ''} ou service{s.missingCount > 1 ? 's' : ''} sans prix</span>}
              </dd>
            </div>
          ))}
          {total.value !== null && !total.hasAlert && (
            <div className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-muted-foreground">Facture de référence ({REFERENCE_VOLUME_M3} m³/an)</dt>
              <dd className="text-right font-medium text-foreground">{formatEuros(referenceBill(total.value))}</dd>
            </div>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}

/* ---------- Carte 2 : comparaison ---------- */
function ComparisonCard({ commune, aep, ac, total, dept, deptLoading }: {
  commune: TapWaterCommune; aep: SideSummary; ac: SideSummary; total: TotalSummary;
  dept: TapWaterAggregate | null | undefined; deptLoading: boolean;
}) {
  const cell = (v: number | null | undefined) => (v === null || v === undefined ? NOT_PROVIDED : formatPrice(Number(v)));
  const rows = [
    { label: 'Eau potable', local: sideShort(aep), dept: dept?.aep_price_avg, fr: FRANCE_OFFICIAL.aep },
    { label: 'Assainissement', local: sideShort(ac), dept: dept?.ac_price_avg, fr: FRANCE_OFFICIAL.ac },
    { label: 'Total', local: total.value !== null ? formatPrice(total.value) : NOT_PROVIDED, dept: dept?.total_price_avg, fr: FRANCE_OFFICIAL.total },
  ];
  // Écart calculé sur le total s'il existe, sinon sur l'eau potable à tarif unique.
  const basis = total.value !== null
    ? { label: 'Total', local: total.value, dept: dept?.total_price_avg, fr: FRANCE_OFFICIAL.total }
    : aep.status === 'single' && aep.min !== null
      ? { label: 'Eau potable', local: aep.min, dept: dept?.aep_price_avg, fr: FRANCE_OFFICIAL.aep }
      : null;
  const vsFr = basis ? compareToReference(basis.local, basis.fr) : null;
  const vsDept = basis ? compareToReference(basis.local, basis.dept === null || basis.dept === undefined ? null : Number(basis.dept)) : null;
  const gap = (c: { delta: number; percent: number }) => `${signed(c.delta, '€/m³')} (${signed(c.percent, '%')})`;
  return (
    <Card data-testid="card-comparison">
      <CardHeader className="pb-3"><CardTitle className="text-lg">Comparaison</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Prix en euros par m³ : commune, département et France</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-2 font-medium">€/m³</th>
                <th scope="col" className="py-2 pr-2 font-medium">Commune</th>
                <th scope="col" className="py-2 pr-2 font-medium">Dép. {commune.dept_code}</th>
                <th scope="col" className="py-2 font-medium">France</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="py-2 pr-2 text-left font-normal text-muted-foreground">{r.label}</th>
                  <td className="py-2 pr-2 font-medium text-foreground">{r.local}</td>
                  <td className="py-2 pr-2">{deptLoading ? <Skeleton className="h-4 w-12" /> : cell(r.dept)}</td>
                  <td className="py-2">{formatPrice(r.fr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {basis ? (
          <ul className="space-y-1 text-sm text-foreground" data-testid="gaps">
            <li className="text-sm">{basis.label} par rapport à la France : <strong>{vsFr ? gap(vsFr) : NOT_PROVIDED}</strong></li>
            <li className="text-sm">{basis.label} par rapport au département : <strong>{vsDept ? gap(vsDept) : NOT_PROVIDED}</strong></li>
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Écart non calculé : la commune n’a pas de tarif unique.</p>
        )}
        {total.kind === 'partial' && <p className="text-xs text-muted-foreground">Écart calculé sur les secteurs renseignés.</p>}
        <p className="text-xs text-muted-foreground">
          Département : moyenne calculée par InfoEau, pondérée par la population, prix supérieurs à 10 €/m³ exclus.
          {dept ? ` Total établi sur ${dept.total_communes ?? 0} communes à tarif unique, sur ${dept.communes_count ?? 0} communes du département.` : ''}
        </p>
        <p className="text-xs text-muted-foreground">
          France : chiffres officiels de l’observatoire —{' '}
          <a href={FRANCE_OFFICIAL.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{FRANCE_OFFICIAL.label}</a>.
        </p>
      </CardContent>
    </Card>
  );
}

/* ---------- Carte 3 : estimation ---------- */
function EstimationCard({ aep, ac, total, persons, onPersons }: {
  aep: SideSummary; ac: SideSummary; total: TotalSummary; persons: number; onPersons: (n: number) => void;
}) {
  const basis = estimationBasis(aep, ac, total);
  const volume = annualVolumeM3(persons);
  const reasons = {
    multiple: 'Estimation non proposée : la commune a plusieurs tarifs. Consultez le détail par service.',
    alert: 'Estimation non proposée : un prix supérieur à 10 €/m³ figure dans la source.',
    unknown: 'Estimation non proposée : prix non renseigné.',
  };
  return (
    <Card data-testid="card-estimation">
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-lg">Facture annuelle</CardTitle>
        <Badge variant="secondary">Estimation</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span id="persons-label" className="text-sm text-muted-foreground">Personnes dans le foyer</span>
          <div className="flex items-center gap-2" role="group" aria-labelledby="persons-label">
            <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Une personne de moins"
              disabled={persons <= PERSONS_MIN} onClick={() => onPersons(persons - 1)}><Minus className="h-4 w-4" /></Button>
            <output className="w-8 text-center text-lg font-semibold" data-testid="persons" aria-live="polite">{persons}</output>
            <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Une personne de plus"
              disabled={persons >= PERSONS_MAX} onClick={() => onPersons(persons + 1)}><Plus className="h-4 w-4" /></Button>
          </div>
        </div>
        {basis.ok ? (
          <div>
            <p className="text-4xl font-bold text-foreground" data-testid="estimate">≈ {formatEuros(annualBill(basis.price, volume))}</p>
            <p className="text-sm text-muted-foreground">
              par an, pour {volume.toLocaleString('fr-FR')} m³ à {m3(basis.price)}
              {basis.scope === 'aep_only' ? ' — eau potable seule, hors assainissement' : ''}.
            </p>
            {basis.partial && <p className="mt-2 text-xs text-muted-foreground">Calculé sur les secteurs renseignés uniquement.</p>}
          </div>
        ) : (
          <p className="text-sm text-foreground" data-testid="estimate-unavailable">{reasons[(basis as { reason: keyof typeof reasons }).reason]}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Hypothèse : {LITRES_PER_PERSON_PER_DAY} L par personne et par jour (moyenne nationale, rapport SISPEA 2025, données 2023), soit environ 53 m³ par personne et par an.
          Ce n’est pas votre facture : la part fixe (abonnement) fait varier le prix réel au m³ selon le volume consommé.
        </p>
      </CardContent>
    </Card>
  );
}

/* ---------- Détail par service ---------- */
function ServiceCard({ line }: { line: CommuneServiceLine }) {
  const { link, service } = line;
  const tariffs: Tariff[] = tariffsOfLink(link);
  const start = frDate(service?.management_start);
  const end = frDate(service?.management_end);
  const period = start || end ? `${start ? `depuis le ${start}` : ''}${start && end ? ', ' : ''}${end ? `jusqu’au ${end}` : ''}` : null;
  const operator = [service?.operator_name, service?.operator_status].filter(Boolean).join(' — ');
  return (
    <li className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-foreground">{service?.service_name ?? `Service n° ${link.service_id}`}</p>
          <p className="text-sm text-muted-foreground">{service?.collectivity_name ?? NOT_PROVIDED}{link.sector ? ` · secteur : ${link.sector}` : ''}</p>
        </div>
        <ul className="text-right">
          {tariffs.map((t, i) => (
            <li key={i} className="font-semibold text-foreground">
              {t.price !== null ? m3(t.price) : t.expected ? NOT_PROVIDED : <span className="text-sm font-normal text-muted-foreground">pas de tarif usager attendu</span>}
              {t.label && t.label !== DEFAULT_ZONE_LABEL && <span className="block text-xs font-normal text-muted-foreground">{t.label}</span>}
              {t.anomaly === 'above_10' && <span className="block text-xs font-normal text-amber-800">valeur atypique (&gt; 10 €/m³)</span>}
              {t.anomaly === 'zero' && <span className="block text-xs font-normal text-muted-foreground">prix à 0 dans la source</span>}
            </li>
          ))}
        </ul>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <div><dt className="inline text-muted-foreground">Mode de gestion : </dt><dd className="inline">{service?.management_mode ?? NOT_PROVIDED}{period ? ` (${period})` : ''}</dd></div>
        <div><dt className="inline text-muted-foreground">Opérateur ({TAP_WATER_YEAR}) : </dt><dd className="inline">{operator || NOT_PROVIDED}</dd></div>
        <div><dt className="inline text-muted-foreground">Missions : </dt><dd className="inline">{link.missions.length ? link.missions.join(', ') : NOT_PROVIDED}</dd></div>
        <div><dt className="inline text-muted-foreground">Statut de la donnée : </dt><dd className="inline">{service?.data_status ?? NOT_PROVIDED}</dd></div>
      </dl>
      {tariffs.every((t) => !t.expected) && (
        <p className="mt-2 text-xs text-muted-foreground" data-testid="no-user-tariff">
          {link.competence === 'AEP' ? 'Production ou transfert sans distribution' : 'Transport ou dépollution sans collecte'} : pas de tarif usager attendu pour ce service ; il n’est pas compté parmi les secteurs non renseignés.
        </p>
      )}
    </li>
  );
}

/* ---------- Communes proches ---------- */
function NearbyTable({ commune, onSelect }: { commune: TapWaterCommune; onSelect: (insee: string, name: string) => void }) {
  const hasGeo = commune.latitude !== null && commune.longitude !== null;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['tapWater', 'nearby', commune.insee_code],
    queryFn: () => getNearbyCommunes(commune.insee_code),
    enabled: hasGeo,
    staleTime: STALE,
  });
  if (!hasGeo) return <p className="text-sm text-muted-foreground" data-testid="nearby-unavailable">Communes proches indisponibles : la localisation de cette commune n’est pas renseignée dans nos données.</p>;
  if (isLoading) return <Skeleton className="h-56 w-full" />;
  if (isError) return <p className="text-sm text-destructive">Impossible de charger les communes proches.</p>;
  if (!data || data.communes.length === 0) return <p className="text-sm text-muted-foreground">Aucune commune proche trouvée dans les données {TAP_WATER_YEAR}.</p>;
  const rows = data.communes.map((c) => {
    const aep = summarizeSide(linksOf(data.links, c.insee_code, 'AEP').flatMap(tariffsOfLink));
    const ac = summarizeSide(linksOf(data.links, c.insee_code, 'AC').flatMap(tariffsOfLink));
    return { c, aep, ac, total: summarizeTotal(aep, ac) };
  });
  const totalText = (t: TotalSummary) =>
    t.kind === 'unique' ? formatPrice(t.value as number)
      : t.kind === 'partial' ? `${formatPrice(t.value as number)} *`
        : t.kind === 'multiple' ? 'plusieurs tarifs' : NOT_PROVIDED;
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[560px] text-sm" data-testid="nearby-table">
          <caption className="sr-only">Communes les plus proches à vol d’oiseau, prix en euros par m³</caption>
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Commune</th>
              <th scope="col" className="px-3 py-2 font-medium">Distance</th>
              <th scope="col" className="px-3 py-2 font-medium">Eau potable</th>
              <th scope="col" className="px-3 py-2 font-medium">Assainissement</th>
              <th scope="col" className="px-3 py-2 font-medium">Total €/m³</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(({ c, aep, ac, total }) => (
              <tr key={c.insee_code}>
                <th scope="row" className="px-3 py-1 text-left font-normal">
                  <button type="button" onClick={() => onSelect(c.insee_code, c.name)} className="min-h-11 text-left text-primary underline underline-offset-2">{c.name}</button>
                </th>
                <td className="px-3 py-1 whitespace-nowrap">{c.distance_km.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km</td>
                <td className="px-3 py-1">{sideShort(aep)}</td>
                <td className="px-3 py-1">{sideShort(ac)}</td>
                <td className="px-3 py-1 font-medium">{totalText(total)}{total.hasAlert ? ' ⚠' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Distance à vol d’oiseau entre centres de communes. * certains secteurs non renseignés. ⚠ prix supérieur à 10 €/m³ dans la source.
      </p>
    </>
  );
}

/* ---------- Fiche commune ---------- */
function CommuneSheet({ commune, persons, onPersons, onSelect }: {
  commune: TapWaterCommune; persons: number; onPersons: (n: number) => void; onSelect: (insee: string, name: string) => void;
}) {
  const services = useQuery({ queryKey: ['tapWater', 'services', commune.insee_code], queryFn: () => getCommuneServices(commune.insee_code), staleTime: STALE });
  const dept = useQuery({ queryKey: ['tapWater', 'dept', commune.dept_code], queryFn: () => getDepartmentAggregate(commune.dept_code), staleTime: STALE });
  const computed = useMemo(() => {
    const lines = services.data ?? [];
    const of = (k: Competence) => lines.filter((l) => l.link.competence === k);
    const aep = summarizeSide(of('AEP').flatMap((l) => tariffsOfLink(l.link)));
    const ac = summarizeSide(of('AC').flatMap((l) => tariffsOfLink(l.link)));
    return { aepLines: of('AEP'), acLines: of('AC'), aep, ac, total: summarizeTotal(aep, ac) };
  }, [services.data]);

  const meta = [
    `Code INSEE ${commune.insee_code}`,
    `Département ${commune.dept_code}`,
    commune.postal_codes.length ? `Code${commune.postal_codes.length > 1 ? 's' : ''} postal${commune.postal_codes.length > 1 ? 'aux' : ''} ${commune.postal_codes.slice(0, 4).join(', ')}${commune.postal_codes.length > 4 ? '…' : ''}` : `Code postal ${NOT_PROVIDED}`,
    commune.population ? `${commune.population.toLocaleString('fr-FR')} habitants` : null,
  ].filter(Boolean).join(' · ');

  return (
    <section aria-labelledby="commune-title" className="mt-8" data-testid="commune-sheet">
      <h2 id="commune-title" className="text-2xl font-semibold text-foreground">{commune.name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{meta}</p>

      {services.isError ? (
        <p className="mt-4 text-sm text-destructive">Impossible de charger les prix de cette commune. Réessayez dans un instant.</p>
      ) : services.isLoading ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 w-full" />)}</div>
      ) : (
        <>
          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            <LocalPriceCard aep={computed.aep} ac={computed.ac} total={computed.total} />
            <ComparisonCard commune={commune} aep={computed.aep} ac={computed.ac} total={computed.total} dept={dept.data} deptLoading={dept.isLoading} />
            <EstimationCard aep={computed.aep} ac={computed.ac} total={computed.total} persons={persons} onPersons={onPersons} />
          </div>

          <h3 className="mt-10 text-xl font-semibold text-foreground">Détail par service</h3>
          <p className="mt-1 text-sm text-muted-foreground">Un prix par service et par zone tarifaire, tel que déclaré dans SISPEA. Aucune moyenne n’est calculée entre services.</p>
          {(['AEP', 'AC'] as const).map((k) => {
            const lines = k === 'AEP' ? computed.aepLines : computed.acLines;
            return (
              <div key={k} className="mt-5" data-testid={`services-${k}`}>
                <h4 className="mb-2 font-medium text-foreground">{COMPETENCE_LABEL[k]}</h4>
                {lines.length === 0
                  ? <p className="text-sm text-muted-foreground">{COMPETENCE_LABEL[k]} : {NOT_PROVIDED}.</p>
                  : <ul className="grid gap-3 lg:grid-cols-2">{lines.map((l) => <ServiceCard key={`${l.link.competence}-${l.link.service_id}`} line={l} />)}</ul>}
              </div>
            );
          })}
        </>
      )}

      <h3 className="mt-10 mb-3 text-xl font-semibold text-foreground">Communes proches</h3>
      <NearbyTable commune={commune} onSelect={onSelect} />
    </section>
  );
}

/* ---------- Page ---------- */
export default function PrixEauRobinet() {
  const [params, setParams] = useSearchParams();
  const inseeParam = params.get('commune');
  const insee = isInsee(inseeParam) ? inseeParam : null;
  const persons = clampPersons(Number(params.get('personnes') ?? 2));
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebounced(text.trim());
  /** Texte validé par Entrée, en attente des résultats qui lui correspondent. */
  const [submitted, setSubmitted] = useState<string | null>(null);

  const search = useQuery({
    queryKey: ['tapWater', 'search', debounced],
    queryFn: () => searchCommunes(debounced),
    enabled: open && debounced.length >= 2,
    staleTime: STALE,
  });
  const commune = useQuery({ queryKey: ['tapWater', 'commune', insee], queryFn: () => getCommune(insee as string), enabled: !!insee, staleTime: STALE });
  const datasetDate = useQuery({ queryKey: ['tapWater', 'datasetDate'], queryFn: getDatasetDate, staleTime: STALE });

  const select = (code: string, name: string) => {
    setText(name);
    setOpen(false);
    setParams((prev) => { const next = new URLSearchParams(prev); next.set('commune', code); return next; });
  };
  const setPersons = (n: number) =>
    setParams((prev) => { const next = new URLSearchParams(prev); next.set('personnes', String(clampPersons(n))); return next; }, { replace: true });

  // Arrivée directe par l'adresse : le champ reprend le nom de la commune affichée.
  const loadedName = commune.data?.name;
  useEffect(() => {
    if (loadedName) setText((t) => (t === '' ? loadedName : t));
  }, [loadedName]);

  const results = search.data ?? [];
  const settled = search.isSuccess && !search.isFetching;
  const firstResult = results[0];
  // Entrée : on attend que la recherche porte sur le texte saisi avant de retenir le premier résultat.
  useEffect(() => {
    if (submitted === null || submitted !== text.trim()) return;
    if (!canSelectFirstResult(submitted, debounced, settled)) return;
    setSubmitted(null);
    if (firstResult) select(firstResult.insee_code, firstResult.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, text, debounced, settled, firstResult]);
  const schemas = [
    SEO.schemaData,
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: 'https://infoeau.fr/' },
        { '@type': 'ListItem', position: 2, name: 'Prix de l’eau du robinet', item: 'https://infoeau.fr/prix-eau-robinet' },
      ],
    },
  ];

  return (
    <Layout>
      <SEOHead title={SEO.title} description={SEO.description} keywords={SEO.keywords} canonical={SEO.canonical} schemaData={schemas} />
      <div className="container mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <nav className="mb-6 text-sm text-muted-foreground" aria-label="Fil d’Ariane">
          <Link to="/" className="hover:text-foreground">Accueil</Link>
          <span className="mx-2" aria-hidden="true">›</span>
          <span className="text-foreground">Prix de l’eau du robinet</span>
        </nav>

        <header className="max-w-3xl">
          <h1 className="text-3xl font-bold text-foreground sm:text-4xl">Prix de l’eau du robinet dans votre commune</h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            Recherchez une commune pour connaître le prix TTC au m³ de l’eau potable et de l’assainissement collectif, le comparer au département et à la France, et estimer une facture annuelle.
            Données {TAP_WATER_YEAR} de l’observatoire SISPEA (tarifs en vigueur au 1er janvier {TAP_WATER_YEAR + 1}).
          </p>
        </header>

        <section aria-labelledby="search-title" className="mt-6 max-w-3xl">
          <h2 id="search-title" className="sr-only">Rechercher une commune</h2>
          <form role="search" onSubmit={(e) => { e.preventDefault(); setOpen(true); setSubmitted(text.trim()); }}>
            <label htmlFor="commune-search" className="mb-2 block text-sm font-medium text-foreground">Commune ou code postal</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="commune-search" type="search" inputMode="search" autoComplete="off" className="h-12 pl-10 text-base"
                placeholder="Ex. Brest ou 29200" value={text}
                onChange={(e) => { setText(e.target.value); setOpen(true); setSubmitted(null); }}
              />
            </div>
          </form>
          {open && debounced.length >= 2 && (
            <div className="mt-2 rounded-lg border border-border bg-card" data-testid="search-results" aria-live="polite">
              {search.isLoading ? (
                <p className="p-3 text-sm text-muted-foreground">Recherche…</p>
              ) : search.isError ? (
                <p className="p-3 text-sm text-destructive">La recherche a échoué. Réessayez dans un instant.</p>
              ) : results.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">Aucune commune trouvée dans les données {TAP_WATER_YEAR}.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {results.map((r) => (
                    <li key={r.insee_code}>
                      <button type="button" onClick={() => select(r.insee_code, r.name)}
                        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60">
                        <span className="font-medium text-foreground">{r.name}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">
                          {r.postal_codes.length ? r.postal_codes.slice(0, 2).join(', ') + (r.postal_codes.length > 2 ? '…' : '') : `dép. ${r.dept_code}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {inseeParam && !insee && <p className="mt-8 text-sm text-destructive">Code de commune invalide.</p>}
        {insee && commune.isLoading && <Skeleton className="mt-8 h-80 w-full" />}
        {insee && commune.isError && <p className="mt-8 text-sm text-destructive">Impossible de charger cette commune. Réessayez dans un instant.</p>}
        {insee && commune.isSuccess && !commune.data && (
          <p className="mt-8 text-sm text-foreground">Commune introuvable dans les données SISPEA {TAP_WATER_YEAR}.</p>
        )}
        {commune.data && insee && <CommuneSheet commune={commune.data} persons={persons} onPersons={setPersons} onSelect={select} />}

        {!insee && (
          <section aria-labelledby="france-title" className="mt-8 max-w-3xl">
            <h2 id="france-title" className="text-xl font-semibold text-foreground">Repères nationaux {TAP_WATER_YEAR}</h2>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[['Eau potable', FRANCE_OFFICIAL.aep], ['Assainissement collectif', FRANCE_OFFICIAL.ac], ['Total', FRANCE_OFFICIAL.total]].map(([l, v]) => (
                <div key={l as string} className="rounded-lg border border-border bg-card p-4">
                  <dt className="text-sm text-muted-foreground">{l}</dt>
                  <dd className="text-2xl font-bold text-foreground">{m3(v as number)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">
              Prix moyens TTC en France, chiffres officiels —{' '}
              <a href={FRANCE_OFFICIAL.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{FRANCE_OFFICIAL.label}</a>.
            </p>
          </section>
        )}

        <aside className="mt-10 flex max-w-3xl gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm" data-testid="source">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-1">
            <p>
              Source : <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="text-primary underline">SISPEA – Office français de la biodiversité (OFB)</a>, Licence Ouverte.
              Millésime {TAP_WATER_YEAR} : tarifs en vigueur au 1er janvier {TAP_WATER_YEAR + 1}.
              Jeu de données du {datasetDate.isLoading ? '…' : frDate(datasetDate.data) ?? NOT_PROVIDED}.
            </p>
            <p className="text-muted-foreground">
              Le prix au m³ est celui d’une facture de {REFERENCE_VOLUME_M3} m³ par an, abonnement, taxes et redevances inclus. Un prix à 0 dans la source est traité comme « non renseigné ».
              Ces données sont déclarées par les services ; leur statut de vérification est indiqué pour chaque service.
            </p>
          </div>
        </aside>

        <nav aria-label="À lire aussi" className="mt-8 flex max-w-3xl flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link to="/prix-eaux" className="inline-flex min-h-11 items-center text-primary underline">Prix des eaux en bouteille</Link>
          <Link to="/calculateur-consommation-eau" className="inline-flex min-h-11 items-center text-primary underline">Calculer sa consommation d’eau</Link>
          <Link to="/cours-eau" className="inline-flex min-h-11 items-center text-primary underline">Évolution du prix de l’eau</Link>
        </nav>
      </div>
    </Layout>
  );
}
