/**
 * FoodFlow Data Intelligence Engine
 * Pure, deterministic CSV parsing, data profiling, reproducible cleaning,
 * and analytics answering Business Questions A–E.
 */

export type CanonicalField =
  | 'order_id'
  | 'city'
  | 'restaurant_name'
  | 'order_time'
  | 'delivered_at'
  | 'promised_delivery_at'
  | 'rating'
  | 'order_status';

export const CANONICAL_FIELD_LABELS: Record<CanonicalField, { label: string; required: boolean; hint: string }> = {
  order_id: { label: 'Order ID', required: true, hint: 'Unique order identifier' },
  city: { label: 'City', required: true, hint: 'Delivery city or market' },
  restaurant_name: { label: 'Restaurant', required: true, hint: 'Restaurant name or ID' },
  order_time: { label: 'Order Placed Time', required: true, hint: 'Timestamp when order was placed' },
  delivered_at: { label: 'Delivered Time', required: false, hint: 'Actual delivery timestamp' },
  promised_delivery_at: { label: 'Promised Deadline', required: false, hint: 'Recorded promised delivery timestamp' },
  rating: { label: 'Customer Rating', required: false, hint: 'Numeric rating (e.g. 1–5)' },
  order_status: { label: 'Order Status', required: false, hint: 'Completed, Cancelled, Rejected, Pending' },
};

export type ColumnMapping = Record<CanonicalField, string | null>;

export type NormalizedStatus = 'COMPLETED' | 'CANCELLED' | 'REJECTED' | 'PENDING' | 'UNKNOWN';

export type DuplicatePolicy = 'KEEP_LATEST_COMPLETED' | 'KEEP_FIRST' | 'EXCLUDE_ALL_DUPLICATES';

export interface CleaningConfig {
  timezone: string;
  ratingMin: number;
  ratingMax: number;
  maxPlausibleDeliveryMinutes: number;
  duplicatePolicy: DuplicatePolicy;
  requestedMonths: number;
  requestedStartDate: string | null; // YYYY-MM-DD
  requestedEndDate: string | null;   // YYYY-MM-DD
  approvedSlaMinutes: number | null; // Must remain null unless user explicitly configures an approved SLA
}

export const DEFAULT_CLEANING_CONFIG: CleaningConfig = {
  timezone: 'Asia/Kolkata',
  ratingMin: 1,
  ratingMax: 5,
  maxPlausibleDeliveryMinutes: 240,
  duplicatePolicy: 'KEEP_LATEST_COMPLETED',
  requestedMonths: 3,
  requestedStartDate: null,
  requestedEndDate: null,
  approvedSlaMinutes: null,
};

export interface ParsedCsvResult {
  ok: boolean;
  error?: string;
  headers: string[];
  rows: Array<Record<string, string>>;
  malformedRowNumbers: number[];
}

export interface FileValidationResult {
  ok: boolean;
  code?: 'INVALID_TYPE' | 'XLSX_REQUIRES_EXPORT' | 'EMPTY_FILE' | 'TOO_LARGE' | 'TOO_MANY_ROWS';
  message?: string;
}

export const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CSV_ROWS = 50_000;

export function validateUploadedFileMeta(file: { name: string; size: number; type?: string }): FileValidationResult {
  const lower = file.name.trim().toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    return {
      ok: false,
      code: 'XLSX_REQUIRES_EXPORT',
      message:
        'XLSX files are not directly parsed in-browser to avoid unsafe spreadsheet macro/formula evaluation. Please export your sheet as UTF-8 CSV and upload it here (documented future upgrade: sandboxed SheetJS worker).',
    };
  }
  if (!lower.endsWith('.csv') && file.type && !file.type.includes('csv') && !file.type.includes('text/plain')) {
    return {
      ok: false,
      code: 'INVALID_TYPE',
      message: 'Unsupported file type. Upload a UTF-8 .csv file.',
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      code: 'EMPTY_FILE',
      message: 'The uploaded file is empty (0 bytes).',
    };
  }
  if (file.size > MAX_CSV_BYTES) {
    return {
      ok: false,
      code: 'TOO_LARGE',
      message: `File exceeds the ${(MAX_CSV_BYTES / (1024 * 1024)).toFixed(0)} MB browser memory safety limit.`,
    };
  }
  return { ok: true };
}

/**
 * Pure RFC-4180 CSV parser handling quoted fields, embedded commas/newlines,
 * escaped quotes (""), UTF-8 BOM, and malformed rows. Never evaluates formulas.
 */
export function parseCsvText(rawText: string): ParsedCsvResult {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return {
      ok: false,
      error: 'CSV file is empty or contains only whitespace.',
      headers: [],
      rows: [],
      malformedRowNumbers: [],
    };
  }

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return {
      ok: false,
      error: 'Malformed CSV: unclosed quotation mark detected.',
      headers: [],
      rows: [],
      malformedRowNumbers: [],
    };
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  const nonEmptyMatrix = matrix.filter((r) => r.some((v) => v.trim() !== ''));
  if (nonEmptyMatrix.length === 0) {
    return { ok: false, error: 'No header row found in CSV.', headers: [], rows: [], malformedRowNumbers: [] };
  }

  const headers = nonEmptyMatrix[0].map((h, idx) => {
    const cleaned = h.trim();
    return cleaned || `column_${idx + 1}`;
  });

  if (headers.length < 2) {
    return {
      ok: false,
      error: 'CSV header appears malformed (fewer than 2 comma-separated columns detected).',
      headers,
      rows: [],
      malformedRowNumbers: [],
    };
  }

  const dataRows = nonEmptyMatrix.slice(1);
  if (dataRows.length === 0) {
    return {
      ok: false,
      error: 'CSV contains headers but 0 data rows.',
      headers,
      rows: [],
      malformedRowNumbers: [],
    };
  }
  if (dataRows.length > MAX_CSV_ROWS) {
    return {
      ok: false,
      error: `Dataset has ${dataRows.length.toLocaleString()} rows, exceeding the ${MAX_CSV_ROWS.toLocaleString()}-row safety limit.`,
      headers,
      rows: [],
      malformedRowNumbers: [],
    };
  }

  const malformedRowNumbers: number[] = [];
  const rows: Array<Record<string, string>> = dataRows.map((cols, idx) => {
    if (cols.length !== headers.length) {
      malformedRowNumbers.push(idx + 2); // 1-based including header
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (cols[c] ?? '').trim();
    }
    return obj;
  });

  return { ok: true, headers, rows, malformedRowNumbers };
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const indexed = headers.map((h) => ({ raw: h, key: norm(h) }));

  const matchFirst = (candidates: string[]): string | null => {
    for (const c of candidates) {
      const exact = indexed.find((h) => h.key === c);
      if (exact) return exact.raw;
    }
    for (const c of candidates) {
      const partial = indexed.find((h) => h.key.includes(c));
      if (partial) return partial.raw;
    }
    return null;
  };

  return {
    order_id: matchFirst(['order_id', 'orderid', 'id', 'order_number']),
    city: matchFirst(['city', 'market', 'location', 'area', 'zone']),
    restaurant_name: matchFirst(['restaurant_name', 'restaurant', 'restaurant_id', 'kitchen', 'vendor']),
    order_time: matchFirst(['order_time', 'order_placed_at', 'placed_at', 'created_at', 'order_at', 'order_date']),
    delivered_at: matchFirst(['delivered_at', 'delivery_time', 'delivered_time', 'actual_delivery_at', 'completed_at']),
    promised_delivery_at: matchFirst([
      'promised_delivery_at',
      'promised_delivery_time',
      'promised_at',
      'sla_deadline',
      'expected_delivery_at',
    ]),
    rating: matchFirst(['rating', 'customer_rating', 'stars', 'score', 'review_rating']),
    order_status: matchFirst(['order_status', 'status', 'state']),
  };
}

