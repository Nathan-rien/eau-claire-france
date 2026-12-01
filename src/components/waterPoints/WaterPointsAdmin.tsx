import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { MapPin, RefreshCw, Trash2, Check, X, Download, Loader2 } from 'lucide-react';
import {
  WaterPoint,
  WaterPointModeration,
  WaterPointType,
  WATER_POINT_TYPES,
  WATER_POINT_TYPE_META,
  MODERATION_META,
  POTABILITE_META,
  SOURCE_DONNEE_LABEL,
  signWaterPointPhotos,
} from '@/data/waterPoints';
import LazyWaterPointsMap from './LazyWaterPointsMap';
import { OSM_IMPORT_CATEGORIES, OsmImportCategory, OSM_UNAVAILABLE_MESSAGE, nextOsmConsecutiveFailures, osmCategoryGrid, osmImportStorageKey, readAllOsmImportProgress, remainingOsmTiles, osmRetryDelay, osmTileStatus, shouldPauseOsmImport } from './osmImportProgress';
import { Progress } from '@/components/ui/progress';

type StatusFilter = WaterPointModeration | 'all';
type TypeFilter = WaterPointType | 'all';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'en_attente', label: 'En attente' },
  { value: 'valide', label: 'Validés' },
  { value: 'rejete', label: 'Rejetés' },
  { value: 'all', label: 'Tous' },
];

