/**
 * Synthetic & edge-case CSV dataset generators for testing and exploring the
 * FoodFlow Data Intelligence Engine without hardcoding dashboard metrics.
 */

export function generateThreeMonthPilotCsv(): string {
  const rows: string[] = [
    'order_id,city,restaurant_name,order_placed_at,delivered_at,promised_delivery_at,rating,order_status',
  ];

  const cities = [
    { name: 'Bengaluru', baseDur: 34, lateBias: 4, countShare: 0.42 },
    { name: 'Hyderabad', baseDur: 41, lateBias: 9, countShare: 0.28 },
    { name: 'Chennai', baseDur: 29, lateBias: 2, countShare: 0.20 },
    { name: 'Pune', baseDur: 37, lateBias: 5, countShare: 0.10 },
  ];

  const restaurantsByCity: Record<string, string[]> = {
    Bengaluru: ['Annapoorna Tiffin', 'Foxtail & Hearth', 'Tandoor & Grain'],
    Hyderabad: ['Deccan Spice Pot', 'Charminar Millet Kitchen'],
    Chennai: ['Mylapore Filter Kitchen', 'Marina Coastal Bowl'],
    Pune: ['Sahyadri Homestyle'],
  };

  const hoursPattern = [12, 13, 13, 19, 19, 20, 20, 20, 21, 9, 14, 18, 22, 8];
  const startUtc = Date.UTC(2026, 8, 15, 3, 30, 0); // 2026-09-15 ~09:00 IST

  let seq = 1001;
  for (let day = 0; day < 92; day++) {
    // 2-3 orders per day -> ~210 rows spanning 92 days (3 full months)
    const dailyOrders = day % 3 === 0 ? 3 : 2;
    for (let j = 0; j < dailyOrders; j++) {
      const orderId = `FF_3M_${seq++}`;
      const rPick = (day * 7 + j * 3) % 100;
      let cityIdx = 0;
      if (rPick >= 42 && rPick < 70) cityIdx = 1;
      else if (rPick >= 70 && rPick < 90) cityIdx = 2;
      else if (rPick >= 90) cityIdx = 3;

      const cityObj = cities[cityIdx];
      const rests = restaurantsByCity[cityObj.name];
      const restName = rests[(day + j) % rests.length];
      const localHour = hoursPattern[(day + j * 2) % hoursPattern.length];

      // Construct Asia/Kolkata timestamp string
      const baseDate = new Date(startUtc + day * 86_400_000);
      const yyyy = baseDate.getUTCFullYear();
      const mm = String(baseDate.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(baseDate.getUTCDate()).padStart(2, '0');
      const hh = String(localHour).padStart(2, '0');
      const min = String((seq * 11) % 60).padStart(2, '0');
      const orderTimeStr = `${yyyy}-${mm}-${dd}T${hh}:${min}:00+05:30`;
      const orderMs = Date.parse(orderTimeStr);

      // Inject controlled real-world anomalies transparently for Data Profiling & Cleaning
      if (seq % 47 === 0) {
        // Cancelled order
        rows.push(`${orderId},${cityObj.name},${restName},${orderTimeStr},,, ,Cancelled`);
        continue;
      }
      if (seq % 61 === 0) {
        // Negative duration anomaly
        const badDeliv = new Date(orderMs - 14 * 60_000).toISOString();
        const promised = new Date(orderMs + 35 * 60_000).toISOString();
        rows.push(`${orderId},${cityObj.name},${restName},${orderTimeStr},${badDeliv},${promised},4,Completed`);
        continue;
      }
      if (seq % 53 === 0) {
        // Completed missing delivery time & out-of-range rating
        const promised = new Date(orderMs + 35 * 60_000).toISOString();
        rows.push(`${orderId},${cityObj.name},${restName},${orderTimeStr},,${promised},7,Completed`);
        continue;
      }

      const promisedMins = 35;
      const noise = ((seq * 13) % 19) - 6; // -6 to +12
      const peakExtra = localHour === 20 ? 7 : 0;
      const actualDur = Math.max(14, cityObj.baseDur + noise + peakExtra + (seq % 5 === 0 ? cityObj.lateBias : -3));
      const deliveredStr = new Date(orderMs + actualDur * 60_000).toISOString();
      const promisedStr = new Date(orderMs + promisedMins * 60_000).toISOString();

      let ratingVal = '';
      if (seq % 4 !== 0) {
        if (restName.includes('Mylapore') || restName.includes('Annapoorna')) {
          ratingVal = seq % 9 === 0 ? '4' : '5';
        } else if (restName.includes('Charminar')) {
          ratingVal = seq % 3 === 0 ? '1' : '3'; // legitimate low 1-star ratings
        } else {
          ratingVal = String(3 + (seq % 3));
        }
      }

      rows.push(`${orderId},${cityObj.name},${restName},${orderTimeStr},${deliveredStr},${promisedStr},${ratingVal},Delivered`);

      // Inject 3 duplicate rows
      if (seq === 1020 || seq === 1090 || seq === 1150) {
        rows.push(`${orderId},${cityObj.name},${restName},${orderTimeStr},${deliveredStr},${promisedStr},${ratingVal},Delivered`);
      }
    }
  }

  return rows.join('\n');
}

export function generateEdgeCaseFixtureCsv(): string {
  const rows: string[] = [
    'order_id,city,restaurant_name,order_time,delivered_at,promised_delivery_at,rating,order_status',
  ];
  const baseDay = '2026-10-05';
  // Restaurant Alpha: 11 eligible orders, avg rating 4.50
  for (let i = 1; i <= 11; i++) {
    const rating = i % 2 === 0 ? '5' : '4';
    const orderT = `${baseDay} 19:${String(i).padStart(2, '0')}:00`;
    const delivT = `${baseDay} 19:${String(i + 30).padStart(2, '0')}:00`;
    rows.push(`ALP_${i},Bengaluru,Restaurant Alpha,${orderT},${delivT},, ${rating},Completed`);
  }
  // Restaurant Beta: 10 eligible orders, avg rating 4.50 (tied avg with Alpha, fewer rated orders -> breaks tie)
  for (let i = 1; i <= 10; i++) {
    const rating = i <= 8 ? (i % 2 === 0 ? '5' : '4') : '';
    const orderT = `2026-10-06 13:${String(i).padStart(2, '0')}:00`;
    const delivT = `2026-10-06 13:${String(i + 40).padStart(2, '0')}:00`;
    rows.push(`BET_${i},Hyderabad,Restaurant Beta,${orderT},${delivT},,${rating},Completed`);
  }
  // Restaurant Gamma: 9 eligible orders, avg rating 5.0 (disqualified: < 10)
  for (let i = 1; i <= 9; i++) {
    rows.push(
      `GAM_${i},Chennai,Restaurant Gamma,2026-10-07 20:${String(i).padStart(2, '0')}:00,2026-10-07 20:${String(i + 20).padStart(2, '0')}:00,,5,Delivered`,
    );
  }
  // Anomalies: duplicate on Alpha, negative duration, missing delivery time, out-of-range rating, cancelled, timezone boundary
  rows.push(`ALP_1,Bengaluru,Restaurant Alpha,${baseDay} 19:01:00,${baseDay} 19:31:00,,5,Completed`);
  rows.push(`ERR_NEG,Hyderabad,Anomaly Test Kitchen,2026-10-08 14:30:00,2026-10-08 14:15:00,,1,Completed`);
  rows.push(`ERR_MISS,Chennai,Anomaly Test Kitchen,2026-10-08 15:00:00,,,6,Completed`);
  rows.push(`CANC_1,Pune,Small Sample Kitchen,2026-10-08T19:00:00Z,,,,Cancelled`);

  return rows.join('\n');
}