/**
 * Safely parse timestamps. If string lacks an explicit timezone suffix (Z or ±HH:MM),
 * interprets YYYY-MM-DD HH:mm[:ss] in the user-configured IANA timezone.
 */
export function parseTimestampSafe(rawValue: string | undefined | null, timezone: string): Date | null {
  const raw = (rawValue ?? '').trim();
  if (!raw) return null;

  // Numeric epoch (seconds or milliseconds)
  if (/^\d{10}$/.test(raw)) {
    const d = new Date(Number(raw) * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{13}$/.test(raw)) {
    const d = new Date(Number(raw));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Has explicit timezone (Z or +/-HH:MM or +/-HHMM)
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Naive ISO-like: YYYY-MM-DD[T ]HH:mm[:ss[.sss]]
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const hour = Number(m[4] ?? '0');
    const minute = Number(m[5] ?? '0');
    const second = Number(m[6] ?? '0');
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
      return null;
    }
    const approxUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    const tzDate = zonedLocalComponentsToDate(year, month, day, hour, minute, second, timezone, approxUtc);
    // Verify calendar did not roll over (e.g. Feb 30)
    const verify = getLocalDateParts(tzDate, timezone);
    if (verify.year !== year || verify.month !== month || verify.day !== day) {
      return null;
    }
    return tzDate;
  }

  // Fallback native Date parse (e.g. "2026/09/15 14:20" or RFC strings)
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function getTimezoneOffsetMs(utcMs: number, timezone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const h = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, h, map.minute, map.second);
  return asUtc - utcMs;
}

function zonedLocalComponentsToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string,
  approxUtc: number,
): Date {
  try {
    const offset1 = getTimezoneOffsetMs(approxUtc, timezone);
    const guess = approxUtc - offset1;
    const offset2 = getTimezoneOffsetMs(guess, timezone);
    return new Date(approxUtc - offset2);
  } catch {
    return new Date(approxUtc);
  }
}

export function getLocalDateParts(
  date: Date,
  timezone: string,
): { year: number; month: number; day: number; hour: number; dateKey: string } {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
  });
  const parts = dtf.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hourNum = Number(map.hour === '24' ? '0' : map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: hourNum,
    dateKey: `${map.year}-${map.month}-${map.day}`,
  };
}

export function normalizeOrderStatus(raw: string | undefined): NormalizedStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return 'UNKNOWN';
  if (/(deliver|complet|success|fulfilled)/.test(s) && !/(fail|cancel|undeliver)/.test(s)) {
    return 'COMPLETED';
  }
  if (/(cancel|void|abort)/.test(s)) return 'CANCELLED';
  if (/(reject|declin|fail|undeliver)/.test(s)) return 'REJECTED';
  if (/(pend|plac|accept|prepar|transit|pick|open|confirm|out_for)/.test(s)) return 'PENDING';
  return 'UNKNOWN';
}

export interface DataProfileReport {
  totalRows: number;
  distinctOrderIds: number;
  missingOrderIdCount: number;
  duplicateOrderIdGroups: Array<{ orderId: string; count: number; conflicting: boolean }>;
  totalDuplicateExtraRows: number;
  potentialCompositeDuplicateGroups: number;
  missingByField: Record<CanonicalField, { missingCount: number; missingRatePercent: number }>;
  invalidOrderTimeCount: number;
  invalidDeliveredAtCount: number;
  invalidPromisedAtCount: number;
  negativeDurationCount: number;
  extremeDurationCount: number;
  outOfRangeRatingCount: number;
  nonNumericRatingCount: number;
  missingRatingCount: number;
  statusFrequencies: Array<{ rawStatus: string; normalized: NormalizedStatus; count: number }>;
  dateCoverage: {
    minDateKey: string | null;
    maxDateKey: string | null;
    spanDays: number;
    coversRequestedThreeMonths: boolean;
    coverageNote: string;
  };
}

export interface CleaningLogEntry {
  rowNumber: number;
  orderId: string;
  rule: string;
  outcome: 'RETAINED' | 'FLAGGED' | 'EXCLUDED' | 'UNRESOLVED';
  reason: string;
}

export interface CleanedOrderRecord {
  rowNumber: number;
  orderId: string;
  rawOrderId: string;
  city: string | null;
  restaurant: string | null;
  rawStatus: string;
  normalizedStatus: NormalizedStatus;
  orderTime: Date | null;
  orderDateKey: string | null;
  localHour: number | null;
  deliveredAt: Date | null;
  promisedAt: Date | null;
  rawRating: string;
  validRating: number | null;
  durationMinutes: number | null;
  hasValidDuration: boolean;
  latenessMinutes: number | null; // > 0 means late
  isLate: boolean | null;
  deadlineSource: 'RECORDED_PROMISED' | 'APPROVED_SLA' | 'NONE';
  isDuplicateDropped: boolean;
  flags: string[];
  rawRow: Record<string, string>;
}

export interface CleaningResult {
  profile: DataProfileReport;
  records: CleanedOrderRecord[];
  eligibleRecords: CleanedOrderRecord[]; // Distinct non-dropped rows with valid order_id
  flaggedRecords: CleanedOrderRecord[];
  cleaningLog: CleaningLogEntry[];
  summary: {
    rawRowCount: number;
    retainedCount: number;
    excludedCount: number;
    flaggedCount: number;
    unresolvedCount: number;
  };
}

