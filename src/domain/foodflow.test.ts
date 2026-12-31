import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePriceLock,
  detectPriceDelta,
  formatINR,
  rankMealsByFinalEstimatedPrice,
} from './pricelock';
import {
  canActorTransitionOrder,
  canAssignDeliveryPartner,
  estimateDeliveryWindow,
} from './kitchensync';
import {
  calculateProfitPilotMetrics,
  evaluateRefundEligibility,
  generateDeterministicMealPlan,
  reserveSurplusListing,
  simulateDiscountWhatIf,
} from './features';
import type { MenuItem, Order, Restaurant, SurplusListing } from './types';

const sampleRestaurant: Restaurant = {
  id: 'rest_annapoorna',
  ownerUid: 'owner_1',
  name: 'Annapoorna Kitchen',
  cuisine: 'South Indian',
  neighbourhood: 'Indiranagar Pilot Zone',
  description: 'Traditional tiffin & millet meals',
  status: 'approved',
  isOpen: true,
  basePrepMinutes: 15,
  openOrderCount: 2,
  deliveryFeePaise: 2500, // ₹25
  packagingFeePaise: 1000, // ₹10
  minOrderPaise: 10000, // ₹100
  rating: 4.7,
  ratingCount: 84,
  imageUrl: '/src/assets/images/dish_masala_dosa_platter_1797497333018.jpg',
  isDemo: true,
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

const sampleMenus: MenuItem[] = [
  {
    id: 'item_dosa',
    restaurantId: 'rest_annapoorna',
    restaurantOwnerUid: 'owner_1',
    name: 'Ghee Masala Dosa',
    category: 'Breakfast',
    description: 'Crispy dosa with sambar and coconut chutney',
    pricePaise: 12000, // ₹120
    isAvailable: true,
    stockCount: 10,
    prepComplexityMinutes: 5,
    dietaryType: 'veg',
    allergens: ['dairy'],
    allergenVerified: true,
    ingredientCostPaise: 4200,
    packagingCostPaise: 800,
    imageUrl: '/src/assets/images/dish_masala_dosa_platter_1797497333018.jpg',
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'item_unavailable',
    restaurantId: 'rest_annapoorna',
    restaurantOwnerUid: 'owner_1',
    name: 'Rava Idli Special',
    category: 'Breakfast',
    description: 'Steamed semolina cakes',
    pricePaise: 9000,
    isAvailable: false,
    stockCount: 0,
    prepComplexityMinutes: 3,
    dietaryType: 'veg',
    allergens: ['gluten'],
    allergenVerified: true,
    imageUrl: '/src/assets/images/dish_masala_dosa_platter_1797497333018.jpg',
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'item_peanut_poha',
    restaurantId: 'rest_annapoorna',
    restaurantOwnerUid: 'owner_1',
    name: 'Kanda Poha with Peanuts',
    category: 'Breakfast',
    description: 'Light flattened rice with roasted peanuts',
    pricePaise: 8000,
    isAvailable: true,
    stockCount: 6,
    prepComplexityMinutes: 4,
    dietaryType: 'vegan',
    allergens: ['peanuts'],
    allergenVerified: true,
    imageUrl: '/src/assets/images/dish_millet_khichdi_bowl_1797497334571.jpg',
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
];

const settings = { platformFeePaise: 500, gstRatePercent: 5, autoRefundLimitPaise: 50000 };

test('PriceLock calculates exact integer paise total and formats INR', () => {
  const res = calculatePriceLock({
    restaurant: sampleRestaurant,
    menuItems: sampleMenus,
    selections: [{ menuItemId: 'item_dosa', quantity: 2 }],
    settings,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    // 2 * 12000 = 24000; packaging = 1000; taxable = 25000; 5% GST = 1250; delivery = 2500; platform = 500
    assert.equal(res.breakdown.itemsSubtotalPaise, 24000);
    assert.equal(res.breakdown.gstPaise, 1250);
    assert.equal(res.breakdown.totalPaise, 29250);
    assert.equal(formatINR(res.breakdown.totalPaise), '₹292.50');
  }
});

test('PriceLock rejects unavailable item and insufficient stock', () => {
  const unavailable = calculatePriceLock({
    restaurant: sampleRestaurant,
    menuItems: sampleMenus,
    selections: [{ menuItemId: 'item_unavailable', quantity: 1 }],
    settings,
  });
  assert.equal(unavailable.ok, false);
  if (!unavailable.ok) {
    assert.equal(unavailable.code, 'ITEM_UNAVAILABLE');
  }

  const oversell = calculatePriceLock({
    restaurant: sampleRestaurant,
    menuItems: sampleMenus,
    selections: [{ menuItemId: 'item_dosa', quantity: 15 }],
    settings,
  });
  assert.equal(oversell.ok, false);
  if (!oversell.ok) {
    assert.equal(oversell.code, 'INSUFFICIENT_STOCK');
  }
});

test('PriceLock detects price deltas and ranks meals by final estimated price', () => {
  const delta = detectPriceDelta(29250, 30000);
  assert.equal(delta.changed, true);
  assert.equal(delta.deltaPaise, 750);

  const ranked = rankMealsByFinalEstimatedPrice(sampleMenus, [sampleRestaurant], 18000, settings);
  assert.equal(ranked.length, 2); // Poha and Dosa are under ₹180 total including fees
  assert.equal(ranked[0].item.id, 'item_peanut_poha');
});

test('KitchenSync enforces allowed transitions, ownership, and dispatch readiness', () => {
  const orderStub = {
    status: 'PENDING_CONFIRMATION' as const,
    customerUid: 'cust_1',
    restaurantOwnerUid: 'owner_1',
    deliveryPartnerUid: 'rider_1',
  };

  // Customer cannot jump to DELIVERED
  const badJump = canActorTransitionOrder({
    order: orderStub,
    actorRole: 'customer',
    actorUid: 'cust_1',
    toStatus: 'DELIVERED',
  });
  assert.equal(badJump.allowed, false);

  // Another restaurant cannot accept
  const crossRestaurant = canActorTransitionOrder({
    order: orderStub,
    actorRole: 'restaurant',
    actorUid: 'owner_2',
    toStatus: 'ACCEPTED',
  });
  assert.equal(crossRestaurant.allowed, false);

  // Owner can accept
  const validAccept = canActorTransitionOrder({
    order: orderStub,
    actorRole: 'restaurant',
    actorUid: 'owner_1',
    toStatus: 'ACCEPTED',
  });
  assert.equal(validAccept.allowed, true);

  // Pre-ready dispatch blocked when policy disabled
  const dispatchCheck = canAssignDeliveryPartner('PREPARING', false);
  assert.equal(dispatchCheck.allowed, false);

  const eta = estimateDeliveryWindow({
    restaurant: sampleRestaurant,
    items: [sampleMenus[0]],
  });
  assert.equal(eta.prepMinutes, 26); // 15 + 5 + 6
  assert.equal(eta.usesHistoricalData, false);
});

test('Meal OS avoids allergens and respects budget', () => {
  const plan = generateDeterministicMealPlan({
    customerUid: 'cust_1',
    menus: sampleMenus,
    restaurants: [sampleRestaurant],
    prefs: {
      dailyBudgetPaise: 30000,
      mealTimes: ['Breakfast'],
      cuisines: [],
      dietaryPreference: 'veg',
      allergensToAvoid: ['peanuts'],
      excludedRestaurantIds: [],
      maxDeliveryMinutes: 60,
    },
    settings,
    nowIso: '2026-12-17T08:00:00.000Z',
  });
  assert.equal(plan.slots.length, 1);
  assert.equal(plan.slots[0].menuItemId, 'item_dosa');
});

test('RescueWindow prevents expired listings and overselling', () => {
  const expiredListing: SurplusListing = {
    id: 'surplus_1',
    restaurantId: 'rest_annapoorna',
    restaurantName: 'Annapoorna Kitchen',
    restaurantOwnerUid: 'owner_1',
    mealName: 'Evening Dosa Pack',
    description: 'Fresh surplus portions',
    quantityAvailable: 3,
    discountedPricePaise: 7500,
    originalPricePaise: 15000,
    fulfillmentMode: 'PICKUP_ONLY',
    handlingInstructions: 'Consume within 2 hours',
    allergens: ['dairy'],
    allergenVerified: true,
    packagedAt: '2026-12-17T06:00:00.000Z',
    expiresAt: '2026-12-17T07:00:00.000Z',
    status: 'ACTIVE',
    imageUrl: '/src/assets/images/dish_surplus_bakery_box_1797497334615.jpg',
    updatedAt: '2026-12-17T06:00:00.000Z',
  };

  const expiredRes = reserveSurplusListing({
    listing: expiredListing,
    quantityRequested: 1,
    nowIso: '2026-12-17T08:00:00.000Z',
  });
  assert.equal(expiredRes.ok, false);
  if (!expiredRes.ok) assert.equal(expiredRes.code, 'EXPIRED');

  const activeListing = { ...expiredListing, expiresAt: '2026-12-17T12:00:00.000Z' };
  const okRes = reserveSurplusListing({
    listing: activeListing,
    quantityRequested: 3,
    nowIso: '2026-12-17T08:00:00.000Z',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.updatedListing.quantityAvailable, 0);
    assert.equal(okRes.updatedListing.status, 'SOLD_OUT');
  }
});

test('TrustTrace rejects invalid refund amounts and ProfitPilot computes contribution margin', () => {
  const priceCalc = calculatePriceLock({
    restaurant: sampleRestaurant,
    menuItems: sampleMenus,
    selections: [{ menuItemId: 'item_dosa', quantity: 2 }],
    settings,
  });
  if (!priceCalc.ok) throw new Error('Expected valid PriceLock breakdown');

  const order: Order = {
    id: 'ord_1',
    idempotencyKey: 'idem_12345678',
    customerUid: 'cust_1',
    customerName: 'Asha',
    restaurantId: 'rest_annapoorna',
    restaurantName: 'Annapoorna Kitchen',
    restaurantOwnerUid: 'owner_1',
    status: 'DELIVERED',
    paymentStatus: 'PILOT_SIMULATED_PAID',
    paymentMethodLabel: 'Pilot Simulated',
    totalPaise: 29250,
    itemsSummary: '2x Ghee Masala Dosa',
    priceSnapshot: priceCalc.breakdown,
    deliveryWindowText: '30–40 min',
    kitchenSync: estimateDeliveryWindow({ restaurant: sampleRestaurant, items: [sampleMenus[0]] }),
    neighbourhood: 'Indiranagar Pilot Zone',
    deliveryAddressNote: 'Block 4',
    isDemo: true,
    events: [],
    createdAt: '2026-12-17T07:00:00.000Z',
    updatedAt: '2026-12-17T07:40:00.000Z',
  };

  const overRefund = evaluateRefundEligibility({
    order,
    category: 'MISSING_ITEMS',
    requestedAmountPaise: 50000,
    autoRefundLimitPaise: 50000,
  });
  assert.equal(overRefund.valid, false);
  assert.equal(overRefund.outcome, 'OUT_OF_POLICY');

  const metrics = calculateProfitPilotMetrics({ menus: [sampleMenus[0]], orders: [order] });
  assert.equal(metrics.length, 1);
  // Gross 24000 - Ingredient (4200*2=8400) - Packaging (800*2=1600) - Platform 4% (960) = 13040
  assert.equal(metrics[0].estimatedContributionMarginPaise, 13040);

  const sim = simulateDiscountWhatIf({
    unitPricePaise: 12000,
    unitIngredientCostPaise: 4200,
    unitPackagingCostPaise: 800,
    currentUnits: 10,
    proposedDiscountPercent: 10,
    projectedVolumeLiftPercent: 30,
  });
  assert.equal(sim.projectedUnits, 13);
});
