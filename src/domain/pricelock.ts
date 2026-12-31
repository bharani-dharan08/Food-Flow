import type {
  CartSelection,
  DiscountRule,
  MenuItem,
  PlatformSettings,
  PriceBreakdown,
  PriceLineItem,
  Restaurant,
} from './types';

export function formatINR(paise: number): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = safePaise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: safePaise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export interface CalculatePriceLockInput {
  restaurant: Restaurant;
  menuItems: MenuItem[];
  selections: CartSelection[];
  settings: Pick<PlatformSettings, 'platformFeePaise' | 'gstRatePercent'>;
  discount?: DiscountRule | null;
  deliveryFeeOverridePaise?: number;
  overrideReason?: string;
}

export interface PriceLockResult {
  ok: true;
  breakdown: PriceBreakdown;
}

export interface PriceLockError {
  ok: false;
  code:
    | 'EMPTY_CART'
    | 'RESTAURANT_CLOSED'
    | 'ITEM_NOT_FOUND'
    | 'ITEM_UNAVAILABLE'
    | 'INSUFFICIENT_STOCK'
    | 'INVALID_QUANTITY'
    | 'BELOW_MINIMUM_ORDER';
  message: string;
}

export function calculatePriceLock(
  input: CalculatePriceLockInput,
): PriceLockResult | PriceLockError {
  const { restaurant, menuItems, selections, settings, discount } = input;

  if (!selections || selections.length === 0) {
    return { ok: false, code: 'EMPTY_CART', message: 'Your cart has no items.' };
  }

  if (restaurant.status !== 'approved' || !restaurant.isOpen) {
    return {
      ok: false,
      code: 'RESTAURANT_CLOSED',
      message: `${restaurant.name} is currently closed or unavailable for ordering.`,
    };
  }

  const menuById = new Map(menuItems.map((m) => [m.id, m]));
  const items: PriceLineItem[] = [];
  let itemsSubtotalPaise = 0;

  for (const sel of selections) {
    if (!Number.isInteger(sel.quantity) || sel.quantity <= 0 || sel.quantity > 25) {
      return {
        ok: false,
        code: 'INVALID_QUANTITY',
        message: 'Item quantity must be a whole number between 1 and 25.',
      };
    }

    const menuItem = menuById.get(sel.menuItemId);
    if (!menuItem || menuItem.restaurantId !== restaurant.id) {
      return {
        ok: false,
        code: 'ITEM_NOT_FOUND',
        message: `Menu item "${sel.menuItemId}" could not be verified for ${restaurant.name}.`,
      };
    }

    if (!menuItem.isAvailable || menuItem.stockCount <= 0) {
      return {
        ok: false,
        code: 'ITEM_UNAVAILABLE',
        message: `"${menuItem.name}" is currently unavailable.`,
      };
    }

    if (sel.quantity > menuItem.stockCount) {
      return {
        ok: false,
        code: 'INSUFFICIENT_STOCK',
        message: `Only ${menuItem.stockCount} portion(s) of "${menuItem.name}" remain in stock.`,
      };
    }

    let variantsDeltaPaise = 0;
    const variantLabels: string[] = [];
    if (sel.selectedVariantIds && sel.selectedVariantIds.length > 0 && menuItem.variants) {
      for (const vid of sel.selectedVariantIds) {
        const found = menuItem.variants.find((v) => v.id === vid);
        if (found) {
          variantsDeltaPaise += found.priceDeltaPaise;
          variantLabels.push(found.label);
        }
      }
    }

    const unitWithVariants = menuItem.pricePaise + variantsDeltaPaise;
    const lineTotalPaise = unitWithVariants * sel.quantity;
    itemsSubtotalPaise += lineTotalPaise;

    items.push({
      menuItemId: menuItem.id,
      name: menuItem.name,
      quantity: sel.quantity,
      unitPricePaise: menuItem.pricePaise,
      variantsDeltaPaise,
      variantLabels,
      lineTotalPaise,
    });
  }

  if (itemsSubtotalPaise < restaurant.minOrderPaise) {
    return {
      ok: false,
      code: 'BELOW_MINIMUM_ORDER',
      message: `Minimum order for ${restaurant.name} is ${formatINR(restaurant.minOrderPaise)}. Add ${formatINR(restaurant.minOrderPaise - itemsSubtotalPaise)} more.`,
    };
  }

  const packagingFeePaise = restaurant.packagingFeePaise;
  const deliveryFeePaise =
    typeof input.deliveryFeeOverridePaise === 'number'
      ? Math.max(0, Math.round(input.deliveryFeeOverridePaise))
      : restaurant.deliveryFeePaise;
  const platformFeePaise = settings.platformFeePaise;

  const rawDiscount = discount ? Math.max(0, Math.round(discount.discountPaise)) : 0;
  const discountPaise = Math.min(rawDiscount, itemsSubtotalPaise);

  const taxableAmountPaise = Math.max(0, itemsSubtotalPaise - discountPaise + packagingFeePaise);
  const gstRatePercent = settings.gstRatePercent;
  const gstPaise = Math.round((taxableAmountPaise * gstRatePercent) / 100);

  const totalPaise =
    taxableAmountPaise + gstPaise + deliveryFeePaise + platformFeePaise;

  const explanations: string[] = [
    `Item prices verified from ${restaurant.name}'s current menu catalog.`,
    `GST (${gstRatePercent}%) is calculated on food & packaging after discount (${formatINR(taxableAmountPaise)}).`,
  ];
  if (discountPaise > 0 && discount) {
    explanations.push(
      `Promo "${discount.code}" saved ${formatINR(discountPaise)} (funded by ${discount.fundingSource.toLowerCase()}).`,
    );
  }
  if (input.overrideReason) {
    explanations.push(input.overrideReason);
  }

  return {
    ok: true,
    breakdown: {
      items,
      itemsSubtotalPaise,
      packagingFeePaise,
      deliveryFeePaise,
      platformFeePaise,
      discountPaise,
      discountFundingSource: discountPaise > 0 && discount ? discount.fundingSource : 'NONE',
      discountLabel: discountPaise > 0 && discount ? discount.label : 'None',
      taxableAmountPaise,
      gstPaise,
      gstRatePercent,
      totalPaise,
      explanations,
      roundingRule: 'Rounded to nearest integer paise (Math.round)',
    },
  };
}

