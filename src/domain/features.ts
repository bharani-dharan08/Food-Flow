import type {
  DietaryType,
  GroupOrder,
  MealPlan,
  MealPlanSlot,
  MenuItem,
  PlatformSettings,
  RefundRequest,
  Restaurant,
  SupportCategory,
  SurplusListing,
  Order,
} from './types';
import { estimateDeliveryWindow } from './kitchensync.ts';

export interface MealPlanPreferences {
  dailyBudgetPaise: number;
  mealTimes: Array<'Breakfast' | 'Lunch' | 'Dinner'>;
  cuisines: string[];
  dietaryPreference: DietaryType | 'any';
  allergensToAvoid: string[];
  excludedRestaurantIds: string[];
  maxDeliveryMinutes: number;
}

export function generateDeterministicMealPlan(params: {
  customerUid: string;
  menus: MenuItem[];
  restaurants: Restaurant[];
  prefs: MealPlanPreferences;
  settings: Pick<PlatformSettings, 'platformFeePaise' | 'gstRatePercent'>;
  nowIso: string;
}): MealPlan {
  const { customerUid, menus, restaurants, prefs, settings, nowIso } = params;
  const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));
  const avoidLower = new Set(prefs.allergensToAvoid.map((a) => a.trim().toLowerCase()));
  const cuisineFilter = new Set(prefs.cuisines.map((c) => c.trim().toLowerCase()));

  const eligibleCandidates = menus
    .map((item) => {
      const rest = restaurantMap.get(item.restaurantId);
      if (!rest || rest.status !== 'approved' || !rest.isOpen) return null;
      if (prefs.excludedRestaurantIds.includes(rest.id)) return null;
      if (!item.isAvailable || item.stockCount <= 0) return null;

      if (cuisineFilter.size > 0 && !cuisineFilter.has(rest.cuisine.toLowerCase())) {
        return null;
      }

      if (prefs.dietaryPreference !== 'any') {
        if (prefs.dietaryPreference === 'vegan' && item.dietaryType !== 'vegan') return null;
        if (
          prefs.dietaryPreference === 'veg' &&
          item.dietaryType !== 'veg' &&
          item.dietaryType !== 'vegan'
        ) {
          return null;
        }
        if (
          prefs.dietaryPreference === 'eggetarian' &&
          item.dietaryType === 'non-veg'
        ) {
          return null;
        }
      }

      const hasBlockedAllergen = item.allergens.some((a) =>
        avoidLower.has(a.trim().toLowerCase()),
      );
      if (hasBlockedAllergen) return null;

      const eta = estimateDeliveryWindow({
        restaurant: rest,
        items: [item],
      });
      if (eta.maxMinutes > prefs.maxDeliveryMinutes) return null;

      const taxable = item.pricePaise + rest.packagingFeePaise;
      const gst = Math.round((taxable * settings.gstRatePercent) / 100);
      const estimatedFinalPricePaise =
        taxable + gst + rest.deliveryFeePaise + settings.platformFeePaise;

      return { item, rest, eta, estimatedFinalPricePaise };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.estimatedFinalPricePaise - b.estimatedFinalPricePaise);

  const slots: MealPlanSlot[] = [];
  let remainingBudget = prefs.dailyBudgetPaise;
  const usedIds = new Set<string>();

  for (let i = 0; i < prefs.mealTimes.length; i++) {
    const mealTime = prefs.mealTimes[i];
    const remainingSlots = prefs.mealTimes.length - i;
    const perSlotTarget = Math.floor(remainingBudget / Math.max(1, remainingSlots));

    // Prefer items matching meal time category keywords, falling back to any under per-slot budget
    const preferredMatch = eligibleCandidates.find((c) => {
      if (usedIds.has(c.item.id) || c.estimatedFinalPricePaise > remainingBudget) return false;
      const cat = c.item.category.toLowerCase();
      if (mealTime === 'Breakfast') return cat.includes('breakfast') || cat.includes('tiffin') || cat.includes('bakery');
      if (mealTime === 'Lunch') return cat.includes('thali') || cat.includes('bowl') || cat.includes('curry') || cat.includes('rice');
      return c.estimatedFinalPricePaise <= perSlotTarget + 5000;
    });

    const fallbackMatch = eligibleCandidates.find(
      (c) => !usedIds.has(c.item.id) && c.estimatedFinalPricePaise <= remainingBudget,
    );

    const chosen = preferredMatch ?? fallbackMatch ?? eligibleCandidates[0];
    if (!chosen) continue;

    if (chosen.estimatedFinalPricePaise <= remainingBudget) {
      remainingBudget -= chosen.estimatedFinalPricePaise;
    }
    usedIds.add(chosen.item.id);

    slots.push({
      slotId: `${mealTime.toLowerCase()}-${i}`,
      mealTime,
      menuItemId: chosen.item.id,
      menuItemName: chosen.item.name,
      restaurantId: chosen.rest.id,
      restaurantName: chosen.rest.name,
      dietaryType: chosen.item.dietaryType,
      allergens: chosen.item.allergens,
      allergenVerified: chosen.item.allergenVerified,
      estimatedFinalPricePaise: chosen.estimatedFinalPricePaise,
      prepMinutes: chosen.eta.maxMinutes,
      skipped: false,
      explanation: chosen.item.allergenVerified
        ? `Restaurant-verified allergen metadata (${chosen.item.allergens.length ? chosen.item.allergens.join(', ') : 'none listed'}).`
        : 'Allergen data is unverified or self-reported; confirm directly with kitchen if you have severe allergies.',
    });
  }

  const estimatedTotalPaise = slots.reduce(
    (sum, s) => (s.skipped ? sum : sum + s.estimatedFinalPricePaise),
    0,
  );

  return {
    id: `plan_${Date.now()}`,
    customerUid,
    title: `Daily Meal Plan (${prefs.dietaryPreference === 'any' ? 'All diets' : prefs.dietaryPreference})`,
    dailyBudgetPaise: prefs.dailyBudgetPaise,
    estimatedTotalPaise,
    slots,
    preferencesSummary: `${prefs.mealTimes.join(', ')} · Max ${prefs.maxDeliveryMinutes}m delivery`,
    updatedAt: nowIso,
  };
}

