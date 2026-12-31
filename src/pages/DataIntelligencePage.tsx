import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PortalShell, RequireRole } from '../components/PortalShell';
import {
  autoDetectColumnMapping,
  CANONICAL_FIELD_LABELS,
  computeIntelligenceReport,
  DEFAULT_CLEANING_CONFIG,
  exportCleanedDatasetCsv,
  exportCleaningLogCsv,
  exportExecutiveSummaryMarkdown,
  parseCsvText,
  profileAndCleanDataset,
  validateUploadedFileMeta,
  type AnalyticsFilters,
  type CanonicalField,
  type CleaningConfig,
  type ColumnMapping,
  type DuplicatePolicy,
} from '../domain/intelligenceEngine';
import {
  generateEdgeCaseFixtureCsv,
  generateThreeMonthPilotCsv,
} from '../domain/intelligenceSamples';

const INTELLIGENCE_ADMIN_NAV = [
  { to: '/admin', label: 'Command Centre' },
  { to: '/admin/intelligence', label: 'Data Intelligence' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/restaurants', label: 'Restaurants' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/support', label: 'Support Queue' },
  { to: '/admin/refunds', label: 'Refunds' },
  { to: '/admin/settings', label: 'Platform Settings' },
  { to: '/admin/audit', label: 'Audit Trail' },
];

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DataIntelligencePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'insights' | 'profiling' | 'upload'>('upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, string>>>([]);
  const [malformedRows, setMalformedRows] = useState<number[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    order_id: null,
    city: null,
    restaurant_name: null,
    order_time: null,
    delivered_at: null,
    promised_delivery_at: null,
    rating: null,
    order_status: null,
  });
  const [config, setConfig] = useState<CleaningConfig>(DEFAULT_CLEANING_CONFIG);
  const [filters, setFilters] = useState<AnalyticsFilters>({
    startDate: null,
    endDate: null,
    city: 'ALL',
    restaurant: 'ALL',
    includeNonCompletedInHourly: true,
  });

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logFilter, setLogFilter] = useState<'ALL' | 'FLAGGED' | 'EXCLUDED' | 'UNRESOLVED'>('ALL');
  const [aiBrief, setAiBrief] = useState<{ text: string; source: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadCsvContent = (name: string, text: string, bytes: number) => {
    setIsProcessing(true);
    setUploadError(null);
    setAiBrief(null);

    const parsed = parseCsvText(text);
    if (!parsed.ok) {
      setUploadError(parsed.error || 'Could not parse CSV file.');
      setIsProcessing(false);
      return;
    }

    const detected = autoDetectColumnMapping(parsed.headers);
    setFileName(name);
    setFileSizeBytes(bytes);
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);
    setMalformedRows(parsed.malformedRowNumbers);
    setMapping(detected);
    setFilters({
      startDate: null,
      endDate: null,
      city: 'ALL',
      restaurant: 'ALL',
      includeNonCompletedInHourly: true,
    });
    setActiveTab('insights');
    setIsProcessing(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const validation = validateUploadedFileMeta({
      name: file.name,
      size: file.size,
      type: file.type,
    });
    if (!validation.ok) {
      setUploadError(validation.message || 'Invalid file.');
      e.target.value = '';
      return;
    }

    setIsProcessing(true);
    try {
      const text = await file.text();
      loadCsvContent(file.name, text, file.size);
    } catch {
      setUploadError('Unable to read uploaded file in browser memory.');
      setIsProcessing(false);
    }
    e.target.value = '';
  };

  const handleLoadSample = (kind: '3month' | 'edge') => {
    const csv = kind === '3month' ? generateThreeMonthPilotCsv() : generateEdgeCaseFixtureCsv();
    const label =
      kind === '3month'
        ? 'foodflow_3month_pilot_orders.csv (Generated Sample)'
        : 'foodflow_edge_cases_fixture.csv (QA Fixture)';
    loadCsvContent(label, csv, csv.length);
  };

  const handleClearDataset = () => {
    setFileName(null);
    setFileSizeBytes(0);
    setHeaders([]);
    setRawRows([]);
    setMalformedRows([]);
    setUploadError(null);
    setAiBrief(null);
    setActiveTab('upload');
  };

  const hasRequiredMappings = Boolean(
    mapping.order_id && mapping.city && mapping.restaurant_name && mapping.order_time,
  );

  const cleaning = useMemo(() => {
    if (rawRows.length === 0) return null;
    return profileAndCleanDataset({ rows: rawRows, mapping, config });
  }, [rawRows, mapping, config]);

  const report = useMemo(() => {
    if (!cleaning) return null;
    return computeIntelligenceReport(cleaning, filters, config);
  }, [cleaning, filters, config]);

  const visibleLog = useMemo(() => {
    if (!cleaning) return [];
    const base =
      logFilter === 'ALL'
        ? cleaning.cleaningLog
        : cleaning.cleaningLog.filter((l) => l.outcome === logFilter);
    return base.slice(0, 120);
  }, [cleaning, logFilter]);

  const generateAiBrief = async () => {
    if (!cleaning || !report) return;
    setAiLoading(true);
    try {
      const resp = await fetch('/api/ai/intelligence-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timezone: config.timezone,
          rawRows: cleaning.profile.totalRows,
          eligibleOrders: report.filteredEligibleCount,
          topCityName: report.questionA.topCity?.city ?? null,
          topCityAvgMin: report.questionA.topCity?.avgMinutes ?? null,
          topCitySampleCount: report.questionA.topCity?.validDeliveries ?? 0,
          peakHourLabel: report.questionB.peakHours[0]?.label ?? null,
          peakHourCount: report.questionB.peakHours[0]?.orderCount ?? 0,
          lateRatePercent: report.questionC.lateRatePercent,
          topRestaurants: report.questionD.topThree.map((r) => ({
            name: r.restaurant,
            avgRating: r.avgRating ?? 0,
            eligibleOrders: r.eligibleOrders,
          })),
        }),
      });
      const data = await resp.json();
      setAiBrief({ text: data.brief, source: data.source || 'deterministic_fallback' });
    } catch {
      setAiBrief({
        text: 'Unable to reach summary endpoint. All metrics above are computed deterministically.',
        source: 'deterministic_fallback',
      });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <RequireRole allowedRoles={['admin', 'restaurant']}>
      <PortalShell
        title="Data Intelligence"
        subtitle="3-month delivery & quality audit"
        navItems={INTELLIGENCE_ADMIN_NAV}
      >
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              FoodFlow Data Intelligence Engine
            </h1>
            <p className="text-sm text-stone-600 mt-1">
              Upload order logs, profile data quality without silent deletions, apply reproducible cleaning rules, and answer operational questions A–E.
            </p>
          </div>
          {cleaning && report && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'foodflow_cleaned_orders.csv',
                    exportCleanedDatasetCsv(cleaning.eligibleRecords),
                    'text/csv;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cleaned CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'foodflow_cleaning_audit_log.csv',
                    exportCleaningLogCsv(cleaning.cleaningLog),
                    'text/csv;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Flagged / Log CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'foodflow_intelligence_summary.md',
                    exportExecutiveSummaryMarkdown(cleaning, report, config),
                    'text/markdown;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Summary Report</span>
              </button>
            </div>
          )}
        </div>

        {/* Privacy & Retention Status Line */}
        <div className="bg-white border border-stone-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
            <span>
              In-memory browser processing only: uploaded CSVs stay private on your device, formulas are neutralized on export, and raw rows are never sent to AI models.
            </span>
          </div>
          {fileName && (
            <button
              type="button"
              onClick={handleClearDataset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear dataset</span>
            </button>
          )}
        </div>

        {uploadError && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">File validation error</p>
              <p className="text-xs mt-0.5">{uploadError}</p>
            </div>
          </div>
        )}

        {/* Section Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-xl w-fit" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'upload'}
            onClick={() => setActiveTab('upload')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'upload' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            1. Upload, Mapping &amp; Rules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profiling'}
            disabled={!cleaning}
            onClick={() => setActiveTab('profiling')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-40 ${
              activeTab === 'profiling' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            2. Data Quality &amp; Cleaning Log
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'insights'}
            disabled={!cleaning || !hasRequiredMappings}
            onClick={() => setActiveTab('insights')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-40 ${
              activeTab === 'insights' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            3. Business Insights (A–E)
          </button>
        </div>

        {/* Loading state */}
        {isProcessing && (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-600">
            Parsing CSV and profiling timestamps...
          </div>
        )}

        {/* TAB 1: UPLOAD, COLUMN MAPPING & CLEANING RULES */}
        {activeTab === 'upload' && !isProcessing && (
          <div className="space-y-6">
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">Upload order records (CSV)</h2>
                  <p className="text-xs text-stone-600 mt-1">
                    Supports UTF-8 CSV files up to 5 MB and 50,000 rows. XLSX requires exporting to CSV (future upgrade path: sandboxed SheetJS worker).
                  </p>
                </div>
                {fileName && (
                  <p className="text-xs font-mono text-stone-600">
                    Loaded: {fileName} · {rawRows.length.toLocaleString()} rows · {(fileSizeBytes / 1024).toFixed(1)} KB
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <label className="md:col-span-6 flex items-center justify-center gap-3 border border-dashed border-stone-300 hover:border-[#E85D2A] rounded-xl p-6 cursor-pointer bg-stone-50/70 transition-colors">
                  <Upload className="w-5 h-5 text-[#E85D2A]" aria-hidden="true" />
                  <div className="text-left">
                    <span className="block text-sm font-semibold text-stone-900">
                      Choose CSV file from computer
                    </span>
                    <span className="block text-xs text-stone-500">
                      Column names auto-detected and editable below
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls,text/csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <div className="md:col-span-6 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleLoadSample('3month')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    <span>Load 3-Month Pilot Sample Dataset (~210 rows)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadSample('edge')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-xl hover:bg-stone-50 transition-colors"
                  >
                    <span>Load Edge-Case Verification Dataset (ties, duplicates, anomalies)</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Configurable Column Mapping + Pipeline Settings */}
            {headers.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-stone-900">Configurable column mapping</h2>
                    <button
                      type="button"
                      onClick={() => setMapping(autoDetectColumnMapping(headers))}
                      className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Auto-detect</span>
                    </button>
                  </div>

                  {!hasRequiredMappings && (
                    <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      Map all required fields (Order ID, City, Restaurant, and Order Placed Time) to compute insights.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {(Object.keys(CANONICAL_FIELD_LABELS) as CanonicalField[]).map((field) => {
                      const meta = CANONICAL_FIELD_LABELS[field];
                      return (
                        <div key={field}>
                          <label
                            htmlFor={`map-${field}`}
                            className="block text-xs font-semibold text-stone-800 mb-1"
                          >
                            {meta.label} {meta.required ? '*' : ''}
                          </label>
                          <select
                            id={`map-${field}`}
                            value={mapping[field] || ''}
                            onChange={(e) =>
                              setMapping((prev) => ({
                                ...prev,
                                [field]: e.target.value || null,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                          >
                            <option value="">-- Not mapped --</option>
                            {headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                  <h2 className="text-base font-bold text-stone-900">Timezone &amp; cleaning rules</h2>

                  <div>
                    <label htmlFor="cfg-tz" className="block text-xs font-medium text-stone-700 mb-1">
                      Dataset local timezone
                    </label>
                    <select
                      id="cfg-tz"
                      value={config.timezone}
                      onChange={(e) => setConfig((p) => ({ ...p, timezone: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-dup" className="block text-xs font-medium text-stone-700 mb-1">
                      Duplicate order_id resolution rule
                    </label>
                    <select
                      id="cfg-dup"
                      value={config.duplicatePolicy}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, duplicatePolicy: e.target.value as DuplicatePolicy }))
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="KEEP_LATEST_COMPLETED">Keep completed / latest row</option>
                      <option value="KEEP_FIRST">Keep first occurrence</option>
                      <option value="EXCLUDE_ALL_DUPLICATES">Exclude all duplicate IDs</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="cfg-rmin" className="block text-xs font-medium text-stone-700 mb-1">
                        Rating min
                      </label>
                      <input
                        id="cfg-rmin"
                        type="number"
                        value={config.ratingMin}
                        onChange={(e) => setConfig((p) => ({ ...p, ratingMin: Number(e.target.value) }))}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="cfg-rmax" className="block text-xs font-medium text-stone-700 mb-1">
                        Rating max
                      </label>
                      <input
                        id="cfg-rmax"
                        type="number"
                        value={config.ratingMax}
                        onChange={(e) => setConfig((p) => ({ ...p, ratingMax: Number(e.target.value) }))}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="cfg-cap" className="block text-xs font-medium text-stone-700 mb-1">
                        Max dur (m)
                      </label>
                      <input
                        id="cfg-cap"
                        type="number"
                        min={30}
                        max={720}
                        value={config.maxPlausibleDeliveryMinutes}
                        onChange={(e) =>
                          setConfig((p) => ({
                            ...p,
                            maxPlausibleDeliveryMinutes: Math.max(30, Number(e.target.value)),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cfg-sla" className="block text-xs font-medium text-stone-700 mb-1">
                      Approved fallback SLA (minutes, optional)
                    </label>
                    <input
                      id="cfg-sla"
                      type="number"
                      min={10}
                      max={180}
                      placeholder="Leave blank if none approved"
                      value={config.approvedSlaMinutes ?? ''}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          approvedSlaMinutes: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                    />
                    <p className="text-[11px] text-stone-500 mt-1">
                      Used only when promised_delivery_at is missing AND an approved operational SLA exists.
                    </p>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: STEP 1 DATA PROFILING & STEP 2 CLEANING AUDIT LOG */}
        {activeTab === 'profiling' && cleaning && (
          <div className="space-y-6">
            {/* Cleaning Summary KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-stone-200 rounded-xl p-4">
                <p className="text-xs text-stone-500">Raw CSV rows</p>
                <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                  {cleaning.summary.rawRowCount}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-4">
                <p className="text-xs text-stone-500">Distinct order IDs</p>
                <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                  {cleaning.profile.distinctOrderIds}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-4">
                <p className="text-xs text-stone-500">Retained (eligible)</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
                  {cleaning.summary.retainedCount}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-4">
                <p className="text-xs text-stone-500">Flagged anomalies</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#D94E1F] mt-1">
                  {cleaning.summary.flaggedCount}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-4">
                <p className="text-xs text-stone-500">Excluded / Unresolved</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
                  {cleaning.summary.excludedCount} / {cleaning.summary.unresolvedCount}
                </p>
              </div>
            </div>

            {/* Date Coverage & Anomaly Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-bold text-stone-900">Step 1 · Pre-cleaning quality profile</h2>
                <p className="text-xs text-stone-700 leading-relaxed">
                  {cleaning.profile.dateCoverage.coverageNote}
                </p>
                {malformedRows.length > 0 && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    {malformedRows.length} row(s) had mismatched column counts (rows: {malformedRows.slice(0, 8).join(', ')}).
                  </p>
                )}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-stone-100">
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Duplicate extra rows</dt>
                    <dd className="font-mono font-semibold">{cleaning.profile.totalDuplicateExtraRows}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Composite dup groups</dt>
                    <dd className="font-mono font-semibold">{cleaning.profile.potentialCompositeDuplicateGroups}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Negative durations</dt>
                    <dd className="font-mono font-semibold text-red-700">{cleaning.profile.negativeDurationCount}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Extreme durations (&gt;{config.maxPlausibleDeliveryMinutes}m)</dt>
                    <dd className="font-mono font-semibold">{cleaning.profile.extremeDurationCount}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Invalid timestamps</dt>
                    <dd className="font-mono font-semibold">
                      {cleaning.profile.invalidOrderTimeCount + cleaning.profile.invalidDeliveredAtCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Out-of-scale / bad ratings</dt>
                    <dd className="font-mono font-semibold">
                      {cleaning.profile.outOfRangeRatingCount + cleaning.profile.nonNumericRatingCount}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-bold text-stone-900">Missing values &amp; order statuses</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-stone-800 mb-1.5">Missing by field</p>
                    <ul className="space-y-1">
                      {(Object.keys(cleaning.profile.missingByField) as CanonicalField[]).map((f) => {
                        const m = cleaning.profile.missingByField[f];
                        return (
                          <li key={f} className="flex justify-between">
                            <span className="text-stone-600">{CANONICAL_FIELD_LABELS[f].label}</span>
                            <span className="font-mono tabular-nums">
                              {m.missingCount} ({m.missingRatePercent}%)
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-stone-800 mb-1.5">Order status frequencies</p>
                    <ul className="space-y-1">
                      {cleaning.profile.statusFrequencies.map((st) => (
                        <li key={st.rawStatus} className="flex justify-between gap-2">
                          <span className="text-stone-600 truncate">
                            {st.rawStatus} <span className="text-stone-400">({st.normalized})</span>
                          </span>
                          <span className="font-mono tabular-nums font-semibold">{st.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            </div>

            {/* Record-Level Cleaning Audit Log */}
            <section className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-stone-900">
                  Step 2 · Record-level cleaning log ({cleaning.cleaningLog.length} entries)
                </h2>
                <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                  {(['ALL', 'FLAGGED', 'EXCLUDED', 'UNRESOLVED'] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setLogFilter(o)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                        logFilter === o ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              {visibleLog.length === 0 ? (
                <p className="p-6 text-sm text-stone-500">No cleaning anomalies matched this filter.</p>
              ) : (
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4">Row</th>
                        <th className="py-2.5 px-4">Order ID</th>
                        <th className="py-2.5 px-4">Rule</th>
                        <th className="py-2.5 px-4">Outcome</th>
                        <th className="py-2.5 px-4">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {visibleLog.map((entry, idx) => (
                        <tr key={`${entry.rowNumber}-${entry.rule}-${idx}`}>
                          <td className="py-2 px-4 font-mono tabular-nums">{entry.rowNumber}</td>
                          <td className="py-2 px-4 font-mono">{entry.orderId}</td>
                          <td className="py-2 px-4 font-mono text-stone-700">{entry.rule}</td>
                          <td className="py-2 px-4 font-semibold">{entry.outcome}</td>
                          <td className="py-2 px-4 text-stone-600">{entry.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: BUSINESS INSIGHTS (QUESTIONS A–E) */}
        {activeTab === 'insights' && cleaning && report && (
          <div className="space-y-6">
            {/* Interactive Filter Toolbar */}
            <section className="bg-white border border-stone-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="flt-start" className="block text-xs font-medium text-stone-700 mb-1">
                  Start date
                </label>
                <input
                  id="flt-start"
                  type="date"
                  value={filters.startDate || ''}
                  onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value || null }))}
                  className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="flt-end" className="block text-xs font-medium text-stone-700 mb-1">
                  End date
                </label>
                <input
                  id="flt-end"
                  type="date"
                  value={filters.endDate || ''}
                  onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value || null }))}
                  className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="flt-city" className="block text-xs font-medium text-stone-700 mb-1">
                  City
                </label>
                <select
                  id="flt-city"
                  value={filters.city}
                  onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="ALL">All cities ({report.availableCities.length})</option>
                  {report.availableCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="flt-rest" className="block text-xs font-medium text-stone-700 mb-1">
                  Restaurant
                </label>
                <select
                  id="flt-rest"
                  value={filters.restaurant}
                  onChange={(e) => setFilters((p) => ({ ...p, restaurant: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="ALL">All restaurants ({report.availableRestaurants.length})</option>
                  {report.availableRestaurants.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    startDate: null,
                    endDate: null,
                    city: 'ALL',
                    restaurant: 'ALL',
                    includeNonCompletedInHourly: true,
                  })
                }
                className="px-3 py-2 text-xs font-semibold text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Reset filters ({report.filteredEligibleCount} orders)
              </button>
            </section>

            {/* Executive Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <p className="text-xs text-stone-500">Question A · Slowest city (avg)</p>
                <p className="text-xl font-bold text-stone-900 mt-1">
                  {report.questionA.topCity ? report.questionA.topCity.city : 'N/A'}
                </p>
                <p className="text-xs font-mono tabular-nums text-[#D94E1F] mt-0.5">
                  {report.questionA.topCity
                    ? `${report.questionA.topCity.avgMinutes} min (n=${report.questionA.topCity.validDeliveries})`
                    : 'No valid durations'}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <p className="text-xs text-stone-500">Question B · Peak order hour</p>
                <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
                  {report.questionB.peakHours.length > 0
                    ? report.questionB.peakHours.map((h) => h.label).join(', ')
                    : 'N/A'}
                </p>
                <p className="text-xs font-mono tabular-nums text-stone-600 mt-0.5">
                  {report.questionB.peakHours[0]
                    ? `${report.questionB.peakHours[0].orderCount} orders (${report.questionB.peakHours[0].percentOfEligible}%)`
                    : '0 orders'}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <p className="text-xs text-stone-500">Question C · Late deliveries</p>
                <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
                  {report.questionC.determinable && report.questionC.lateRatePercent !== null
                    ? `${report.questionC.lateRatePercent}%`
                    : 'Undetermined'}
                </p>
                <p className="text-xs font-mono tabular-nums text-stone-600 mt-0.5">
                  {report.questionC.determinable
                    ? `${report.questionC.lateCount} / ${report.questionC.deliveriesWithDeadline} with deadline`
                    : 'Missing deadlines / SLA'}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <p className="text-xs text-stone-500">Question D · Top rated (&ge;10 orders)</p>
                <p className="text-lg font-bold text-stone-900 mt-1 truncate">
                  {report.questionD.topThree[0]?.restaurant || 'None qualify'}
                </p>
                <p className="text-xs font-mono tabular-nums text-[#15803D] mt-0.5">
                  {report.questionD.topThree[0]?.avgRating
                    ? `${report.questionD.topThree[0].avgRating.toFixed(2)} ★ (${report.questionD.topThree[0].validRatings} rated)`
                    : 'Requires >=10 orders'}
                </p>
              </div>
            </div>

            {/* QUESTION A: CITY DELIVERY TIME */}
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#E85D2A]" aria-hidden="true" />
                    <span>Question A · Average &amp; median delivery duration by city (after cleaning)</span>
                  </h2>
                  <p className="text-xs text-stone-600 mt-1">{report.questionA.sensitivityNote}</p>
                </div>
              </div>

              {report.questionA.rankings.length === 0 ? (
                <p className="text-sm text-stone-500">No valid completed deliveries match the active filters.</p>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    {report.questionA.rankings.map((c) => {
                      const maxAvg = Math.max(1, ...report.questionA.rankings.map((x) => x.avgMinutes));
                      const pct = Math.min(100, Math.round((c.avgMinutes / maxAvg) * 100));
                      return (
                        <div key={c.city} className="space-y-1">
                          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between text-xs gap-1 sm:gap-4">
                            <span className="font-semibold text-stone-900">
                              {c.city}
                              {c.sampleWarning && (
                                <span className="ml-2 text-amber-800 font-normal">({c.sampleWarning})</span>
                              )}
                            </span>
                            <span className="font-mono tabular-nums text-stone-700 shrink-0">
                              Mean {c.avgMinutes}m · Median {c.medianMinutes}m · n={c.validDeliveries}/{c.completedTotal} (missing/invalid {c.missingOrInvalidRatePercent}%)
                            </span>
                          </div>
                          <div className="h-3 bg-stone-100 rounded-md overflow-hidden">
                            <div
                              className="h-full bg-[#E85D2A] rounded-md transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* QUESTION B: 24-HOUR VOLUME */}
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#E85D2A]" aria-hidden="true" />
                    <span>Question B · 24-hour order volume ({config.timezone})</span>
                  </h2>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Unit: {report.questionB.unitOfAnalysis} (denominator: {report.questionB.totalEligibleOrders})
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={filters.includeNonCompletedInHourly}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, includeNonCompletedInHourly: e.target.checked }))
                    }
                    className="accent-[#E85D2A]"
                  />
                  <span>Include cancelled/pending orders in hourly demand</span>
                </label>
              </div>

              {/* 24-Hour Bar Visualization */}
              <div className="pt-2">
                <div className="h-44 flex items-end gap-1 border-b border-stone-200 pb-1">
                  {report.questionB.hourly.map((pt) => {
                    const maxVal = Math.max(1, ...report.questionB.hourly.map((x) => x.orderCount));
                    const heightPct = pt.orderCount > 0 ? Math.max(4, Math.round((pt.orderCount / maxVal) * 100)) : 0;
                    const isPeak = report.questionB.peakHours.some((pk) => pk.hour === pt.hour);
                    return (
                      <div key={pt.hour} className="flex-1 flex flex-col items-center justify-end h-full group">
                        <div
                          title={`${pt.label}: ${pt.orderCount} orders (${pt.percentOfEligible}%)`}
                          className={`w-full rounded-t transition-all ${
                            isPeak ? 'bg-[#E85D2A]' : 'bg-stone-800/80 hover:bg-stone-900'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-1 pt-1.5 text-[10px] font-mono tabular-nums text-stone-500">
                  {report.questionB.hourly.map((pt) => (
                    <div key={pt.hour} className="flex-1 text-center">
                      {pt.hour % 3 === 0 ? String(pt.hour).padStart(2, '0') : ''}
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto max-h-56 border border-stone-100 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Local Hour</th>
                      <th className="py-2 px-3 text-right">Distinct Orders</th>
                      <th className="py-2 px-3 text-right">% of Eligible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.questionB.hourly.map((pt) => (
                      <tr key={pt.hour}>
                        <td className="py-1.5 px-3 font-mono">{pt.label}</td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {pt.orderCount}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                          {pt.percentOfEligible.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* QUESTION C & D GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* QUESTION C */}
              <section className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-stone-900">
                  Question C · Late-delivery occurrence &amp; severity
                </h2>
                <p className="text-xs text-stone-600 leading-relaxed">{report.questionC.disclosure}</p>

                {!report.questionC.determinable ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
                    Actual lateness rate is intentionally withheld because neither promised delivery timestamps nor an explicitly approved SLA exist for the selected records.
                  </div>
                ) : (
                  <>
                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-stone-100">
                      <div>
                        <dt className="text-stone-500">Late / Total</dt>
                        <dd className="font-mono tabular-nums font-bold text-sm mt-0.5">
                          {report.questionC.lateCount}/{report.questionC.deliveriesWithDeadline}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Late rate</dt>
                        <dd className="font-mono tabular-nums font-bold text-sm text-[#D94E1F] mt-0.5">
                          {report.questionC.lateRatePercent}%
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Avg mins late</dt>
                        <dd className="font-mono tabular-nums font-bold text-sm mt-0.5">
                          {report.questionC.avgMinutesLateAmongLate ?? 0}m
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Median mins late</dt>
                        <dd className="font-mono tabular-nums font-bold text-sm mt-0.5">
                          {report.questionC.medianMinutesLateAmongLate ?? 0}m
                        </dd>
                      </div>
                    </dl>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                          <tr>
                            <th className="py-2 px-3">City</th>
                            <th className="py-2 px-3 text-right">Late / Total</th>
                            <th className="py-2 px-3 text-right">Late %</th>
                            <th className="py-2 px-3 text-right">Avg Late</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {report.questionC.byCity.map((row) => (
                            <tr key={row.group}>
                              <td className="py-2 px-3 font-medium text-stone-900">{row.group}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {row.lateCount}/{row.deliveriesWithDeadline}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                                {row.lateRatePercent}%
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {row.avgMinutesLate !== null ? `${row.avgMinutesLate}m` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>

              {/* QUESTION D */}
              <section className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-stone-900">
                  Question D · Top 3 restaurants (&ge;{report.questionD.minEligibleOrdersRequired} eligible orders)
                </h2>
                <p className="text-xs text-stone-600">{report.questionD.qualificationNotice}</p>

                {report.questionD.topThree.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                        <tr>
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Restaurant</th>
                          <th className="py-2 px-3 text-right">Avg Rating</th>
                          <th className="py-2 px-3 text-right">Rated / Orders</th>
                          <th className="py-2 px-3 text-right">Coverage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {report.questionD.topThree.map((r) => (
                          <tr key={r.restaurant}>
                            <td className="py-2 px-3 font-mono font-bold">{r.rank}</td>
                            <td className="py-2 px-3 font-semibold text-stone-900">{r.restaurant}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#15803D]">
                              {r.avgRating?.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {r.validRatings} / {r.eligibleOrders}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {r.ratingCoveragePercent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500 space-y-0.5">
                  <p className="font-semibold text-stone-700">Explicit tie-breaking rules:</p>
                  {report.questionD.tieBreakingRules.map((rule) => (
                    <p key={rule}>{rule}</p>
                  ))}
                </div>
              </section>
            </div>

            {/* QUESTION E: PRIORITIZED ACTIONS + OPTIONAL AGGREGATE AI BRIEF */}
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-stone-900">
                    Question E · Evidence-based operational recommendations
                  </h2>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Observations, causal hypotheses, and recommended actions are explicitly separated.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={generateAiBrief}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{aiLoading ? 'Generating brief...' : 'Generate AI executive brief'}</span>
                </button>
              </div>

              {aiBrief && (
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 text-xs text-stone-800 leading-relaxed">
                  <p className="font-semibold text-stone-900 mb-1">
                    Anonymized Executive Brief ({aiBrief.source === 'gemini' ? 'Gemini AI' : 'Deterministic summary'})
                  </p>
                  <p>{aiBrief.text}</p>
                </div>
              )}

              <div className="divide-y divide-stone-100">
                {report.questionE.map((rec) => (
                  <article key={rec.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 text-xs">
                      <span
                        className={`font-mono font-bold ${
                          rec.priority === 'HIGH'
                            ? 'text-red-700'
                            : rec.priority === 'MEDIUM'
                              ? 'text-[#D94E1F]'
                              : 'text-stone-600'
                        }`}
                      >
                        {rec.priority} PRIORITY
                      </span>
                      <span aria-hidden="true">·</span>
                      <h3 className="text-sm font-bold text-stone-900">{rec.title}</h3>
                    </div>
                    <p className="text-xs text-stone-700">
                      <span className="font-semibold text-stone-900">Observation:</span> {rec.observation}
                    </p>
                    <p className="text-xs text-stone-600">
                      <span className="font-semibold text-stone-800">Hypothesis:</span> {rec.hypothesis}
                    </p>
                    <p className="text-xs text-[#15803D]">
                      <span className="font-semibold">Recommended action:</span> {rec.recommendation}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
      </PortalShell>
    </RequireRole>
  );
};
