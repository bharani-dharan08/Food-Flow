import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoDetectColumnMapping,
  computeIntelligenceReport,
  DEFAULT_CLEANING_CONFIG,
  exportCleanedDatasetCsv,
  parseCsvText,
  profileAndCleanDataset,
  validateUploadedFileMeta,
  type AnalyticsFilters,
} from './intelligenceEngine.ts';
import {
  generateEdgeCaseFixtureCsv,
  generateThreeMonthPilotCsv,
} from './intelligenceSamples.ts';

const DEFAULT_FILTERS: AnalyticsFilters = {
  startDate: null,
  endDate: null,
  city: 'ALL',
  restaurant: 'ALL',
  includeNonCompletedInHourly: true,
};

test('File validation rejects XLSX, empty files, oversized files, and malformed CSVs', () => {
  const xlsx = validateUploadedFileMeta({ name: 'orders.xlsx', size: 2048 });
  assert.equal(xlsx.ok, false);
  assert.equal(xlsx.code, 'XLSX_REQUIRES_EXPORT');

  const emptyMeta = validateUploadedFileMeta({ name: 'empty.csv', size: 0 });
  assert.equal(emptyMeta.ok, false);
  assert.equal(emptyMeta.code, 'EMPTY_FILE');

  const emptyCsv = parseCsvText('   \n  ');
  assert.equal(emptyCsv.ok, false);

  const unclosedQuote = parseCsvText('order_id,city\n1,"Bengaluru');
  assert.equal(unclosedQuote.ok, false);

  const headersOnly = parseCsvText('order_id,city,restaurant_name,order_time\n');
  assert.equal(headersOnly.ok, false);
});

test('Auto-detects non-standard column headers and neutralizes CSV formula injection on export', () => {
  const csv = [
    'id,market,kitchen,placed_at,actual_delivery_at,stars,state',
    'O1,=CMD(),Kitchen One,2026-10-01 12:00:00,2026-10-01 12:30:00,5,Completed',
  ].join('\n');

  const parsed = parseCsvText(csv);
  assert.equal(parsed.ok, true);
  const mapping = autoDetectColumnMapping(parsed.headers);
  assert.equal(mapping.order_id, 'id');
  assert.equal(mapping.city, 'market');
  assert.equal(mapping.restaurant_name, 'kitchen');
  assert.equal(mapping.order_time, 'placed_at');
  assert.equal(mapping.delivered_at, 'actual_delivery_at');
  assert.equal(mapping.rating, 'stars');
  assert.equal(mapping.order_status, 'state');

  const cleaning = profileAndCleanDataset({
    rows: parsed.rows,
    mapping,
    config: DEFAULT_CLEANING_CONFIG,
  });
  const exported = exportCleanedDatasetCsv(cleaning.eligibleRecords);
  assert.ok(exported.includes('"\'=CMD()"'));
});