export function calculatePoolMemberShares(params: {
  group: GroupOrder;
  baseDeliveryFeePaise: number;
}): {
  perMemberDeliveryPaise: number;
  savingsPerMemberPaise: number;
  totalPoolSubtotalPaise: number;
  batchRecommended: boolean;
  batchReason: string;
} {
  const { group, baseDeliveryFeePaise } = params;
  const activeMembers = group.members.filter((m) => m.itemCount > 0);
  const count = Math.max(1, activeMembers.length);
  const perMemberDeliveryPaise = Math.round(baseDeliveryFeePaise / count);
  const savingsPerMemberPaise = Math.max(0, baseDeliveryFeePaise - perMemberDeliveryPaise);
  const totalPoolSubtotalPaise = activeMembers.reduce((s, m) => s + m.subtotalPaise, 0);

  const batchRecommended = count >= 2;
  const batchReason = batchRecommended
    ? `Compatible pickup at ${group.restaurantName} & shared drop zone (${group.neighbourhood}). Simulated split reduces delivery share from ₹${(baseDeliveryFeePaise / 100).toFixed(0)} to ₹${(perMemberDeliveryPaise / 100).toFixed(0)} per member.`
    : 'Add at least 1 more participant in this neighbourhood to unlock shared delivery cost splitting.';

  return {
    perMemberDeliveryPaise,
    savingsPerMemberPaise,
    totalPoolSubtotalPaise,
    batchRecommended,
    batchReason,
  };
}

export interface ProfitPilotItemMetric {
  menuItemId: string;
  name: string;
  unitsSold: number;
  grossSalesPaise: number;
  discountAllocatedPaise: number;
  netSalesPaise: number;
  estimatedIngredientCostPaise: number;
  estimatedPackagingCostPaise: number;
  estimatedVariablePlatformCostPaise: number;
  estimatedContributionMarginPaise: number;
  marginPercent: number;
  costAssumptionSource: string;
  costUpdatedAt: string;
}