export function profileAndCleanDataset(params: {
  rows: Array<Record<string, string>>;
  mapping: ColumnMapping;
  config: CleaningConfig;
}): CleaningResult {
  const { rows, mapping, config } = params;

  const getVal = (row: Record<string, string>, field: CanonicalField): string => {
    const col = mapping[field];
    return col ? (row[col] ?? '').trim() : '';
  };

  // Pre-pass for profiling & duplicate detection
  const orderIdBuckets = new Map<string, number[]>();
  const compositeBuckets = new Map<string, number>();
  const statusMap = new Map<string, { normalized: NormalizedStatus; count: number }>();

  const missingCounts: Record<CanonicalField, number> = {
    order_id: 0,
    city: 0,
    restaurant_name: 0,
    order_time: 0,
    delivered_at: 0,
    promised_delivery_at: 0,
    rating: 0,
    order_status: 0,
  };

  let invalidOrderTimeCount = 0;
  let invalidDeliveredAtCount = 0;
  let invalidPromisedAtCount = 0;
  let negativeDurationCount = 0;
  let extremeDurationCount = 0;
  let outOfRangeRatingCount = 0;
  let nonNumericRatingCount = 0;
  let minTimeMs = Infinity;
  let maxTimeMs = -Infinity;

  const parsedPre = rows.map((row, idx) => {
    const rowNumber = idx + 2;
    const rawOrderId = getVal(row, 'order_id');
    const rawCity = getVal(row, 'city');
    const rawRestaurant = getVal(row, 'restaurant_name');
    const rawOrderTime = getVal(row, 'order_time');
    const rawDeliveredAt = getVal(row, 'delivered_at');
    const rawPromisedAt = getVal(row, 'promised_delivery_at');
    const rawRating = getVal(row, 'rating');
    const rawStatus = getVal(row, 'order_status');

    if (!rawOrderId) missingCounts.order_id++;
    if (!rawCity) missingCounts.city++;
    if (!rawRestaurant) missingCounts.restaurant_name++;
    if (!rawOrderTime) missingCounts.order_time++;
    if (!rawDeliveredAt) missingCounts.delivered_at++;
    if (!rawPromisedAt) missingCounts.promised_delivery_at++;
    if (!rawRating) missingCounts.rating++;
    if (!rawStatus) missingCounts.order_status++;

    const orderTime = rawOrderTime ? parseTimestampSafe(rawOrderTime, config.timezone) : null;
    if (rawOrderTime && !orderTime) invalidOrderTimeCount++;
    if (orderTime) {
      minTimeMs = Math.min(minTimeMs, orderTime.getTime());
      maxTimeMs = Math.max(maxTimeMs, orderTime.getTime());
    }

    const deliveredAt = rawDeliveredAt ? parseTimestampSafe(rawDeliveredAt, config.timezone) : null;
    if (rawDeliveredAt && !deliveredAt) invalidDeliveredAtCount++;

    const promisedAt = rawPromisedAt ? parseTimestampSafe(rawPromisedAt, config.timezone) : null;
    if (rawPromisedAt && !promisedAt) invalidPromisedAtCount++;

    if (orderTime && deliveredAt) {
      const diffMin = (deliveredAt.getTime() - orderTime.getTime()) / 60_000;
      if (diffMin < 0) negativeDurationCount++;
      else if (diffMin > config.maxPlausibleDeliveryMinutes) extremeDurationCount++;
    }

    if (rawRating) {
      const num = Number(rawRating);
      if (!Number.isFinite(num)) nonNumericRatingCount++;
      else if (num < config.ratingMin || num > config.ratingMax) outOfRangeRatingCount++;
    }

    const normStatus = mapping.order_status
      ? normalizeOrderStatus(rawStatus)
      : deliveredAt
        ? 'COMPLETED'
        : 'UNKNOWN';

    const statusLabel = rawStatus || (mapping.order_status ? '(missing)' : '(unmapped)');
    const prevS = statusMap.get(statusLabel);
    statusMap.set(statusLabel, { normalized: normStatus, count: (prevS?.count ?? 0) + 1 });

    if (rawOrderId) {
      const list = orderIdBuckets.get(rawOrderId) ?? [];
      list.push(idx);
      orderIdBuckets.set(rawOrderId, list);
    }

    if (rawRestaurant && rawOrderTime) {
      const compKey = `${rawCity.toLowerCase()}|${rawRestaurant.toLowerCase()}|${rawOrderTime}`;
      compositeBuckets.set(compKey, (compositeBuckets.get(compKey) ?? 0) + 1);
    }

    return {
      rowNumber,
      rawRow: row,
      rawOrderId,
      rawCity,
      rawRestaurant,
      rawOrderTime,
      rawDeliveredAt,
      rawPromisedAt,
      rawRating,
      rawStatus,
      normStatus,
      orderTime,
      deliveredAt,
      promisedAt,
    };
  });

  // Duplicate resolution
  const duplicateGroups: Array<{ orderId: string; count: number; conflicting: boolean }> = [];
  const droppedIndices = new Set<number>();
  const duplicateConflictIndices = new Set<number>();

  for (const [orderId, indices] of orderIdBuckets.entries()) {
    if (indices.length <= 1) continue;
    const signatures = new Set(
      indices.map((i) => {
        const r = parsedPre[i];
        return `${r.rawCity}|${r.rawRestaurant}|${r.rawOrderTime}|${r.rawDeliveredAt}|${r.rawRating}|${r.rawStatus}`;
      }),
    );
    const conflicting = signatures.size > 1;
    duplicateGroups.push({ orderId, count: indices.length, conflicting });

    if (config.duplicatePolicy === 'EXCLUDE_ALL_DUPLICATES') {
      indices.forEach((i) => droppedIndices.add(i));
    } else if (config.duplicatePolicy === 'KEEP_FIRST') {
      indices.slice(1).forEach((i) => droppedIndices.add(i));
    } else {
      // KEEP_LATEST_COMPLETED: prefer completed with deliveredAt & valid rating, then latest index
      let bestIdx = indices[0];
      let bestScore = -1;
      for (const i of indices) {
        const r = parsedPre[i];
        let score = 0;
        if (r.normStatus === 'COMPLETED') score += 100;
        if (r.deliveredAt) score += 20;
        if (r.rawRating && Number.isFinite(Number(r.rawRating))) score += 5;
        if (score >= bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      for (const i of indices) {
        if (i !== bestIdx) droppedIndices.add(i);
        else if (conflicting) duplicateConflictIndices.add(i);
      }
    }
  }

  const totalRows = rows.length;
  const missingByField = (Object.keys(missingCounts) as CanonicalField[]).reduce(
    (acc, f) => {
      acc[f] = {
        missingCount: missingCounts[f],
        missingRatePercent: totalRows > 0 ? Math.round((missingCounts[f] / totalRows) * 1000) / 10 : 0,
      };
      return acc;
    },
    {} as Record<CanonicalField, { missingCount: number; missingRatePercent: number }>,
  );

  const minDateKey = Number.isFinite(minTimeMs)
    ? getLocalDateParts(new Date(minTimeMs), config.timezone).dateKey
    : null;
  const maxDateKey = Number.isFinite(maxTimeMs)
    ? getLocalDateParts(new Date(maxTimeMs), config.timezone).dateKey
    : null;
  const spanDays =
    Number.isFinite(minTimeMs) && Number.isFinite(maxTimeMs)
      ? Math.max(0, Math.round(((maxTimeMs - minTimeMs) / 86_400_000) * 10) / 10)
      : 0;
  const expectedMinDays = Math.max(1, config.requestedMonths * 28); // ~84 days for 3 calendar months
  const coversRequestedThreeMonths = spanDays >= expectedMinDays;
  const coverageNote =
    minDateKey && maxDateKey
      ? coversRequestedThreeMonths
        ? `Covers ${spanDays} days (${minDateKey} to ${maxDateKey}), meeting the ~${config.requestedMonths}-month (${expectedMinDays}+ days) window.`
        : `Covers only ${spanDays} days (${minDateKey} to ${maxDateKey}), shorter than a full ${config.requestedMonths}-month (${expectedMinDays}+ days) window.`
      : 'Cannot determine date coverage because no valid order timestamps were found.';

  const profile: DataProfileReport = {
    totalRows,
    distinctOrderIds: orderIdBuckets.size,
    missingOrderIdCount: missingCounts.order_id,
    duplicateOrderIdGroups: duplicateGroups,
    totalDuplicateExtraRows: duplicateGroups.reduce((s, g) => s + (g.count - 1), 0),
    potentialCompositeDuplicateGroups: Array.from(compositeBuckets.values()).filter((c) => c > 1).length,
    missingByField,
    invalidOrderTimeCount,
    invalidDeliveredAtCount,
    invalidPromisedAtCount,
    negativeDurationCount,
    extremeDurationCount,
    outOfRangeRatingCount,
    nonNumericRatingCount,
    missingRatingCount: missingCounts.rating,
    statusFrequencies: Array.from(statusMap.entries())
      .map(([rawStatus, info]) => ({ rawStatus, normalized: info.normalized, count: info.count }))
      .sort((a, b) => b.count - a.count),
    dateCoverage: {
      minDateKey,
      maxDateKey,
      spanDays,
      coversRequestedThreeMonths,
      coverageNote,
    },
  };

  // Cleaning pass (Rule 1–10)
  const cleaningLog: CleaningLogEntry[] = [];
  let retainedCount = 0;
  let excludedCount = 0;
  let flaggedCount = 0;
  let unresolvedCount = 0;

  const records: CleanedOrderRecord[] = parsedPre.map((r, idx) => {
    const flags: string[] = [];
    const isDuplicateDropped = droppedIndices.has(idx);
    const effectiveOrderId = r.rawOrderId || `MISSING_ID_ROW_${r.rowNumber}`;

    if (!r.rawOrderId) {
      flags.push('MISSING_ORDER_ID');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: 'RULE_ORDER_ID_REQUIRED',
        outcome: 'EXCLUDED',
        reason: 'Missing order_id; excluded from distinct order counts to avoid unidentifiable rows.',
      });
    }

    if (isDuplicateDropped) {
      flags.push('DUPLICATE_DROPPED');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: `RULE_DUPLICATE_${config.duplicatePolicy}`,
        outcome: 'EXCLUDED',
        reason: `Duplicate order_id resolved via policy ${config.duplicatePolicy}.`,
      });
    } else if (duplicateConflictIndices.has(idx)) {
      flags.push('DUPLICATE_CONFLICT_RETAINED');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: `RULE_DUPLICATE_${config.duplicatePolicy}`,
        outcome: 'FLAGGED',
        reason: 'Duplicate order_id had conflicting attributes; selected canonical record per rule.',
      });
    }

    const parts = r.orderTime ? getLocalDateParts(r.orderTime, config.timezone) : null;
    if (r.rawOrderTime && !r.orderTime) {
      flags.push('INVALID_ORDER_TIME');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: 'RULE_PARSE_TIMESTAMP',
        outcome: 'UNRESOLVED',
        reason: `Unparseable order_time "${r.rawOrderTime}". Excluded from hourly & duration metrics.`,
      });
    } else if (!r.rawOrderTime) {
      flags.push('MISSING_ORDER_TIME');
    }

    if (r.rawDeliveredAt && !r.deliveredAt) {
      flags.push('INVALID_DELIVERED_AT');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: 'RULE_PARSE_TIMESTAMP',
        outcome: 'FLAGGED',
        reason: `Unparseable delivered_at "${r.rawDeliveredAt}". Excluded from duration/lateness metrics only.`,
      });
    }

    if (r.rawPromisedAt && !r.promisedAt) {
      flags.push('INVALID_PROMISED_AT');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: 'RULE_PARSE_TIMESTAMP',
        outcome: 'FLAGGED',
        reason: `Unparseable promised_delivery_at "${r.rawPromisedAt}".`,
      });
    }

    // Delivery duration check
    let durationMinutes: number | null = null;
    let hasValidDuration = false;
    if (r.orderTime && r.deliveredAt) {
      const diff = (r.deliveredAt.getTime() - r.orderTime.getTime()) / 60_000;
      if (diff < 0) {
        flags.push('NEGATIVE_DURATION');
        cleaningLog.push({
          rowNumber: r.rowNumber,
          orderId: effectiveOrderId,
          rule: 'RULE_TIMESTAMP_ORDER',
          outcome: 'FLAGGED',
          reason: `Negative delivery duration (${diff.toFixed(1)} min: delivered_at precedes order_time). Excluded from duration metrics.`,
        });
      } else if (diff > config.maxPlausibleDeliveryMinutes) {
        flags.push('EXTREME_DURATION_OUTLIER');
        cleaningLog.push({
          rowNumber: r.rowNumber,
          orderId: effectiveOrderId,
          rule: 'RULE_PLAUSIBLE_DURATION_CAP',
          outcome: 'FLAGGED',
          reason: `Duration ${diff.toFixed(1)} min exceeds ${config.maxPlausibleDeliveryMinutes} min cap. Excluded from duration metrics.`,
        });
      } else if (r.normStatus === 'COMPLETED') {
        durationMinutes = Math.round(diff * 100) / 100;
        hasValidDuration = true;
      } else {
        flags.push('NON_COMPLETED_WITH_DELIVERY_TIME');
        cleaningLog.push({
          rowNumber: r.rowNumber,
          orderId: effectiveOrderId,
          rule: 'RULE_STATUS_CONSISTENCY',
          outcome: 'FLAGGED',
          reason: `Order status is ${r.normStatus} despite having delivered_at. Excluded from completed delivery metrics.`,
        });
      }
    } else if (r.normStatus === 'COMPLETED' && !r.deliveredAt) {
      flags.push('COMPLETED_MISSING_DELIVERY_TIME');
      cleaningLog.push({
        rowNumber: r.rowNumber,
        orderId: effectiveOrderId,
        rule: 'RULE_MISSING_DELIVERED_AT',
        outcome: 'FLAGGED',
        reason: 'Completed order is missing delivered_at. Retained for counts; excluded from delivery duration metrics.',
      });
    }

    // Rating validation (low legitimate rating like 1 is NEVER treated as an error)
    let validRating: number | null = null;
    if (r.rawRating) {
      const parsed = Number(r.rawRating);
      if (!Number.isFinite(parsed)) {
        flags.push('NON_NUMERIC_RATING');
        cleaningLog.push({
          rowNumber: r.rowNumber,
          orderId: effectiveOrderId,
          rule: 'RULE_RATING_VALIDATION',
          outcome: 'FLAGGED',
          reason: `Non-numeric rating "${r.rawRating}" ignored without substituting zero.`,
        });
      } else if (parsed < config.ratingMin || parsed > config.ratingMax) {
        flags.push('OUT_OF_RANGE_RATING');
        cleaningLog.push({
          rowNumber: r.rowNumber,
          orderId: effectiveOrderId,
          rule: 'RULE_RATING_SCALE',
          outcome: 'FLAGGED',
          reason: `Rating ${parsed} outside configured [${config.ratingMin}, ${config.ratingMax}] scale. Excluded from rating averages.`,
        });
      } else {
        validRating = parsed;
      }
    }

    if (!r.rawCity) flags.push('MISSING_CITY');
    if (!r.rawRestaurant) flags.push('MISSING_RESTAURANT');

    // Deadline / lateness computation (never invent SLA unless approvedSlaMinutes is explicitly set)
    let latenessMinutes: number | null = null;
    let isLate: boolean | null = null;
    let deadlineSource: CleanedOrderRecord['deadlineSource'] = 'NONE';

    if (r.normStatus === 'COMPLETED' && r.deliveredAt && hasValidDuration) {
      if (r.promisedAt) {
        deadlineSource = 'RECORDED_PROMISED';
        const lateDiff = (r.deliveredAt.getTime() - r.promisedAt.getTime()) / 60_000;
        latenessMinutes = Math.round(lateDiff * 100) / 100;
        isLate = lateDiff > 0;
      } else if (config.approvedSlaMinutes !== null && r.orderTime) {
        deadlineSource = 'APPROVED_SLA';
        const slaDeadlineMs = r.orderTime.getTime() + config.approvedSlaMinutes * 60_000;
        const lateDiff = (r.deliveredAt.getTime() - slaDeadlineMs) / 60_000;
        latenessMinutes = Math.round(lateDiff * 100) / 100;
        isLate = lateDiff > 0;
      }
    }

    // Tally summary bucket per row (mutually exclusive)
    if (!r.rawOrderId || isDuplicateDropped) {
      excludedCount++;
    } else if (flags.includes('INVALID_ORDER_TIME')) {
      unresolvedCount++;
    } else if (flags.length > 0) {
      flaggedCount++;
      retainedCount++;
    } else {
      retainedCount++;
    }

    return {
      rowNumber: r.rowNumber,
      orderId: effectiveOrderId,
      rawOrderId: r.rawOrderId,
      city: r.rawCity ? normalizeDisplayName(r.rawCity) : null,
      restaurant: r.rawRestaurant ? normalizeDisplayName(r.rawRestaurant) : null,
      rawStatus: r.rawStatus || r.normStatus,
      normalizedStatus: r.normStatus,
      orderTime: r.orderTime,
      orderDateKey: parts?.dateKey ?? null,
      localHour: parts?.hour ?? null,
      deliveredAt: r.deliveredAt,
      promisedAt: r.promisedAt,
      rawRating: r.rawRating,
      validRating,
      durationMinutes,
      hasValidDuration,
      latenessMinutes,
      isLate,
      deadlineSource,
      isDuplicateDropped,
      flags,
      rawRow: r.rawRow,
    };
  });

  const eligibleRecords = records.filter((r) => Boolean(r.rawOrderId) && !r.isDuplicateDropped);
  const flaggedRecords = records.filter((r) => r.flags.length > 0);

  return {
    profile,
    records,
    eligibleRecords,
    flaggedRecords,
    cleaningLog,
    summary: {
      rawRowCount: rows.length,
      retainedCount,
      excludedCount,
      flaggedCount,
      unresolvedCount,
    },
  };
}