const WaterPointsAdmin: React.FC = () => {
  const [points, setPoints] = useState<WaterPoint[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('en_attente');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [importing, setImporting] = useState(false);
  const [progressByCategory, setProgressByCategory] = useState(readAllOsmImportProgress);
  const [category, setCategory] = useState<OsmImportCategory>('potables');
  const importProgress = progressByCategory[category];
  const grid = osmCategoryGrid(category);
  const stopImport = useRef(false);
  const importRunning = useRef(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(timer); stopImport.current = true; };
  }, []);
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    let query = supabase
      .from('water_points')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (statusFilter !== 'all') query = query.eq('statut_moderation', statusFilter);
    if (typeFilter !== 'all') query = query.eq('type', typeFilter);

    const { data, error } = await query;
    if (error) {
      console.error('Water points admin load error:', error);
      toast({
        title: 'Chargement impossible',
        description: error.message,
        variant: 'destructive',
      });
      setLoading(false);
      return;
    }
    const list = (data || []) as WaterPoint[];
    setPoints(list);
    setPhotoUrls(await signWaterPointPhotos(list));
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, typeFilter]);

  const setStatus = async (id: string, statut: WaterPointModeration) => {
    const { error } = await supabase
      .from('water_points')
      .update({
        statut_moderation: statut,
        derniere_verification_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      toast({
        title: 'Action impossible',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }
    toast({
      title: statut === 'valide' ? 'Point publié' : 'Point rejeté',
    });
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('water_points').delete().eq('id', id);
    if (error) {
      toast({
        title: 'Suppression impossible',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }
    toast({ title: 'Point supprimé' });
    load();
  };

  const importCategory = async (cat: OsmImportCategory) => {
    const catGrid = osmCategoryGrid(cat);
    const current = readAllOsmImportProgress()[cat];
    const progress = { ...current, completed: [...current.completed], failed: { ...current.failed } };
    progress.autoResume = true;
    progress.pauseReason = null;
    let consecutiveFailures = 0;
    const persist = () => {
      setProgressByCategory((prev) => ({ ...prev, [cat]: { ...progress, completed: [...progress.completed], failed: { ...progress.failed } } }));
      try { localStorage.setItem(osmImportStorageKey(cat), JSON.stringify(progress)); } catch { /* UI progress still works without storage. */ }
    };
    const wait = async (ms: number) => {
      progress.retryAt = Date.now() + ms;
      persist();
      while (!stopImport.current && Date.now() < progress.retryAt) {
        await new Promise(r => setTimeout(r, Math.min(250, progress.retryAt - Date.now())));
      }
      progress.retryAt = null;
      persist();
    };
    try {
      persist();
      if (progress.retryAt && progress.retryAt > Date.now()) await wait(progress.retryAt - Date.now());
      // Initial pass plus three bounded automatic recovery passes.
      for (let round = 0; round < 4 && !stopImport.current; round++) {
        for (const tile of remainingOsmTiles(progress, catGrid)) {
          if (stopImport.current) break;
          progress.currentTile = tile;
          persist();
          let succeeded = false;
          let lastErrorCode: unknown;
          for (let attempt = 0; attempt < 3 && !stopImport.current; attempt++) {
            progress.requests++;
            const res = await supabase.functions.invoke('admin-import-osm-water-points', { body: { category: cat, grid: catGrid, tile_start: tile, attempt } });
            let data = res.data;
            const context = res.error && 'context' in res.error ? res.error.context : undefined;
            if (!data && context instanceof Response) {
              try { data = await context.clone().json(); } catch { /* Keep the transport error below. */ }
            }
            if (!res.error && data?.ok) {
              succeeded = true;
              consecutiveFailures = nextOsmConsecutiveFailures(consecutiveFailures, true);
              progress.requestSuccesses++;
              progress.completed.push(tile);
              delete progress.failed[String(tile)];
              progress.created += data.created ?? 0;
              progress.updated += data.updated ?? 0;
              progress.received += data.total_received ?? 0;
              persist();
              break;
            }
            const status = context instanceof Response ? context.status : undefined;
            lastErrorCode = data?.error_code || (status === 408 || status === 504 ? 'timeout' : status ? `HTTP ${status}` : 'network');
            progress.failed[String(tile)] = `${lastErrorCode} : ${data?.error || res.error?.message || 'Erreur inconnue'}`;
            persist();
            if (status === 401 || status === 403 || data?.retryable === false) {
              throw new Error(progress.failed[String(tile)]);
            }
            if (attempt < 2) await wait(osmRetryDelay(attempt, data?.retry_after_ms ?? 0));
          }
          if (!succeeded) {
            consecutiveFailures = nextOsmConsecutiveFailures(consecutiveFailures, false, lastErrorCode);
            if (shouldPauseOsmImport(consecutiveFailures)) {
              stopImport.current = true;
              progress.pauseReason = OSM_UNAVAILABLE_MESSAGE;
            }
          }
          progress.currentTile = null;
          persist();
          if (stopImport.current) break;
          await new Promise(r => setTimeout(r, 1100));
        }
        if (!remainingOsmTiles(progress, catGrid).length) break;
        if (round < 3 && !stopImport.current) await wait(30000 * 2 ** round);
      }
      return progress;
    } finally {
      // Auto-resume is only for a reload during an import; a finished, paused or failed run stops here.
      progress.autoResume = false;
      progress.currentTile = null;
      progress.retryAt = null;
      persist();
    }
  };

  const importOsm = async (cats: OsmImportCategory[], automatic = false) => {
    if (importRunning.current) return;
    const names = cats.map((c) => OSM_IMPORT_CATEGORIES.find((x) => x.id === c)?.label).join(', ');
    const ok = automatic || window.confirm(
      `Lancer l'import OpenStreetMap pour la France : ${names} ? L'opération peut prendre longtemps ; elle reprend là où elle s'est arrêtée.`
    );
    if (!ok) return;
    importRunning.current = true;
    stopImport.current = false;
    setImporting(true);
    try {
      for (const cat of cats) {
        if (stopImport.current) break;
        setCategory(cat);
        const progress = await importCategory(cat);
        const total = osmCategoryGrid(cat) ** 2;
        const label = OSM_IMPORT_CATEGORIES.find((x) => x.id === cat)?.label;
        toast({ title: stopImport.current ? `${label} : import en pause` : Object.keys(progress.failed).length ? `${label} : import partiel` : `${label} : import terminé`, description: `${progress.pauseReason ? `${progress.pauseReason}. ` : ''}${progress.completed.length}/${total} zones réussies, ${Object.keys(progress.failed).length} en échec. ${progress.created} créés, ${progress.updated} mis à jour.` });
        await load();
      }
    } catch (error) {
      toast({ title: 'Import interrompu', description: error instanceof Error ? error.message : 'Erreur inattendue', variant: 'destructive' });
    } finally {
      importRunning.current = false;
      setImporting(false);
      load();
    }
  };

  useEffect(() => {
    // Resume only categories explicitly started previously in this browser, in import order.
    const pending = OSM_IMPORT_CATEGORIES.map((c) => c.id).filter((id) => {
      const p = progressByCategory[id];
      return p.autoResume && remainingOsmTiles(p, osmCategoryGrid(id)).length;
    });
    if (pending.length && !importRunning.current) void importOsm(pending, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mapPoints = useMemo(
    () => points.filter((p) => Number.isFinite(p.latitude)),
    [points]
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <CardTitle className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-blue-600" />
          Zone d&apos;Eau — modération des points d&apos;eau
        </CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void importOsm([category])}
            disabled={importing || importProgress.completed.length === grid ** 2}
            className="min-h-[44px] md:min-h-0"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Download className="w-4 h-4 mr-2" />
            )}
            {importProgress.completed.length || Object.keys(importProgress.failed).length ? 'Reprendre cette catégorie' : 'Importer cette catégorie'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void importOsm(OSM_IMPORT_CATEGORIES.map((c) => c.id))}
            disabled={importing}
            className="min-h-[44px] md:min-h-0"
          >
            Tout importer (potables d&apos;abord)
          </Button>
          {importing && <Button variant="outline" onClick={() => { stopImport.current = true; }}>Mettre en pause</Button>}
          <Button
            variant="outline"
            size="sm"
            onClick={load}
            className="min-h-[44px] md:min-h-0"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Rafraîchir
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div role="radiogroup" aria-label="Catégorie OpenStreetMap" className="flex flex-wrap gap-2">
          {OSM_IMPORT_CATEGORIES.map((c) => {
            const p = progressByCategory[c.id];
            const total = c.grid ** 2;
            return (
              <Button key={c.id} role="radio" aria-checked={category === c.id} size="sm" disabled={importing && category !== c.id} variant={category === c.id ? 'default' : 'outline'} onClick={() => setCategory(c.id)} className="min-h-[44px] md:min-h-0">
                {c.label} · {Math.round(p.completed.length / total * 100)} %
              </Button>
            );
          })}
        </div>
        {(importing || importProgress.requests > 0) && (
          <div role="status" className="text-sm text-muted-foreground space-y-2">
            {importProgress.pauseReason && <p role="alert" className="font-medium text-destructive">{importProgress.pauseReason}</p>}
            <p>{importProgress.completed.length}/{grid ** 2} zones réussies ({Math.round(importProgress.completed.length / grid ** 2 * 100)} % du périmètre) · {Object.keys(importProgress.failed).length} zones en échec</p>
            <p>{importProgress.created} créés · {importProgress.updated} mis à jour · Succès des requêtes : {importProgress.requests ? Math.round(importProgress.requestSuccesses / importProgress.requests * 100) : 0} %</p>
            <Progress value={importProgress.completed.length / grid ** 2 * 100} aria-label="Secteurs OpenStreetMap traités" />
            <p>{importProgress.currentTile !== null ? `Zone ${importProgress.currentTile + 1} en cours` : importing ? 'Import en cours' : 'Import arrêté'}{importProgress.retryAt && importing ? ` · Reprise automatique dans ${Math.max(0, Math.ceil((importProgress.retryAt - now) / 1000))} s` : ''} · {remainingOsmTiles(importProgress, grid).length - Object.keys(importProgress.failed).filter(tile => !importProgress.completed.includes(Number(tile))).length} zones en attente</p>
            <div className="flex flex-wrap gap-3" aria-hidden="true"><span>✓ Traitée</span><span>↻ En cours</span><span>! En échec</span><span>· En attente</span></div>
            {grid ** 2 <= 256 && <div className="grid grid-cols-8 sm:grid-cols-16 gap-1" aria-label={`État des ${grid ** 2} secteurs`}>
              {Array.from({ length: grid ** 2 }, (_, tile) => {
                const status = osmTileStatus(importProgress, tile);
                const labels = { completed: 'Traitée', running: 'En cours', failed: 'En échec', pending: 'En attente' };
                const symbols = { completed: '✓', running: '↻', failed: '!', pending: '·' };
                const classes = { completed: 'bg-primary/15 text-primary border-primary/30', running: 'bg-secondary text-secondary-foreground border-primary', failed: 'bg-destructive/10 text-destructive border-destructive/30', pending: 'bg-muted text-muted-foreground border-border' };
                return <div key={tile} title={`Zone ${tile + 1} — ${labels[status]}${importProgress.failed[String(tile)] ? ` : ${importProgress.failed[String(tile)]}` : ''}`} aria-label={`Zone ${tile + 1} : ${labels[status]}`} className={`aspect-square min-w-0 flex items-center justify-center rounded border text-xs ${classes[status]}`}>{symbols[status]}</div>;
              })}
            </div>}
            {Object.keys(importProgress.failed).length > 0 && <details><summary>Erreurs à reprendre</summary><ul className="mt-2 space-y-1">{Object.entries(importProgress.failed).map(([tile, error]) => <li key={tile}>Zone {Number(tile) + 1} : {error}</li>)}</ul></details>}
          </div>
        )}
        {/* Filtres */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <Button
                key={f.value}
                size="sm"
                variant={statusFilter === f.value ? 'default' : 'outline'}
                onClick={() => setStatusFilter(f.value)}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={typeFilter === 'all' ? 'secondary' : 'ghost'}
              onClick={() => setTypeFilter('all')}
            >
              Tous les types
            </Button>
            {WATER_POINT_TYPES.map((tp) => (
              <Button
                key={tp}
                size="sm"
                variant={typeFilter === tp ? 'secondary' : 'ghost'}
                onClick={() => setTypeFilter(tp)}
              >
                {WATER_POINT_TYPE_META[tp].short}
              </Button>
            ))}
          </div>
        </div>

        {/* Prévisualisation carte */}
        {mapPoints.length > 0 && (
          <LazyWaterPointsMap
            points={mapPoints}
            photoUrls={photoUrls}
            className="h-[320px] rounded-lg shadow-lg"
          />
        )}

        {/* Liste */}
        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : points.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun point d&apos;eau pour ce filtre.
          </p>
        ) : (
          <div className="space-y-3">
            {points.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-border p-3 flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge
                      variant="outline"
                      style={{
                        borderColor: WATER_POINT_TYPE_META[p.type]?.color,
                        color: WATER_POINT_TYPE_META[p.type]?.color,
                      }}
                    >
                      {WATER_POINT_TYPE_META[p.type]?.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={MODERATION_META[p.statut_moderation]?.badgeClass}
                    >
                      {MODERATION_META[p.statut_moderation]?.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={
                        POTABILITE_META[p.statut_potabilite]?.badgeClass
                      }
                    >
                      {POTABILITE_META[p.statut_potabilite]?.label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {SOURCE_DONNEE_LABEL[p.source_donnee]}
                    </span>
                  </div>

                  {photoUrls[p.id] && (
                    <img
                      src={photoUrls[p.id]}
                      alt=""
                      className="mb-2 max-h-40 rounded-md object-cover"
                    />
                  )}

                  {p.description && (
                    <p className="text-sm text-foreground">{p.description}</p>
                  )}
                  {p.accessibilite && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Accès : {p.accessibilite}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1 font-mono">
                    {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)} ·{' '}
                    {new Date(p.created_at).toLocaleString('fr-FR')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 md:flex-col">
                  {p.statut_moderation !== 'valide' && (
                    <Button
                      size="sm"
                      onClick={() => setStatus(p.id, 'valide')}
                      className="min-h-[44px] md:min-h-0"
                    >
                      <Check className="w-4 h-4 mr-1" />
                      Publier
                    </Button>
                  )}
                  {p.statut_moderation !== 'rejete' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setStatus(p.id, 'rejete')}
                      className="min-h-[44px] md:min-h-0"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Rejeter
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => remove(p.id)}
                    className="min-h-[44px] md:min-h-0"
                  >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Supprimer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default WaterPointsAdmin;