export function calculateProfitPilotMetrics(params: {
  menus: MenuItem[];
  orders: Order[];
  variablePlatformRatePercent?: number;
}): ProfitPilotItemMetric[] {
  const { menus, orders, variablePlatformRatePercent = 4 } = params;

  const salesByItem = new Map<string, { units: number; gross: number; discount: number }>();
  for (const order of orders) {
    if (order.status === 'REJECTED' || order.status === 'CANCELLED') continue;
    const subtotal = Math.max(1, order.priceSnapshot.itemsSubtotalPaise);
    for (const line of order.priceSnapshot.items) {
      const prev = salesByItem.get(line.menuItemId) ?? { units: 0, gross: 0, discount: 0 };
      const proportionalDiscount = Math.round(
        (order.priceSnapshot.discountPaise * line.lineTotalPaise) / subtotal,
      );
      salesByItem.set(line.menuItemId, {
        units: prev.units + line.quantity,
        gross: prev.gross + line.lineTotalPaise,
        discount: prev.discount + proportionalDiscount,
      });
    }
  }

  return menus.map((item) => {
    const agg = salesByItem.get(item.id) ?? { units: 0, gross: 0, discount: 0 };
    const netSalesPaise = Math.max(0, agg.gross - agg.discount);
    const unitIngredient = item.ingredientCostPaise ?? Math.round(item.pricePaise * 0.38);
    const unitPackaging = item.packagingCostPaise ?? 1200;
    const estimatedIngredientCostPaise = unitIngredient * agg.units;
    const estimatedPackagingCostPaise = unitPackaging * agg.units;
    const estimatedVariablePlatformCostPaise = Math.round(
      (netSalesPaise * variablePlatformRatePercent) / 100,
    );
    const estimatedContributionMarginPaise =
      netSalesPaise -
      estimatedIngredientCostPaise -
      estimatedPackagingCostPaise -
      estimatedVariablePlatformCostPaise;
    const marginPercent =
      netSalesPaise > 0
        ? Math.round((estimatedContributionMarginPaise / netSalesPaise) * 1000) / 10
        : 0;

    return {
      menuItemId: item.id,
      name: item.name,
      unitsSold: agg.units,
      grossSalesPaise: agg.gross,
      discountAllocatedPaise: agg.discount,
      netSalesPaise,
      estimatedIngredientCostPaise,
      estimatedPackagingCostPaise,
      estimatedVariablePlatformCostPaise,
      estimatedContributionMarginPaise,
      marginPercent,
      costAssumptionSource:
        item.costAssumptionSource ?? 'Restaurant estimate (unaudited default 38% food cost)',
      costUpdatedAt: item.costUpdatedAt ?? item.updatedAt,
    };
  });
}

export function simulateDiscountWhatIf(params: {
  unitPricePaise: number;
  unitIngredientCostPaise: number;
  unitPackagingCostPaise: number;
  currentUnits: number;
  proposedDiscountPercent: number;
  projectedVolumeLiftPercent: number;
  variablePlatformRatePercent?: number;
}): {
  baselineMarginPaise: number;
  projectedMarginPaise: number;
  deltaPaise: number;
  projectedUnits: number;
} {
  const {
    unitPricePaise,
    unitIngredientCostPaise,
    unitPackagingCostPaise,
    currentUnits,
    proposedDiscountPercent,
    projectedVolumeLiftPercent,
    variablePlatformRatePercent = 4,
  } = params;

  const basePlatform = Math.round((unitPricePaise * variablePlatformRatePercent) / 100);
  const baselineUnitMargin =
    unitPricePaise - unitIngredientCostPaise - unitPackagingCostPaise - basePlatform;
  const baselineMarginPaise = baselineUnitMargin * currentUnits;

  const discountedPrice = Math.round(unitPricePaise * (1 - proposedDiscountPercent / 100));
  const simPlatform = Math.round((discountedPrice * variablePlatformRatePercent) / 100);
  const projectedUnits = Math.round(currentUnits * (1 + projectedVolumeLiftPercent / 100));
  const simUnitMargin =
    discountedPrice - unitIngredientCostPaise - unitPackagingCostPaise - simPlatform;
  const projectedMarginPaise = simUnitMargin * projectedUnits;

  return {
    baselineMarginPaise,
    projectedMarginPaise,
    deltaPaise: projectedMarginPaise - baselineMarginPaise,
    projectedUnits,
  };
}

