'use client';

import { useState, useEffect, useCallback } from 'react';
import Layout from '@/components/Layout';
import Pagination from '@/components/Pagination';
import {
  History,
  Search,
  Filter,
  ShieldCheck,
  Download,
  Eye,
  Building2,
  Clock,
  Activity,
  RefreshCw,
  X,
  Database,
  Calendar,
  Copy,
  Check,
  AlertCircle,
  RotateCcw,
  Layers,
  Globe,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  oldData?: any;
  newData?: any;
  createdAt: string;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
  } | null;
  organization?: {
    id: string;
    name: string;
  } | null;
}

interface AuditSummary {
  totalAll: number;
  last24hCount: number;
  latestEvent: {
    action: string;
    entityType: string;
    createdAt: string;
  } | null;
}

type PeriodPreset = 'all' | 'today' | '7d' | '30d';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filtres & Recherche
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodPreset>('all');

  // Pagination serveur
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Métadonnées & KPIs dynamiques
  const [summary, setSummary] = useState<AuditSummary>({
    totalAll: 0,
    last24hCount: 0,
    latestEvent: null,
  });
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableEntities, setAvailableEntities] = useState<string[]>([]);

  // Inspection JSON
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  // Debounce de la recherche (300 ms) et remise à page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const computeDateRange = (period: PeriodPreset): { dateFrom?: string; dateTo?: string } => {
    if (period === 'all') return {};
    const now = new Date();
    if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      return { dateFrom: start.toISOString(), dateTo: now.toISOString() };
    }
    const days = period === '7d' ? 7 : 30;
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    return { dateFrom: from.toISOString(), dateTo: now.toISOString() };
  };

  const buildQueryParams = useCallback(
    (targetPage: number, targetLimit: number) => {
      const params = new URLSearchParams();
      params.set('page', String(targetPage));
      params.set('limit', String(targetLimit));
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (actionFilter && actionFilter !== 'all') params.set('action', actionFilter);
      if (entityFilter && entityFilter !== 'all') params.set('entityType', entityFilter);
      const { dateFrom, dateTo } = computeDateRange(periodFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return params.toString();
    },
    [debouncedSearch, actionFilter, entityFilter, periodFilter]
  );

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = buildQueryParams(page, pageSize);
      const res: any = await api.get(`/admin/audit-logs?${query}`);

      if (res && Array.isArray(res.data)) {
        setLogs(res.data);
        setTotalItems(Number(res.meta?.total ?? res.data.length));
        setTotalPages(Math.max(1, Number(res.meta?.totalPages ?? 1)));
        if (res.summary) {
          setSummary(res.summary);
        }
        if (res.filters) {
          setAvailableActions(Array.isArray(res.filters.actions) ? res.filters.actions : []);
          setAvailableEntities(Array.isArray(res.filters.entityTypes) ? res.filters.entityTypes : []);
        }
      } else if (Array.isArray(res)) {
        setLogs(res);
        setTotalItems(res.length);
        setTotalPages(1);
      } else {
        setLogs([]);
        setTotalItems(0);
        setTotalPages(1);
      }
    } catch (err: any) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger les journaux d'audit. Vérifiez vos privilèges SuperAdmin."
      );
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, page, pageSize]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleActionFilterChange = (val: string) => {
    setActionFilter(val);
    setPage(1);
  };

  const handleEntityFilterChange = (val: string) => {
    setEntityFilter(val);
    setPage(1);
  };

  const handlePeriodFilterChange = (val: PeriodPreset) => {
    setPeriodFilter(val);
    setPage(1);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActionFilter('all');
    setEntityFilter('all');
    setPeriodFilter('all');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    actionFilter !== 'all' ||
    entityFilter !== 'all' ||
    periodFilter !== 'all';

  const getActionBadgeColor = (action: string) => {
    const upper = (action || '').toUpperCase();
    if (upper.includes('CREATE') || upper.includes('REGISTER') || upper.includes('VISIT')) {
      return { bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
    }
    if (upper.includes('VALIDATE') || upper.includes('SUCCESS') || upper.includes('APPROVED') || upper.includes('LOGIN')) {
      return { bg: '#ecfdf5', color: '#013E37', border: '#a7f3d0' };
    }
    if (upper.includes('UPDATE') || upper.includes('EDIT') || upper.includes('SAVED') || upper.includes('INITIATED')) {
      return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    }
    if (upper.includes('DELETE') || upper.includes('REMOVE') || upper.includes('REJECT') || upper.includes('FAIL') || upper.includes('SUSPEND')) {
      return { bg: '#fef2f2', color: '#dc2626', border: '#fecaca' };
    }
    return { bg: '#f8fafc', color: '#475569', border: '#cbd5e1' };
  };

  const formatRoleLabel = (role?: string) => {
    switch ((role || '').toLowerCase()) {
      case 'super_admin':
        return 'SuperAdmin';
      case 'owner':
        return 'Propriétaire';
      case 'admin':
        return 'Administrateur';
      case 'manager':
        return 'Gérant';
      case 'accountant':
        return 'Comptable';
      case 'technician':
        return 'Technicien';
      case 'tenant':
        return 'Locataire';
      default:
        return role || 'Système';
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const exportCSV = async () => {
    setExporting(true);
    try {
      // Exporter jusqu'à 100 événements correspondant aux filtres actifs
      const query = buildQueryParams(1, 100);
      const res: any = await api.get(`/admin/audit-logs?${query}`);
      const rowsToExport: AuditLogItem[] = Array.isArray(res?.data) ? res.data : logs;

      const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const headers = ['ID', 'Horodatage', 'Action', 'Entité', 'ID Cible', 'Utilisateur', 'Rôle', 'Organisation', 'Adresse IP'].join(';');
      const rows = rowsToExport
        .map((l) =>
          [
            escapeCsv(l.id),
            escapeCsv(l.createdAt),
            escapeCsv(l.action),
            escapeCsv(l.entityType),
            escapeCsv(l.entityId || 'Global'),
            escapeCsv(l.user?.email || 'Système'),
            escapeCsv(l.user?.role || 'system'),
            escapeCsv(l.organization?.name || 'Globale'),
            escapeCsv(l.ipAddress || 'N/A'),
          ].join(';')
        )
        .join('\n');

      const blob = new Blob(['\uFEFF' + headers + '\n' + rows], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `piste_audit_naforo_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Fallback sur la page courante si l'appel échoue
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPayload = () => {
    if (!selectedLog) return;
    const content = JSON.stringify(
      {
        id: selectedLog.id,
        action: selectedLog.action,
        entityType: selectedLog.entityType,
        entityId: selectedLog.entityId,
        createdAt: selectedLog.createdAt,
        ipAddress: selectedLog.ipAddress,
        oldData: selectedLog.oldData ?? null,
        newData: selectedLog.newData ?? null,
      },
      null,
      2
    );
    navigator.clipboard.writeText(content).then(() => {
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 2000);
    });
  };

  return (
    <Layout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', maxWidth: 1380, margin: '0 auto', width: '100%' }}>

        {/* HEADER & ACTIONS (Sticky) */}
        <div
          className="page-sticky-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              padding: '4px 12px',
              borderRadius: 50,
              fontSize: '0.72rem',
              fontWeight: 800,
              color: '#013E37',
              marginBottom: 6,
            }}>
              <History size={13} color="#013E37" /> PISTE D&apos;AUDIT SYSTÈME &amp; TRAÇABILITÉ
            </div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
              Journaux d&apos;Audit &amp; Sécurité
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.875rem', margin: '4px 0 0 0' }}>
              Traçabilité en temps réel de toutes les actions administrateurs, bailleurs, passerelles et utilisateurs.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="btn btn-secondary"
              style={{ padding: '9px 16px', fontSize: '0.825rem', fontWeight: 700, gap: 7 }}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              Actualiser
            </button>

            <button
              type="button"
              onClick={exportCSV}
              disabled={exporting || totalItems === 0}
              className="btn btn-primary"
              style={{ padding: '9px 18px', fontSize: '0.825rem', fontWeight: 700, gap: 7 }}
            >
              <Download size={15} />
              {exporting ? 'Export...' : 'Exporter CSV'}
            </button>
          </div>
        </div>

        {/* ERROR BANNER */}
        {error && (
          <div style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 12,
            padding: '14px 18px',
            color: '#b91c1c',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: '0.875rem',
            fontWeight: 600,
          }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* METRICS SUMMARY ROW */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span>Total Enregistrés</span>
              <Activity size={17} color="var(--primary)" />
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', marginTop: 8 }}>
              {(summary.totalAll || totalItems).toLocaleString('fr-FR')}
            </div>
            <span style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 600 }}>
              {hasActiveFilters
                ? `${totalItems.toLocaleString('fr-FR')} correspondant aux filtres`
                : '● Traçabilité 100 % active'}
            </span>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span>Activité (24h)</span>
              <Layers size={17} color="#0284c7" />
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', marginTop: 8 }}>
              {summary.last24hCount.toLocaleString('fr-FR')}
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>
              Événements sur les dernières 24 heures
            </span>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span>Dernière Activité</span>
              <Clock size={17} color="#16a34a" />
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: 10 }}>
              {summary.latestEvent ? formatTimestamp(summary.latestEvent.createdAt) : 'Aucune activité'}
            </div>
            <span style={{
              fontSize: '0.75rem',
              color: '#475569',
              fontWeight: 600,
              display: 'block',
              marginTop: 4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {summary.latestEvent ? `${summary.latestEvent.action} (${summary.latestEvent.entityType})` : 'En attente d’événements'}
            </span>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span>Intégrité Sécurité</span>
              <ShieldCheck size={17} color="#013E37" />
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginTop: 10 }}>
              Journal Immuable
            </div>
            <span style={{ fontSize: '0.75rem', color: '#013E37', fontWeight: 600 }}>
              Horodaté serveur • Lecture seule
            </span>
          </div>
        </div>

        {/* SEARCH & FILTERS BAR */}
        <div className="card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flex: '1 1 280px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: 10,
            padding: '9px 14px',
          }}>
            <Search size={17} color="#64748b" />
            <input
              type="text"
              placeholder="Rechercher par utilisateur, email, organisation, action, cible, IP..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '0.85rem', color: '#0f172a', fontWeight: 500 }}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', display: 'flex', padding: 0 }}
                aria-label="Effacer la recherche"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Filter size={15} color="#64748b" />
              <select
                value={actionFilter}
                onChange={(e) => handleActionFilterChange(e.target.value)}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 9,
                  padding: '8px 12px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#0f172a',
                  outline: 'none',
                  cursor: 'pointer',
                  maxWidth: 220,
                }}
              >
                <option value="all">Toutes les actions ({availableActions.length})</option>
                {availableActions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={entityFilter}
              onChange={(e) => handleEntityFilterChange(e.target.value)}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 9,
                padding: '8px 12px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: '#0f172a',
                outline: 'none',
                cursor: 'pointer',
                maxWidth: 200,
              }}
            >
              <option value="all">Toutes les entités ({availableEntities.length})</option>
              {availableEntities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={15} color="#64748b" />
              <select
                value={periodFilter}
                onChange={(e) => handlePeriodFilterChange(e.target.value as PeriodPreset)}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 9,
                  padding: '8px 12px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#0f172a',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="all">Toute période</option>
                <option value="today">Aujourd&apos;hui</option>
                <option value="7d">7 derniers jours</option>
                <option value="30d">30 derniers jours</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  borderRadius: 9,
                  padding: '8px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <RotateCcw size={13} /> Réinitialiser
              </button>
            )}
          </div>
        </div>

        {/* LOGS DATA TABLE + SERVER PAGINATION */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem', minWidth: 860 }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '14px 20px' }}>Horodatage</th>
                  <th style={{ padding: '14px 20px' }}>Utilisateur / Acteur</th>
                  <th style={{ padding: '14px 20px' }}>Action &amp; Entité Cible</th>
                  <th style={{ padding: '14px 20px' }}>Organisation / Agence</th>
                  <th style={{ padding: '14px 20px' }}>Adresse IP</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right' }}>Inspection</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={`skeleton-${idx}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td colSpan={6} style={{ padding: '18px 20px' }}>
                        <div style={{
                          height: 18,
                          borderRadius: 6,
                          backgroundColor: '#f1f5f9',
                          width: `${70 + (idx % 3) * 10}%`,
                        }} />
                      </td>
                    </tr>
                  ))
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
                      <div style={{ fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                        Aucun journal d&apos;audit trouvé
                      </div>
                      <div style={{ fontSize: '0.8rem' }}>
                        {hasActiveFilters
                          ? 'Essayez d’élargir la période ou de réinitialiser vos filtres de recherche.'
                          : 'Les actions réalisées sur la plateforme apparaîtront ici automatiquement.'}
                      </div>
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const badge = getActionBadgeColor(log.action);
                    const initials = log.user
                      ? `${log.user.firstName?.[0] || ''}${log.user.lastName?.[0] || ''}`.toUpperCase() || 'U'
                      : 'SY';

                    return (
                      <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background-color 0.15s' }}>
                        <td style={{ padding: '14px 20px', color: '#0f172a', fontWeight: 600, whiteSpace: 'nowrap', fontSize: '0.8125rem' }}>
                          {formatTimestamp(log.createdAt)}
                        </td>

                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              backgroundColor: log.user ? '#ecfdf5' : '#f1f5f9',
                              border: `1px solid ${log.user ? '#a7f3d0' : '#cbd5e1'}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              color: log.user ? '#013E37' : '#475569',
                              fontSize: '0.75rem',
                              flexShrink: 0,
                            }}>
                              {initials}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.84rem' }}>
                                {log.user ? `${log.user.firstName} ${log.user.lastName}` : 'Système / Visiteur Public'}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                {log.user?.email || 'system@naforo.company'} •{' '}
                                <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
                                  {formatRoleLabel(log.user?.role)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: 999,
                              width: 'fit-content',
                              letterSpacing: '0.02em',
                            }}>
                              {log.action}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 500 }}>
                              Cible : <strong style={{ color: '#334155' }}>{log.entityType}</strong>{' '}
                              {log.entityId ? `(${log.entityId.length > 18 ? `${log.entityId.slice(0, 18)}…` : log.entityId})` : '(Global)'}
                            </span>
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px', color: '#334155', fontWeight: 600, fontSize: '0.82rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Building2 size={14} color="#64748b" />
                            <span>{log.organization?.name || 'Plateforme Globale'}</span>
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px', color: '#475569', fontFamily: 'monospace', fontWeight: 600, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <Globe size={13} color="#94a3b8" />
                            {log.ipAddress || '—'}
                          </span>
                        </td>

                        <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLog(log);
                              setCopiedJson(false);
                            }}
                            style={{
                              backgroundColor: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: 'var(--primary)',
                              padding: '6px 12px',
                              borderRadius: 8,
                              fontSize: '0.775rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <Eye size={14} /> Détails JSON
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION SERVEUR */}
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>

        {/* JSON INSPECTOR MODAL */}
        {selectedLog && (
          <div
            onClick={() => setSelectedLog(null)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(4px)',
              zIndex: 1000,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 740,
                padding: 26,
                boxShadow: '0 25px 60px rgba(0,0,0,0.25)',
                maxHeight: '90vh',
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 14, marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Database size={20} color="var(--primary)" />
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                      Inspection du Journal d&apos;Audit
                    </h3>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontFamily: 'monospace' }}>
                      ID : {selectedLog.id}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: 4 }}
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{
                  backgroundColor: '#f8fafc',
                  padding: 14,
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 10,
                  fontSize: '0.82rem',
                }}>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700 }}>ACTION</div>
                    <div style={{ fontWeight: 800, color: '#0f172a' }}>{selectedLog.action}</div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700 }}>HORODATAGE</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{formatTimestamp(selectedLog.createdAt)}</div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700 }}>ACTEUR</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      {selectedLog.user?.email || 'Système'} ({formatRoleLabel(selectedLog.user?.role)})
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700 }}>ENTITÉ &amp; IP</div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>
                      {selectedLog.entityType} • {selectedLog.ipAddress || '—'}
                    </div>
                  </div>
                  {selectedLog.userAgent && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700 }}>USER AGENT</div>
                      <div style={{ color: '#475569', fontSize: '0.76rem', wordBreak: 'break-all' }}>
                        {selectedLog.userAgent}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a' }}>
                      Données enregistrées (Avant / Après)
                    </label>
                    <button
                      type="button"
                      onClick={handleCopyPayload}
                      style={{
                        backgroundColor: copiedJson ? '#ecfdf5' : '#f8fafc',
                        border: `1px solid ${copiedJson ? '#a7f3d0' : '#cbd5e1'}`,
                        color: copiedJson ? '#047857' : '#334155',
                        padding: '5px 10px',
                        borderRadius: 7,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                      {copiedJson ? 'Copié !' : 'Copier le JSON'}
                    </button>
                  </div>

                  <pre style={{
                    backgroundColor: '#0f172a',
                    color: '#7dd3fc',
                    padding: 16,
                    borderRadius: 12,
                    fontSize: '0.78rem',
                    overflowX: 'auto',
                    fontFamily: 'monospace',
                    lineHeight: 1.55,
                    maxHeight: 360,
                    margin: 0,
                  }}>
                    {JSON.stringify(
                      {
                        oldData: selectedLog.oldData ?? null,
                        newData: selectedLog.newData ?? null,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedLog(null)}
                    className="btn btn-primary"
                    style={{ padding: '9px 22px', fontSize: '0.85rem', fontWeight: 700 }}
                  >
                    Fermer l&apos;inspection
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