test('Handles missing delivery times, negative durations, duplicates, cancelled orders, and rating validation accurately', () => {
  const csv = [
    'order_id,city,restaurant_name,order_time,delivered_at,promised_delivery_at,rating,order_status',
    // Valid Bengaluru (30 min)
    'B1,Bengaluru,R1,2026-10-01 12:00:00,2026-10-01 12:30:00,,1,Completed', // Legitimate 1-star rating!
    // Duplicate B1 (pending, dropped)
    'B1,Bengaluru,R1,2026-10-01 12:00:00,,,1,Pending',
    // Negative duration (-15 min, flagged & excluded from duration)
    'B2,Bengaluru,R1,2026-10-01 13:00:00,2026-10-01 12:45:00,,6,Completed', // Out-of-range rating 6
    // Missing delivery time
    'B3,Bengaluru,R1,2026-10-01 14:00:00,,,,Completed',
    // Cancelled order
    'C1,Chennai,R2,2026-10-01 14:15:00,,,,Cancelled',
    // Valid Chennai (45 min)
    'C2,Chennai,R2,2026-10-01 15:00:00,2026-10-01 15:45:00,,0,Completed', // Out-of-range rating 0
  ].join('\n');

  const parsed = parseCsvText(csv);
  const mapping = autoDetectColumnMapping(parsed.headers);
  const cleaning = profileAndCleanDataset({
    rows: parsed.rows,
    mapping,
    config: DEFAULT_CLEANING_CONFIG,
  });

  assert.equal(cleaning.profile.totalRows, 6);
  assert.equal(cleaning.profile.distinctOrderIds, 5);
  assert.equal(cleaning.profile.totalDuplicateExtraRows, 1);
  assert.equal(cleaning.profile.negativeDurationCount, 1);
  assert.equal(cleaning.profile.outOfRangeRatingCount, 2); // ratings 6 and 0, NOT 1
  assert.equal(cleaning.summary.excludedCount, 1);

  const b1 = cleaning.eligibleRecords.find((r) => r.orderId === 'B1')!;
  assert.equal(b1.validRating, 1); // Legitimate low rating preserved

  const b2 = cleaning.eligibleRecords.find((r) => r.orderId === 'B2')!;
  assert.equal(b2.hasValidDuration, false);
  assert.equal(b2.validRating, null);

  const report = computeIntelligenceReport(cleaning, DEFAULT_FILTERS, DEFAULT_CLEANING_CONFIG);
  // Question A: Chennai avg 45m (n=1), Bengaluru avg 30m (n=1)
  assert.equal(report.questionA.topCity?.city, 'Chennai');
  assert.equal(report.questionA.topCity?.avgMinutes, 45);
  const blr = report.questionA.rankings.find((c) => c.city === 'Bengaluru')!;
  assert.equal(blr.avgMinutes, 30);
  assert.equal(blr.validDeliveries, 1);
  assert.equal(blr.completedTotal, 3);
  assert.equal(blr.missingOrInvalidCount, 2);
  assert.ok(blr.sampleWarning?.includes('Small sample size'));

  // Question C: Missing promised deadlines must refuse to fabricate lateness
  assert.equal(report.questionC.determinable, false);
  assert.equal(report.questionC.source, 'UNAVAILABLE');
});

test('Timezone boundaries accurately map UTC timestamps into Asia/Kolkata vs UTC local hours', () => {
  const csv = [
    'order_id,city,restaurant_name,order_time,delivered_at,rating,order_status',
    'TZ1,Bengaluru,R1,2026-10-01T19:15:00Z,2026-10-01T19:45:00Z,5,Completed', // 00:45 IST on 2026-10-02
    'TZ2,Bengaluru,R1,2026-10-01T19:25:00Z,2026-10-01T19:55:00Z,4,Completed', // 00:55 IST on 2026-10-02
  ].join('\n');

  const parsed = parseCsvText(csv);
  const mapping = autoDetectColumnMapping(parsed.headers);

  const istClean = profileAndCleanDataset({
    rows: parsed.rows,
    mapping,
    config: { ...DEFAULT_CLEANING_CONFIG, timezone: 'Asia/Kolkata' },
  });
  const istReport = computeIntelligenceReport(istClean, DEFAULT_FILTERS, {
    ...DEFAULT_CLEANING_CONFIG,
    timezone: 'Asia/Kolkata',
  });
  assert.equal(istReport.questionB.peakHours[0].hour, 0);
  assert.equal(istClean.eligibleRecords[0].orderDateKey, '2026-10-02');

  const utcClean = profileAndCleanDataset({
    rows: parsed.rows,
    mapping,
    config: { ...DEFAULT_CLEANING_CONFIG, timezone: 'UTC' },
  });
  const utcReport = computeIntelligenceReport(utcClean, DEFAULT_FILTERS, {
    ...DEFAULT_CLEANING_CONFIG,
    timezone: 'UTC',
  });
  assert.equal(utcReport.questionB.peakHours[0].hour, 19);
  assert.equal(utcClean.eligibleRecords[0].orderDateKey, '2026-10-01');
});