function normalizeDisplayName(val: string): string {
  return val.replace(/\s+/g, ' ').trim();
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const res = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(res * 100) / 100;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((s, v) => s + v, 0);
  return Math.round((total / values.length) * 100) / 100;
}

export interface AnalyticsFilters {
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null;   // YYYY-MM-DD
  city: string;             // 'ALL' or city name
  restaurant: string;       // 'ALL' or restaurant name
  includeNonCompletedInHourly: boolean;
}

export interface CityDeliveryMetric {
  city: string;
  avgMinutes: number;
  medianMinutes: number;
  validDeliveries: number;
  completedTotal: number;
  missingOrInvalidCount: number;
  missingOrInvalidRatePercent: number;
  sampleWarning: string | null;
}

export interface HourlyVolumePoint {
  hour: number;
  label: string;
  orderCount: number;
  percentOfEligible: number;
}

export interface LateBreakdownRow {
  group: string;
  deliveriesWithDeadline: number;
  lateCount: number;
  lateRatePercent: number;
  avgMinutesLate: number | null;
}

export interface RestaurantRatingRow {
  rank: number | null;
  restaurant: string;
  eligibleOrders: number;
  validRatings: number;
  ratingCoveragePercent: number;
  avgRating: number | null;
  qualifies: boolean;
  disqualificationReason?: string;
}

