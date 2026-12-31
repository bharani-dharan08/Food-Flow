export type UserRole = 'customer' | 'restaurant' | 'delivery' | 'admin';

export type OrderStatus =
  | 'PENDING_CONFIRMATION'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'DELIVERY_FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type PaymentStatus =
  | 'PILOT_UNPAID'
  | 'PILOT_SIMULATED_PAID'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type DietaryType = 'veg' | 'vegan' | 'non-veg' | 'eggetarian';

export type SupportCategory =
  | 'MISSING_ITEMS'
  | 'INCORRECT_ITEMS'
  | 'DAMAGED_PACKAGING'
  | 'LATE_DELIVERY'
  | 'RESTAURANT_CANCELLATION'
  | 'PAYMENT_OR_REFUND'
  | 'OTHER';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: 'active' | 'suspended';
  neighbourhood?: string;
  dietaryPreferences?: DietaryType[];
  allergensToAvoid?: string[];
  restaurantId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Restaurant {
  id: string;
  ownerUid: string;
  name: string;
  cuisine: string;
  neighbourhood: string;
  description: string;
  status: 'pending' | 'approved' | 'paused' | 'suspended';
  isOpen: boolean;
  basePrepMinutes: number;
  openOrderCount: number;
  deliveryFeePaise: number;
  packagingFeePaise: number;
  minOrderPaise: number;
  rating: number | null;
  ratingCount: number;
  imageUrl: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuVariant {
  id: string;
  label: string;
  priceDeltaPaise: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  restaurantOwnerUid: string;
  name: string;
  category: string;
  description: string;
  pricePaise: number;
  isAvailable: boolean;
  stockCount: number;
  prepComplexityMinutes: number;
  dietaryType: DietaryType;
  allergens: string[];
  allergenVerified: boolean;
  allergenNote?: string;
  nutritionSummary?: string | null;
  variants?: MenuVariant[];
  ingredientCostPaise?: number;
  packagingCostPaise?: number;
  costAssumptionSource?: string;
  costUpdatedAt?: string;
  imageUrl: string;
  updatedAt: string;
}

export interface CartSelection {
  menuItemId: string;
  quantity: number;
  selectedVariantIds?: string[];
}

export interface DiscountRule {
  code: string;
  label: string;
  fundingSource: 'RESTAURANT' | 'PLATFORM' | 'SHARED';
  discountPaise: number;
}

export interface PriceLineItem {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  variantsDeltaPaise: number;
  variantLabels: string[];
  lineTotalPaise: number;
}

export interface PriceBreakdown {
  items: PriceLineItem[];
  itemsSubtotalPaise: number;
  packagingFeePaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  discountPaise: number;
  discountFundingSource: 'RESTAURANT' | 'PLATFORM' | 'SHARED' | 'NONE';
  discountLabel: string;
  taxableAmountPaise: number;
  gstPaise: number;
  gstRatePercent: number;
  totalPaise: number;
  explanations: string[];
  roundingRule: string;
}

export interface KitchenSyncEstimate {
  prepMinutes: number;
  transitMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  windowLabel: string;
  uncertaintyExplanation: string;
  usesHistoricalData: boolean;
}

export interface OrderEvent {
  id: string;
  orderId: string;
  actorUid: string;
  actorRole: UserRole | 'system';
  fromStatus?: OrderStatus | 'CART';
  toStatus: OrderStatus;
  note: string;
  createdAt: string;
}

export interface Order {
  id: string;
  idempotencyKey: string;
  customerUid: string;
  customerName: string;
  restaurantId: string;
  restaurantName: string;
  restaurantOwnerUid: string;
  deliveryPartnerUid?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethodLabel: string;
  totalPaise: number;
  itemsSummary: string;
  priceSnapshot: PriceBreakdown;
  deliveryWindowText: string;
  kitchenSync: KitchenSyncEstimate;
  neighbourhood: string;
  deliveryAddressNote: string;
  scheduledFor?: string;
  isDemo: boolean;
  events: OrderEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAssignment {
  id: string;
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantOwnerUid: string;
  pickupNeighbourhood: string;
  dropNeighbourhood: string;
  customerFirstName: string;
  deliveryPartnerUid?: string;
  status: 'OPEN' | 'ACCEPTED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'EXCEPTION';
  payoutPaise: number;
  exceptionNote?: string;
  updatedAt: string;
}

export interface GroupOrderMember {
  uid: string;
  displayName: string;
  items: { menuItemId: string; name: string; quantity: number; lineTotalPaise: number }[];
  itemCount: number;
  subtotalPaise: number;
  estimatedDeliverySharePaise: number;
  confirmed: boolean;
  updatedAt: string;
}

export interface GroupOrder {
  id: string;
  hostUid: string;
  hostName: string;
  restaurantId: string;
  restaurantName: string;
  inviteCode: string;
  neighbourhood: string;
  status: 'OPEN' | 'LOCKED' | 'ORDERED' | 'CANCELLED';
  cutoffAt: string;
  routeEfficiencyNote: string;
  members: GroupOrderMember[];
  createdAt: string;
}

export interface MealPlanSlot {
  slotId: string;
  mealTime: 'Breakfast' | 'Lunch' | 'Dinner';
  menuItemId: string;
  menuItemName: string;
  restaurantId: string;
  restaurantName: string;
  dietaryType: DietaryType;
  allergens: string[];
  allergenVerified: boolean;
  estimatedFinalPricePaise: number;
  prepMinutes: number;
  skipped: boolean;
  explanation?: string;
}

export interface MealPlan {
  id: string;
  customerUid: string;
  title: string;
  dailyBudgetPaise: number;
  estimatedTotalPaise: number;
  slots: MealPlanSlot[];
  preferencesSummary: string;
  updatedAt: string;
}

export interface SurplusListing {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantOwnerUid: string;
  mealName: string;
  description: string;
  quantityAvailable: number;
  discountedPricePaise: number;
  originalPricePaise: number;
  fulfillmentMode: 'PICKUP_ONLY' | 'PICKUP_OR_DELIVERY';
  handlingInstructions: string;
  allergens: string[];
  allergenVerified: boolean;
  packagedAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'SOLD_OUT' | 'EXPIRED' | 'REMOVED';
  imageUrl: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  orderId: string;
  customerUid: string;
  category: SupportCategory;
  description: string;
  status: 'OPEN' | 'IN_REVIEW' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
  aiSuggestedCategory?: SupportCategory;
  aiDraftResponse?: string;
  reviewerUid?: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  customerUid: string;
  amountPaise: number;
  reason: string;
  eligibilityOutcome: 'AUTO_ELIGIBLE_WITHIN_POLICY' | 'REQUIRES_HUMAN_REVIEW' | 'OUT_OF_POLICY';
  eligibilityReason: string;
  status: 'PENDING_REVIEW' | 'APPROVED_AWAITING_PROVIDER' | 'REJECTED' | 'ESCALATED';
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSettings {
  id: string;
  pilotAreaName: string;
  platformFeePaise: number;
  gstRatePercent: number;
  allowPreReadyDispatch: boolean;
  autoRefundLimitPaise: number;
  demoModeBannerEnabled: boolean;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  actorUid: string;
  actorRole: UserRole | 'system';
  action: string;
  targetPath: string;
  summary: string;
  createdAt: string;
}
