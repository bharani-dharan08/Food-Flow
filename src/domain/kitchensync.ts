import type {
  KitchenSyncEstimate,
  MenuItem,
  Order,
  OrderStatus,
  Restaurant,
  UserRole,
} from './types';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_CONFIRMATION: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED', 'REJECTED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'DELIVERY_FAILED'],
  IN_TRANSIT: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERED: ['REFUND_PENDING'],
  DELIVERY_FAILED: ['REFUND_PENDING'],
  REJECTED: ['REFUND_PENDING'],
  CANCELLED: ['REFUND_PENDING'],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
};

export const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
  'REFUNDED',
]);

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canActorTransitionOrder(params: {
  order: Pick<Order, 'status' | 'customerUid' | 'restaurantOwnerUid' | 'deliveryPartnerUid'>;
  actorRole: UserRole;
  actorUid: string;
  toStatus: OrderStatus;
}): { allowed: boolean; reason?: string } {
  const { order, actorRole, actorUid, toStatus } = params;

  if (!isValidOrderTransition(order.status, toStatus)) {
    return {
      allowed: false,
      reason: `Invalid KitchenSync transition from ${order.status} to ${toStatus}.`,
    };
  }

  if (actorRole === 'admin') {
    return { allowed: true };
  }

  if (actorRole === 'customer') {
    if (order.customerUid !== actorUid) {
      return { allowed: false, reason: 'Customers can only update their own orders.' };
    }
    if (order.status === 'PENDING_CONFIRMATION' && toStatus === 'CANCELLED') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Customers may only cancel orders while awaiting restaurant confirmation.',
    };
  }

  if (actorRole === 'restaurant') {
    if (order.restaurantOwnerUid !== actorUid) {
      return { allowed: false, reason: 'Restaurant partners can only manage their own orders.' };
    }
    const restaurantStatuses: OrderStatus[] = [
      'ACCEPTED',
      'REJECTED',
      'PREPARING',
      'READY_FOR_PICKUP',
    ];
    if (!restaurantStatuses.includes(toStatus)) {
      return {
        allowed: false,
        reason: `Restaurant partners cannot move an order to ${toStatus}.`,
      };
    }
    return { allowed: true };
  }

  if (actorRole === 'delivery') {
    if (order.deliveryPartnerUid && order.deliveryPartnerUid !== actorUid) {
      return { allowed: false, reason: 'Delivery partner is not assigned to this order.' };
    }
    const deliveryStatuses: OrderStatus[] = ['PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'DELIVERY_FAILED'];
    if (!deliveryStatuses.includes(toStatus)) {
      return {
        allowed: false,
        reason: `Delivery partners cannot transition an order to ${toStatus}.`,
      };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: 'Unrecognized role.' };
}

export function canAssignDeliveryPartner(
  orderStatus: OrderStatus,
  allowPreReadyDispatch: boolean,
): { allowed: boolean; reason?: string } {
  if (orderStatus === 'READY_FOR_PICKUP') {
    return { allowed: true };
  }
  if (allowPreReadyDispatch && (orderStatus === 'ACCEPTED' || orderStatus === 'PREPARING')) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      'Dispatch guard: delivery partner cannot be assigned before READY_FOR_PICKUP unless pre-ready dispatch is enabled.',
  };
}

export function estimateDeliveryWindow(params: {
  restaurant: Pick<Restaurant, 'basePrepMinutes' | 'openOrderCount'>;
  items: Array<Pick<MenuItem, 'prepComplexityMinutes'>>;
  historicalErrorMarginMinutes?: number | null;
}): KitchenSyncEstimate {
  const { restaurant, items, historicalErrorMarginMinutes } = params;
  const maxComplexity = items.reduce(
    (max, item) => Math.max(max, item.prepComplexityMinutes || 0),
    0,
  );
  const queuePenaltyMinutes = Math.min(20, Math.max(0, restaurant.openOrderCount) * 3);
  const prepMinutes = restaurant.basePrepMinutes + maxComplexity + queuePenaltyMinutes;
  const transitMinutes = 12; // Configurable hyperlocal pilot neighbourhood estimate

  const usesHistoricalData =
    typeof historicalErrorMarginMinutes === 'number' && historicalErrorMarginMinutes > 0;
  const buffer = usesHistoricalData ? Math.round(historicalErrorMarginMinutes) : 6;

  const minMinutes = Math.max(12, prepMinutes + transitMinutes - 3);
  const maxMinutes = prepMinutes + transitMinutes + buffer;

  return {
    prepMinutes,
    transitMinutes,
    minMinutes,
    maxMinutes,
    windowLabel: `${minMinutes}–${maxMinutes} min`,
    uncertaintyExplanation: usesHistoricalData
      ? `Prep (${prepMinutes}m) + hyperlocal transit (${transitMinutes}m), calibrated with ±${buffer}m historical variance.`
      : `Rules-based estimate: ${restaurant.basePrepMinutes}m base prep + ${maxComplexity}m dish complexity + ${queuePenaltyMinutes}m queue load (${restaurant.openOrderCount} open) + ${transitMinutes}m hyperlocal transit. Live rider GPS and kitchen sensors are not connected in pilot mode.`,
    usesHistoricalData,
  };
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: 'Pending confirmation',
  ACCEPTED: 'Accepted by kitchen',
  PREPARING: 'Preparing meal',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up by rider',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  REJECTED: 'Rejected by restaurant',
  CANCELLED: 'Cancelled',
  DELIVERY_FAILED: 'Delivery exception',
  REFUND_PENDING: 'Refund pending',
  REFUNDED: 'Refunded',
};