export interface OperationalRecommendation {
  id: string;
  priority: 'HIGH' | 'MEDIUM' | 'MONITOR';
  title: string;
  observation: string;
  hypothesis: string;
  recommendation: string;
}

export interface IntelligenceReport {
  filteredEligibleCount: number;
  filteredCompletedCount: number;
  availableCities: string[];
  availableRestaurants: string[];
  questionA: {
    topCity: CityDeliveryMetric | null;
    rankings: CityDeliveryMetric[];
    uncleanedRankings: Array<{ city: string; rawAvgMinutes: number; rawValidCount: number }>;
    sensitivityNote: string;
  };
  questionB: {
    unitOfAnalysis: string;
    totalEligibleOrders: number;
    peakHours: HourlyVolumePoint[];
    hourly: HourlyVolumePoint[];
  };
  questionC: {
    determinable: boolean;
    source: 'RECORDED_PROMISED' | 'APPROVED_SLA' | 'UNAVAILABLE';
    disclosure: string;
    eligibleCompletedDeliveries: number;
    deliveriesWithDeadline: number;
    lateCount: number;
    lateRatePercent: number | null;
    avgMinutesLateAmongLate: number | null;
    medianMinutesLateAmongLate: number | null;
    byCity: LateBreakdownRow[];
    byRestaurant: LateBreakdownRow[];
    byHour: LateBreakdownRow[];
  };
  questionD: {
    minEligibleOrdersRequired: number;
    tieBreakingRules: string[];
    topThree: RestaurantRatingRow[];
    allRestaurantsDiagnostic: RestaurantRatingRow[];
    qualificationNotice: string;
  };
  questionE: OperationalRecommendation[];
}