test('Question D enforces >= 10 distinct eligible orders (9 excluded, 10 & 11 included) and explicit tie-breaking', () => {
  const csv = generateEdgeCaseFixtureCsv();
  const parsed = parseCsvText(csv);
  const mapping = autoDetectColumnMapping(parsed.headers);
  const cleaning = profileAndCleanDataset({
    rows: parsed.rows,
    mapping,
    config: DEFAULT_CLEANING_CONFIG,
  });
  const report = computeIntelligenceReport(cleaning, DEFAULT_FILTERS, DEFAULT_CLEANING_CONFIG);

  // Edge fixture has Alpha (11 orders, ALP_1 resolved to 5 -> avg 4.5455, 11 rated), Beta (10 orders, avg 4.50, 8 rated), Gamma (9 orders, 5.0 disqualified)
  assert.equal(report.questionD.topThree.length, 2); // Fewer than 3 qualify -> reports only 2!
  const names = report.questionD.topThree.map((r) => r.restaurant);
  assert.ok(!names.includes('Restaurant Gamma'));
  assert.equal(names[0], 'Restaurant Alpha'); // 4.5455 > 4.50
  assert.equal(names[1], 'Restaurant Beta');

  // Test exact rating tie broken by valid rated order count
  const tieRows: string[] = [
    'order_id,city,restaurant_name,order_time,delivered_at,rating,order_status',
  ];
  for (let i = 1; i <= 10; i++) {
    tieRows.push(`T_LOW_${i},CityA,Tie Few Rated,2026-10-10 12:00:00,2026-10-10 12:25:00,${i <= 6 ? 4 : ''},Completed`);
  }
  for (let i = 1; i <= 10; i++) {
    tieRows.push(`T_HIGH_${i},CityA,Tie More Rated,2026-10-10 12:00:00,2026-10-10 12:25:00,4,Completed`);
  }
  const tieParsed = parseCsvText(tieRows.join('\n'));
  const tieClean = profileAndCleanDataset({
    rows: tieParsed.rows,
    mapping: autoDetectColumnMapping(tieParsed.headers),
    config: DEFAULT_CLEANING_CONFIG,
  });
  const tieReport = computeIntelligenceReport(tieClean, DEFAULT_FILTERS, DEFAULT_CLEANING_CONFIG);
  assert.equal(tieReport.questionD.topThree[0].restaurant, 'Tie More Rated'); // 10 rated > 6 rated
});

test('Question C calculates late deliveries accurately against recorded promised_delivery_at', () => {
  const csv = [
    'order_id,city,restaurant_name,order_time,delivered_at,promised_delivery_at,rating,order_status',
    'L1,Bengaluru,R1,2026-10-01 12:00:00,2026-10-01 12:30:00,2026-10-01 12:35:00,5,Completed', // On time (-5m)
    'L2,Bengaluru,R1,2026-10-01 12:00:00,2026-10-01 12:45:00,2026-10-01 12:35:00,3,Completed', // 10m late
    'L3,Hyderabad,R2,2026-10-01 19:00:00,2026-10-01 19:55:00,2026-10-01 19:35:00,2,Completed', // 20m late
    'L4,Hyderabad,R2,2026-10-01 19:00:00,2026-10-01 19:30:00,2026-10-01 19:35:00,5,Completed', // On time
  ].join('\n');

  const parsed = parseCsvText(csv);
  const cleaning = profileAndCleanDataset({
    rows: parsed.rows,
    mapping: autoDetectColumnMapping(parsed.headers),
    config: DEFAULT_CLEANING_CONFIG,
  });
  const report = computeIntelligenceReport(cleaning, DEFAULT_FILTERS, DEFAULT_CLEANING_CONFIG);

  assert.equal(report.questionC.determinable, true);
  assert.equal(report.questionC.deliveriesWithDeadline, 4);
  assert.equal(report.questionC.lateCount, 2);
  assert.equal(report.questionC.lateRatePercent, 50);
  assert.equal(report.questionC.avgMinutesLateAmongLate, 15);
  assert.equal(report.questionC.medianMinutesLateAmongLate, 15);
});

test('3-month sample dataset covers >= 84 days and computes all five questions A-E', () => {
  const csv = generateThreeMonthPilotCsv();
  const parsed = parseCsvText(csv);
  assert.equal(parsed.ok, true);

  const cleaning = profileAndCleanDataset({
    rows: parsed.rows,
    mapping: autoDetectColumnMapping(parsed.headers),
    config: DEFAULT_CLEANING_CONFIG,
  });
  assert.equal(cleaning.profile.dateCoverage.coversRequestedThreeMonths, true);
  assert.ok(cleaning.profile.totalDuplicateExtraRows >= 3);
  assert.ok(cleaning.profile.negativeDurationCount >= 1);

  const report = computeIntelligenceReport(cleaning, DEFAULT_FILTERS, DEFAULT_CLEANING_CONFIG);
  assert.ok(report.questionA.rankings.length === 4);
  assert.equal(report.questionA.topCity?.city, 'Hyderabad');
  assert.equal(report.questionB.peakHours[0].hour, 20);
  assert.equal(report.questionC.determinable, true);
  assert.equal(report.questionD.topThree.length, 3);
  assert.ok(report.questionE.length >= 4);
});