export function generateProfitPilotCsv(metrics: ProfitPilotItemMetric[]): string {
  const header = [
    'Menu Item',
    'Units Sold',
    'Net Sales (INR)',
    'Est. Ingredient Cost (INR)',
    'Est. Packaging Cost (INR)',
    'Est. Variable Platform Cost (INR)',
    'Est. Contribution Margin (INR)',
    'Est. Margin %',
    'Cost Assumption Source',
    'Updated At',
  ].join(',');

  const rows = metrics.map((m) =>
    [
      `"${m.name.replace(/"/g, '""')}"`,
      m.unitsSold,
      (m.netSalesPaise / 100).toFixed(2),
      (m.estimatedIngredientCostPaise / 100).toFixed(2),
      (m.estimatedPackagingCostPaise / 100).toFixed(2),
      (m.estimatedVariablePlatformCostPaise / 100).toFixed(2),
      (m.estimatedContributionMarginPaise / 100).toFixed(2),
      m.marginPercent.toFixed(1),
      `"${m.costAssumptionSource.replace(/"/g, '""')}"`,
      m.costUpdatedAt,
    ].join(','),
  );

  return [header, ...rows].join('\n');
}

export function reserveSurplusListing(params: {
  listing: SurplusListing;
  quantityRequested: number;
  nowIso: string;
}):
  | { ok: true; updatedListing: SurplusListing }
  | { ok: false; code: 'EXPIRED' | 'UNAVAILABLE' | 'INVALID_QTY' | 'INSUFFICIENT_STOCK'; message: string } {
  const { listing, quantityRequested, nowIso } = params;

  if (!Number.isInteger(quantityRequested) || quantityRequested <= 0) {
    return {
      ok: false,
      code: 'INVALID_QTY',
      message: 'Reservation quantity must be a positive whole number.',
    };
  }

  if (Date.parse(listing.expiresAt) <= Date.parse(nowIso) || listing.status === 'EXPIRED') {
    return {
      ok: false,
      code: 'EXPIRED',
      message: 'This RescueWindow surplus listing has expired and cannot be reserved.',
    };
  }

  if (listing.status !== 'ACTIVE' || listing.quantityAvailable <= 0) {
    return {
      ok: false,
      code: 'UNAVAILABLE',
      message: 'This surplus meal is sold out or no longer active.',
    };
  }

  if (quantityRequested > listing.quantityAvailable) {
    return {
      ok: false,
      code: 'INSUFFICIENT_STOCK',
      message: `Only ${listing.quantityAvailable} surplus portion(s) remaining.`,
    };
  }

  const nextQty = listing.quantityAvailable - quantityRequested;
  return {
    ok: true,
    updatedListing: {
      ...listing,
      quantityAvailable: nextQty,
      status: nextQty === 0 ? 'SOLD_OUT' : 'ACTIVE',
      updatedAt: nowIso,
    },
  };
}

export function evaluateRefundEligibility(params: {
  order: Order;
  category: SupportCategory;
  requestedAmountPaise: number;
  autoRefundLimitPaise: number;
}): {
  valid: boolean;
  outcome: RefundRequest['eligibilityOutcome'];
  reason: string;
} {
  const { order, category, requestedAmountPaise, autoRefundLimitPaise } = params;

  if (!Number.isInteger(requestedAmountPaise) || requestedAmountPaise <= 0 || requestedAmountPaise > order.totalPaise) {
    return {
      valid: false,
      outcome: 'OUT_OF_POLICY',
      reason: 'Requested refund exceeds the verified order total or is invalid.',
    };
  }

  if (order.paymentStatus === 'PILOT_UNPAID') {
    return {
      valid: false,
      outcome: 'OUT_OF_POLICY',
      reason: 'No payment was collected for this pilot order (paymentStatus: PILOT_UNPAID).',
    };
  }

  if (
    (order.status === 'REJECTED' || order.status === 'CANCELLED') &&
    requestedAmountPaise <= autoRefundLimitPaise
  ) {
    return {
      valid: true,
      outcome: 'AUTO_ELIGIBLE_WITHIN_POLICY',
      reason:
        'Order was cancelled or rejected before fulfillment and falls within automated review threshold. Payment status remains unchanged until provider confirmation.',
    };
  }

  if (category === 'MISSING_ITEMS' || category === 'INCORRECT_ITEMS' || category === 'DAMAGED_PACKAGING' || category === 'LATE_DELIVERY') {
    return {
      valid: true,
      outcome: 'REQUIRES_HUMAN_REVIEW',
      reason: 'Quality/fulfillment claims require human operator verification before refund execution.',
    };
  }

  return {
    valid: true,
    outcome: 'REQUIRES_HUMAN_REVIEW',
    reason: 'High-value or ambiguous claims are escalated to a human reviewer.',
  };
}