export function computeIntelligenceReport(
  cleaning: CleaningResult,
  filters: AnalyticsFilters,
  config: CleaningConfig,
): IntelligenceReport {
  const availableCities = Array.from(
    new Set(cleaning.eligibleRecords.map((r) => r.city).filter((c): c is string => Boolean(c))),
  ).sort();
  const availableRestaurants = Array.from(
    new Set(cleaning.eligibleRecords.map((r) => r.restaurant).filter((r): r is string => Boolean(r))),
  ).sort();

  // Apply interactive dashboard filters
  const filtered = cleaning.eligibleRecords.filter((r) => {
    if (filters.city !== 'ALL' && r.city !== filters.city) return false;
    if (filters.restaurant !== 'ALL' && r.restaurant !== filters.restaurant) return false;
    if (filters.startDate && r.orderDateKey && r.orderDateKey < filters.startDate) return false;
    if (filters.endDate && r.orderDateKey && r.orderDateKey > filters.endDate) return false;
    if ((filters.startDate || filters.endDate) && !r.orderDateKey) return false;
    return true;
  });

  const completed = filtered.filter((r) => r.normalizedStatus === 'COMPLETED');

  // --- QUESTION A: City Delivery Time (after cleaning) ---
  const cityBuckets = new Map<
    string,
    { durations: number[]; completedTotal: number; missingOrInvalid: number }
  >();

  for (const r of completed) {
    const cityKey = r.city ?? 'Unspecified City';
    const b = cityBuckets.get(cityKey) ?? { durations: [], completedTotal: 0, missingOrInvalid: 0 };
    b.completedTotal++;
    if (r.hasValidDuration && r.durationMinutes !== null) {
      b.durations.push(r.durationMinutes);
    } else {
      b.missingOrInvalid++;
    }
    cityBuckets.set(cityKey, b);
  }

  const rankings: CityDeliveryMetric[] = [];
  for (const [city, b] of cityBuckets.entries()) {
    if (b.durations.length === 0) continue;
    const avg = mean(b.durations)!;
    const med = median(b.durations)!;
    const missRate = b.completedTotal > 0 ? Math.round((b.missingOrInvalid / b.completedTotal) * 1000) / 10 : 0;
    const warnings: string[] = [];
    if (b.durations.length < 30) warnings.push(`Small sample size (n=${b.durations.length} < 30)`);
    if (missRate > 15) warnings.push(`High missing/invalid duration rate (${missRate}%)`);
    rankings.push({
      city,
      avgMinutes: avg,
      medianMinutes: med,
      validDeliveries: b.durations.length,
      completedTotal: b.completedTotal,
      missingOrInvalidCount: b.missingOrInvalid,
      missingOrInvalidRatePercent: missRate,
      sampleWarning: warnings.length > 0 ? warnings.join(' · ') : null,
    });
  }
  rankings.sort((a, b) => b.avgMinutes - a.avgMinutes || b.validDeliveries - a.validDeliveries);

  // Sensitivity comparison: uncleaned raw rows (any positive OR negative parseable difference on all rows matching city/restaurant/date filters)
  const rawCityBuckets = new Map<string, number[]>();
  for (const r of cleaning.records) {
    if (filters.city !== 'ALL' && r.city !== filters.city) continue;
    if (filters.restaurant !== 'ALL' && r.restaurant !== filters.restaurant) continue;
    if (filters.startDate && r.orderDateKey && r.orderDateKey < filters.startDate) continue;
    if (filters.endDate && r.orderDateKey && r.orderDateKey > filters.endDate) continue;
    if (r.orderTime && r.deliveredAt && r.city) {
      const rawDiff = (r.deliveredAt.getTime() - r.orderTime.getTime()) / 60_000;
      const arr = rawCityBuckets.get(r.city) ?? [];
      arr.push(rawDiff);
      rawCityBuckets.set(r.city, arr);
    }
  }
  const uncleanedRankings = Array.from(rawCityBuckets.entries())
    .map(([city, vals]) => ({
      city,
      rawAvgMinutes: mean(vals) ?? 0,
      rawValidCount: vals.length,
    }))
    .sort((a, b) => b.rawAvgMinutes - a.rawAvgMinutes);

  let sensitivityNote = 'No cleaning sensitivity shift observed.';
  if (rankings.length > 0 && uncleanedRankings.length > 0) {
    if (rankings[0].city !== uncleanedRankings[0].city) {
      sensitivityNote = `Sensitivity notice: Top slowest city shifted from ${uncleanedRankings[0].city} (${uncleanedRankings[0].rawAvgMinutes} min uncleaned, n=${uncleanedRankings[0].rawValidCount}) to ${rankings[0].city} (${rankings[0].avgMinutes} min cleaned, n=${rankings[0].validDeliveries}) after removing duplicates, negative durations, and >${config.maxPlausibleDeliveryMinutes}m outliers.`;
    } else {
      sensitivityNote = `Ranking stability verified: ${rankings[0].city} leads both before (${uncleanedRankings[0].rawAvgMinutes} min raw) and after cleaning (${rankings[0].avgMinutes} min cleaned).`;
    }
  }

  // --- QUESTION B: Peak Order Hour (0..23 local timezone) ---
  const hourlyBase = filters.includeNonCompletedInHourly ? filtered : completed;
  const hourlySets = Array.from({ length: 24 }, () => new Set<string>());
  for (const r of hourlyBase) {
    if (r.localHour !== null && r.localHour >= 0 && r.localHour <= 23) {
      hourlySets[r.localHour].add(r.orderId);
    }
  }
  const totalHourlyOrders = hourlySets.reduce((s, set) => s + set.size, 0);
  const hourly: HourlyVolumePoint[] = hourlySets.map((set, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    orderCount: set.size,
    percentOfEligible:
      totalHourlyOrders > 0 ? Math.round((set.size / totalHourlyOrders) * 1000) / 10 : 0,
  }));
  const maxHourCount = Math.max(0, ...hourly.map((h) => h.orderCount));
  const peakHours = maxHourCount > 0 ? hourly.filter((h) => h.orderCount === maxHourCount) : [];

  // --- QUESTION C: Late Deliveries ---
  const withDeadline = completed.filter((r) => r.hasValidDuration && r.isLate !== null && r.latenessMinutes !== null);
  const recordedCount = withDeadline.filter((r) => r.deadlineSource === 'RECORDED_PROMISED').length;
  const slaCount = withDeadline.filter((r) => r.deadlineSource === 'APPROVED_SLA').length;

  let questionC: IntelligenceReport['questionC'];
  if (withDeadline.length === 0) {
    questionC = {
      determinable: false,
      source: 'UNAVAILABLE',
      disclosure:
        'True lateness rate cannot be determined because valid promised delivery deadlines are absent in the filtered dataset and no approved SLA threshold has been specified. FoodFlow will not invent an arbitrary cutoff and label it as actual lateness.',
      eligibleCompletedDeliveries: completed.filter((r) => r.hasValidDuration).length,
      deliveriesWithDeadline: 0,
      lateCount: 0,
      lateRatePercent: null,
      avgMinutesLateAmongLate: null,
      medianMinutesLateAmongLate: null,
      byCity: [],
      byRestaurant: [],
      byHour: [],
    };
  } else {
    const source: 'RECORDED_PROMISED' | 'APPROVED_SLA' = recordedCount > 0 ? 'RECORDED_PROMISED' : 'APPROVED_SLA';
    const lateRows = withDeadline.filter((r) => r.isLate === true);
    const lateMins = lateRows.map((r) => r.latenessMinutes as number);

    const buildBreakdown = (getKey: (r: CleanedOrderRecord) => string): LateBreakdownRow[] => {
      const map = new Map<string, { total: number; lateMins: number[] }>();
      for (const r of withDeadline) {
        const k = getKey(r);
        const entry = map.get(k) ?? { total: 0, lateMins: [] };
        entry.total++;
        if (r.isLate && r.latenessMinutes !== null) entry.lateMins.push(r.latenessMinutes);
        map.set(k, entry);
      }
      return Array.from(map.entries())
        .map(([group, e]) => ({
          group,
          deliveriesWithDeadline: e.total,
          lateCount: e.lateMins.length,
          lateRatePercent: Math.round((e.lateMins.length / e.total) * 1000) / 10,
          avgMinutesLate: mean(e.lateMins),
        }))
        .sort((a, b) => b.lateRatePercent - a.lateRatePercent || b.lateCount - a.lateCount);
    };

    questionC = {
      determinable: true,
      source,
      disclosure:
        source === 'RECORDED_PROMISED'
          ? `Evaluated against recorded promised delivery timestamps (${recordedCount} deliveries with valid deadlines${slaCount > 0 ? `; ${slaCount} fallback to approved SLA` : ''}).`
          : `Evaluated against explicitly configured approved SLA of ${config.approvedSlaMinutes} minutes from order placement (${slaCount} deliveries).`,
      eligibleCompletedDeliveries: completed.filter((r) => r.hasValidDuration).length,
      deliveriesWithDeadline: withDeadline.length,
      lateCount: lateRows.length,
      lateRatePercent: Math.round((lateRows.length / withDeadline.length) * 1000) / 10,
      avgMinutesLateAmongLate: mean(lateMins),
      medianMinutesLateAmongLate: median(lateMins),
      byCity: buildBreakdown((r) => r.city ?? 'Unspecified City'),
      byRestaurant: buildBreakdown((r) => r.restaurant ?? 'Unspecified Restaurant'),
      byHour: buildBreakdown((r) => (r.localHour !== null ? `${String(r.localHour).padStart(2, '0')}:00` : 'Unknown')),
    };
  }

  // --- QUESTION D: Top 3 Restaurants by Rating (>= 10 distinct eligible orders) ---
  const MIN_ORDERS_FOR_RATING = 10;
  const restMap = new Map<string, { orderIds: Set<string>; ratings: number[] }>();
  for (const r of filtered) {
    if (!r.restaurant) continue;
    const entry = restMap.get(r.restaurant) ?? { orderIds: new Set(), ratings: [] };
    entry.orderIds.add(r.orderId);
    if (r.validRating !== null) {
      entry.ratings.push(r.validRating);
    }
    restMap.set(r.restaurant, entry);
  }

  const allRestaurantsDiagnostic: RestaurantRatingRow[] = Array.from(restMap.entries()).map(
    ([restaurant, entry]) => {
      const eligibleOrders = entry.orderIds.size;
      const validRatings = entry.ratings.length;
      const ratingCoveragePercent =
        eligibleOrders > 0 ? Math.round((validRatings / eligibleOrders) * 1000) / 10 : 0;
      const avgRating =
        validRatings > 0
          ? Math.round((entry.ratings.reduce((s, v) => s + v, 0) / validRatings) * 10000) / 10000
          : null;
      const qualifies = eligibleOrders >= MIN_ORDERS_FOR_RATING && validRatings > 0;
      let disqualificationReason: string | undefined;
      if (eligibleOrders < MIN_ORDERS_FOR_RATING) {
        disqualificationReason = `Only ${eligibleOrders} distinct eligible order(s) (requires >= ${MIN_ORDERS_FOR_RATING}).`;
      } else if (validRatings === 0) {
        disqualificationReason = 'Zero valid ratings recorded.';
      }
      return {
        rank: null,
        restaurant,
        eligibleOrders,
        validRatings,
        ratingCoveragePercent,
        avgRating,
        qualifies,
        disqualificationReason,
      };
    },
  );

  const qualifying = allRestaurantsDiagnostic
    .filter((r) => r.qualifies && r.avgRating !== null)
    .sort((a, b) => {
      const avgDiff = (b.avgRating ?? 0) - (a.avgRating ?? 0);
      if (Math.abs(avgDiff) > 1e-6) return avgDiff;
      if (b.validRatings !== a.validRatings) return b.validRatings - a.validRatings;
      if (b.ratingCoveragePercent !== a.ratingCoveragePercent) {
        return b.ratingCoveragePercent - a.ratingCoveragePercent;
      }
      return a.restaurant.localeCompare(b.restaurant);
    })
    .slice(0, 3)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  allRestaurantsDiagnostic.sort(
    (a, b) =>
      Number(b.qualifies) - Number(a.qualifies) ||
      (b.avgRating ?? -1) - (a.avgRating ?? -1) ||
      b.eligibleOrders - a.eligibleOrders,
  );

  const qualificationNotice =
    qualifying.length === 0
      ? `No restaurants met the >= ${MIN_ORDERS_FOR_RATING} distinct eligible orders threshold with valid ratings.`
      : qualifying.length < 3
        ? `Only ${qualifying.length} restaurant(s) qualified with >= ${MIN_ORDERS_FOR_RATING} distinct eligible orders and valid ratings.`
        : `Top 3 qualifying restaurants out of ${allRestaurantsDiagnostic.filter((r) => r.qualifies).length} meeting the >= ${MIN_ORDERS_FOR_RATING} eligible orders rule.`;

  // --- QUESTION E: Evidence-Based Prioritized Operational Actions ---
  const questionE: OperationalRecommendation[] = [];

  if (rankings.length > 0) {
    const slowest = rankings[0];
    const fastest = rankings[rankings.length - 1];
    questionE.push({
      id: 'rec_city_duration',
      priority: slowest.validDeliveries >= 30 ? 'HIGH' : 'MEDIUM',
      title: `Investigate delivery bottlenecks in ${slowest.city}`,
      observation: `${slowest.city} recorded the highest post-cleaning mean duration at ${slowest.avgMinutes} min (median ${slowest.medianMinutes} min across n=${slowest.validDeliveries} valid deliveries; missing/invalid rate ${slowest.missingOrInvalidRatePercent}%)${rankings.length > 1 ? ` vs ${fastest.city} at ${fastest.avgMinutes} min (n=${fastest.validDeliveries})` : ''}.`,
      hypothesis:
        'Longer end-to-end delivery times may reflect longer kitchen prep queues, wider hyperlocal zone radii, or rider wait times prior to pickup—timestamps alone cannot isolate prep vs transit.',
      recommendation:
        slowest.validDeliveries < 30
          ? `Collect >= 30 valid deliveries with separate kitchen-ready timestamps in ${slowest.city} before re-configuring zones or dispatch rules.`
          : `Audit kitchen-ready vs rider-arrival timestamps in ${slowest.city} and pilot holding rider dispatch until orders approach kitchen readiness.`,
    });
  }

  if (peakHours.length > 0) {
    const topPeak = peakHours[0];
    const avgPerHour = totalHourlyOrders / 24;
    const multiplier = avgPerHour > 0 ? (topPeak.orderCount / avgPerHour).toFixed(1) : '1.0';
    questionE.push({
      id: 'rec_peak_hour',
      priority: 'HIGH',
      title: `Stage surge kitchen & rider capacity around ${topPeak.label} (${config.timezone})`,
      observation: `${topPeak.label} is the peak demand hour with ${topPeak.orderCount} distinct eligible orders (${topPeak.percentOfEligible}% of ${totalHourlyOrders} orders; ${multiplier}× the 24-hour average).`,
      hypothesis:
        'Concentrated meal-window demand spikes overload kitchen prep queues and create rider scarcity simultaneously.',
      recommendation:
        `Pre-stage rider availability 20 minutes prior to ${topPeak.label} and display KitchenSync prep-adjusted delivery windows during this hour.`,
    });
  }

  if (questionC.determinable && questionC.lateRatePercent !== null && questionC.lateRatePercent > 0) {
    const worstCity = questionC.byCity[0];
    questionE.push({
      id: 'rec_late_deliveries',
      priority: questionC.lateRatePercent >= 15 ? 'HIGH' : 'MEDIUM',
      title: 'Reduce late-delivery variance against promised windows',
      observation: `${questionC.lateCount} of ${questionC.deliveriesWithDeadline} deliveries with deadlines (${questionC.lateRatePercent}%) arrived late, averaging ${questionC.avgMinutesLateAmongLate ?? 0} min past deadline (median ${questionC.medianMinutesLateAmongLate ?? 0} min).${worstCity ? ` Highest late rate observed in ${worstCity.group}: ${worstCity.lateRatePercent}% (${worstCity.lateCount}/${worstCity.deliveriesWithDeadline}).` : ''}`,
      hypothesis:
        'Static delivery promises may underestimate kitchen queue backlog during peak hours or underestimate zone transit.',
      recommendation:
        'Replace static delivery promises with queue-aware KitchenSync windows and trigger proactive customer alerts when prep exceeds baseline.',
    });
  } else {
    questionE.push({
      id: 'rec_missing_sla',
      priority: 'HIGH',
      title: 'Capture promised_delivery_at timestamps on every order',
      observation: `Lateness could not be measured (${questionC.deliveriesWithDeadline} deliveries had usable deadlines out of ${questionC.eligibleCompletedDeliveries} completed deliveries).`,
      hypothesis: 'Upstream checkout logs are omitting promised SLA snapshots at order placement.',
      recommendation:
        'Enforce persistence of promised_delivery_at at checkout so SLA adherence and TrustTrace late-delivery claims can be audited.',
    });
  }

  if (qualifying.length > 0) {
    const leader = qualifying[0];
    questionE.push({
      id: 'rec_top_restaurants',
      priority: 'MONITOR',
      title: `Benchmark packaging & reliability practices from ${leader.restaurant}`,
      observation: `${leader.restaurant} leads qualifying kitchens with ${leader.avgRating?.toFixed(2)} avg rating across ${leader.validRatings} valid ratings (${leader.eligibleOrders} distinct orders; ${leader.ratingCoveragePercent}% rating coverage).`,
      hypothesis:
        'Consistent packaging quality, accurate allergen/portion expectations, and predictable prep cadence may contribute to higher ratings, though unmeasured factors (cuisine price, customer mix) also play a role.',
      recommendation:
        'Review prep-variance and packaging feedback across top-rated partners and verify low-coverage kitchens prompt customers consistently for post-delivery ratings.',
    });
  }

  const totalMissingTimestamps =
    cleaning.profile.invalidOrderTimeCount +
    cleaning.profile.invalidDeliveredAtCount +
    cleaning.profile.negativeDurationCount;
  if (totalMissingTimestamps > 0 || cleaning.profile.totalDuplicateExtraRows > 0) {
    questionE.push({
      id: 'rec_data_hygiene',
      priority: 'MEDIUM',
      title: 'Fix upstream ingestion duplicates and timestamp anomalies',
      observation: `Profiling detected ${cleaning.profile.totalDuplicateExtraRows} duplicate rows, ${cleaning.profile.negativeDurationCount} negative delivery durations, and ${cleaning.profile.invalidOrderTimeCount + cleaning.profile.invalidDeliveredAtCount} invalid timestamps.`,
      hypothesis:
        'Retry loops without idempotency keys or mixed client/server timezone strings may be corrupting raw delivery logs.',
      recommendation:
        'Enforce idempotency keys on order creation and store UTC ISO-8601 timestamps alongside explicit local timezone metadata.',
    });
  }

  return {
    filteredEligibleCount: filtered.length,
    filteredCompletedCount: completed.length,
    availableCities,
    availableRestaurants,
    questionA: {
      topCity: rankings[0] ?? null,
      rankings,
      uncleanedRankings,
      sensitivityNote,
    },
    questionB: {
      unitOfAnalysis: filters.includeNonCompletedInHourly
        ? 'Distinct eligible order_ids across all statuses'
        : 'Distinct eligible completed order_ids',
      totalEligibleOrders: totalHourlyOrders,
      peakHours,
      hourly,
    },
    questionC,
    questionD: {
      minEligibleOrdersRequired: MIN_ORDERS_FOR_RATING,
      tieBreakingRules: [
        '1. Higher average valid rating (missing ratings excluded, never zero)',
        '2. Higher count of valid rated orders',
        '3. Higher rating coverage percentage (valid ratings / eligible orders)',
        '4. Alphabetical restaurant name',
      ],
      topThree: qualifying,
      allRestaurantsDiagnostic,
      qualificationNotice,
    },
    questionE,
  };
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) before exporting CSV.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportCleanedDatasetCsv(records: CleanedOrderRecord[]): string {
  const header = [
    'order_id',
    'city',
    'restaurant',
    'normalized_status',
    'order_time_iso',
    'local_hour',
    'delivered_at_iso',
    'duration_minutes',
    'has_valid_duration',
    'promised_at_iso',
    'lateness_minutes',
    'is_late',
    'valid_rating',
    'flags',
  ].join(',');

  const lines = records.map((r) =>
    [
      sanitizeCsvCell(r.orderId),
      sanitizeCsvCell(r.city ?? ''),
      sanitizeCsvCell(r.restaurant ?? ''),
      sanitizeCsvCell(r.normalizedStatus),
      sanitizeCsvCell(r.orderTime ? r.orderTime.toISOString() : ''),
      sanitizeCsvCell(r.localHour ?? ''),
      sanitizeCsvCell(r.deliveredAt ? r.deliveredAt.toISOString() : ''),
      sanitizeCsvCell(r.durationMinutes ?? ''),
      sanitizeCsvCell(r.hasValidDuration),
      sanitizeCsvCell(r.promisedAt ? r.promisedAt.toISOString() : ''),
      sanitizeCsvCell(r.latenessMinutes ?? ''),
      sanitizeCsvCell(r.isLate === null ? '' : r.isLate),
      sanitizeCsvCell(r.validRating ?? ''),
      sanitizeCsvCell(r.flags.join('; ')),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function exportCleaningLogCsv(log: CleaningLogEntry[]): string {
  const header = ['row_number', 'order_id', 'rule', 'outcome', 'reason'].join(',');
  const lines = log.map((l) =>
    [
      sanitizeCsvCell(l.rowNumber),
      sanitizeCsvCell(l.orderId),
      sanitizeCsvCell(l.rule),
      sanitizeCsvCell(l.outcome),
      sanitizeCsvCell(l.reason),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function exportExecutiveSummaryMarkdown(
  cleaning: CleaningResult,
  report: IntelligenceReport,
  config: CleaningConfig,
): string {
  const p = cleaning.profile;
  const lines: string[] = [
    '# FoodFlow Data Intelligence Summary Report',
    `Generated: ${new Date().toISOString()} | Timezone: ${config.timezone}`,
    '',
    '## 1. Data Quality & Profiling',
    `- Raw rows: ${p.totalRows} | Distinct order IDs: ${p.distinctOrderIds}`,
    `- Duplicate groups: ${p.duplicateOrderIdGroups.length} (${p.totalDuplicateExtraRows} extra rows)`,
    `- Negative durations flagged: ${p.negativeDurationCount} | Invalid timestamps: ${p.invalidOrderTimeCount + p.invalidDeliveredAtCount}`,
    `- Out-of-range ratings flagged: ${p.outOfRangeRatingCount} | Non-numeric ratings: ${p.nonNumericRatingCount}`,
    `- Date coverage: ${p.dateCoverage.coverageNote}`,
    `- Cleaning summary: Retained=${cleaning.summary.retainedCount}, Excluded=${cleaning.summary.excludedCount}, Flagged=${cleaning.summary.flaggedCount}, Unresolved=${cleaning.summary.unresolvedCount}`,
    '',
    '## 2. Key Business Insights (Questions A–D)',
    `- **Question A (City Delivery Time)**: ${report.questionA.topCity ? `${report.questionA.topCity.city} highest at ${report.questionA.topCity.avgMinutes} min avg (median ${report.questionA.topCity.medianMinutes} min, n=${report.questionA.topCity.validDeliveries}).` : 'No valid completed deliveries.'}`,
    `  - ${report.questionA.sensitivityNote}`,
    `- **Question B (Peak Order Hour)**: ${report.questionB.peakHours.length > 0 ? report.questionB.peakHours.map((h) => `${h.label} (${h.orderCount} orders, ${h.percentOfEligible}%)`).join(', ') : 'None'} across ${report.questionB.totalEligibleOrders} distinct orders.`,
    `- **Question C (Late Deliveries)**: ${report.questionC.determinable ? `${report.questionC.lateCount}/${report.questionC.deliveriesWithDeadline} (${report.questionC.lateRatePercent}%) late; avg ${report.questionC.avgMinutesLateAmongLate ?? 0} min late.` : report.questionC.disclosure}`,
    `- **Question D (Top 3 Restaurants, >=10 eligible orders)**: ${report.questionD.topThree.length > 0 ? report.questionD.topThree.map((r) => `#${r.rank} ${r.restaurant}: ${r.avgRating?.toFixed(2)} (${r.validRatings}/${r.eligibleOrders} rated)`).join('; ') : report.questionD.qualificationNotice}`,
    '',
    '## 3. Prioritised Operational Actions (Question E)',
    ...report.questionE.map(
      (rec, i) =>
        `${i + 1}. **[${rec.priority}] ${rec.title}**\n   - *Observation*: ${rec.observation}\n   - *Hypothesis*: ${rec.hypothesis}\n   - *Action*: ${rec.recommendation}`,
    ),
  ];
  return lines.join('\n');
}