export function detectPriceDelta(
  quotedTotalPaise: number,
  recalculatedTotalPaise: number,
): { changed: boolean; deltaPaise: number; reason: string | null } {
  const deltaPaise = recalculatedTotalPaise - quotedTotalPaise;
  if (deltaPaise === 0) {
    return { changed: false, deltaPaise: 0, reason: null };
  }
  const direction = deltaPaise > 0 ? 'increased' : 'decreased';
  return {
    changed: true,
    deltaPaise,
    reason: `Final payable total ${direction} by ${formatINR(Math.abs(deltaPaise))} based on latest menu prices or fees. Please confirm before submitting.`,
  };
}

export interface RankedMealOption {
  item: MenuItem;
  restaurant: Restaurant;
  estimatedFinalPricePaise: number;
  breakdown: PriceBreakdown;
  withinBudget: boolean;
}

export function rankMealsByFinalEstimatedPrice(
  menuItems: MenuItem[],
  restaurants: Restaurant[],
  maxBudgetPaise: number | null,
  settings: Pick<PlatformSettings, 'platformFeePaise' | 'gstRatePercent'>,
): RankedMealOption[] {
  const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));
  const ranked: RankedMealOption[] = [];

  for (const item of menuItems) {
    const restaurant = restaurantMap.get(item.restaurantId);
    if (!restaurant || restaurant.status !== 'approved' || !restaurant.isOpen || !item.isAvailable || item.stockCount <= 0) {
      continue;
    }

    // Calculate single-item checkout estimate (bypass minOrder check for per-dish transparency)
    const taxable = item.pricePaise + restaurant.packagingFeePaise;
    const gst = Math.round((taxable * settings.gstRatePercent) / 100);
    const total = taxable + gst + restaurant.deliveryFeePaise + settings.platformFeePaise;

    const withinBudget = maxBudgetPaise === null || total <= maxBudgetPaise;
    if (!withinBudget) continue;

    ranked.push({
      item,
      restaurant,
      estimatedFinalPricePaise: total,
      withinBudget,
      breakdown: {
        items: [
          {
            menuItemId: item.id,
            name: item.name,
            quantity: 1,
            unitPricePaise: item.pricePaise,
            variantsDeltaPaise: 0,
            variantLabels: [],
            lineTotalPaise: item.pricePaise,
          },
        ],
        itemsSubtotalPaise: item.pricePaise,
        packagingFeePaise: restaurant.packagingFeePaise,
        deliveryFeePaise: restaurant.deliveryFeePaise,
        platformFeePaise: settings.platformFeePaise,
        discountPaise: 0,
        discountFundingSource: 'NONE',
        discountLabel: 'None',
        taxableAmountPaise: taxable,
        gstPaise: gst,
        gstRatePercent: settings.gstRatePercent,
        totalPaise: total,
        explanations: [
          `Includes ₹${(restaurant.deliveryFeePaise / 100).toFixed(0)} delivery, ₹${(restaurant.packagingFeePaise / 100).toFixed(0)} packaging, ₹${(settings.platformFeePaise / 100).toFixed(0)} platform fee, and ${settings.gstRatePercent}% GST.`,
        ],
        roundingRule: 'Rounded to nearest integer paise (Math.round)',
      },
    });
  }

  return ranked.sort((a, b) => a.estimatedFinalPricePaise - b.estimatedFinalPricePaise);
}
