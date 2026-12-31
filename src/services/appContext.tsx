import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseReady,
  onAuthStateChanged,
  OperationType,
  signInWithPopup,
  signOut,
  testFirestoreConnection,
  type User,
} from './firebase';
import {
  DEMO_USERS,
  INITIAL_SETTINGS,
  SEED_ASSIGNMENTS,
  SEED_AUDIT_EVENTS,
  SEED_GROUP_ORDERS,
  SEED_MENUS,
  SEED_ORDERS,
  SEED_REFUNDS,
  SEED_RESTAURANTS,
  SEED_SURPLUS,
  SEED_TICKETS,
} from './seedData';
import { calculatePriceLock, detectPriceDelta } from '../domain/pricelock';
import { canActorTransitionOrder, estimateDeliveryWindow } from '../domain/kitchensync';
import { evaluateRefundEligibility, reserveSurplusListing } from '../domain/features';
import type {
  AuditEvent,
  CartSelection,
  DeliveryAssignment,
  DiscountRule,
  GroupOrder,
  MealPlan,
  MenuItem,
  Order,
  OrderStatus,
  PlatformSettings,
  PriceBreakdown,
  RefundRequest,
  Restaurant,
  SupportCategory,
  SupportTicket,
  SurplusListing,
  UserProfile,
  UserRole,
} from '../domain/types';

export interface CartEntry {
  menuItemId: string;
  quantity: number;
  selectedVariantIds: string[];
}

export interface HealthStatus {
  geminiConfigured: boolean;
  firebaseConfigured: boolean;
  paymentIntegration: { enabled: boolean; mode: string; adapterCandidate: string };
}

interface AppContextValue {
  // Auth & Role
  authReady: boolean;
  firebaseUser: User | null;
  activeUser: UserProfile;
  isDemoMode: boolean;
  demoRole: UserRole;
  setDemoRole: (role: UserRole) => void;
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  firestoreConnected: boolean;
  firestoreStatusMsg: string;
  health: HealthStatus | null;
  lastError: string | null;
  clearError: () => void;
  toast: string | null;
  showToast: (msg: string) => void;

  // Data collections
  settings: PlatformSettings;
  restaurants: Restaurant[];
  menus: MenuItem[];
  orders: Order[];
  assignments: DeliveryAssignment[];
  groupOrders: GroupOrder[];
  mealPlans: MealPlan[];
  surplusListings: SurplusListing[];
  tickets: SupportTicket[];
  refunds: RefundRequest[];
  usersList: UserProfile[];
  auditEvents: AuditEvent[];

  // Cart & PriceLock
  cartRestaurantId: string | null;
  cartItems: CartEntry[];
  promoCode: string;
  setPromoCode: (code: string) => void;
  activeDiscount: DiscountRule | null;
  addToCart: (restaurantId: string, menuItemId: string, variantIds?: string[]) => { ok: boolean; message: string };
  updateCartQty: (menuItemId: string, delta: number) => void;
  clearCart: () => void;
  getCartPriceLock: () => ReturnType<typeof calculatePriceLock> | null;

  // Actions
  placeOrder: (params: {
    neighbourhood: string;
    deliveryAddressNote: string;
    scheduledFor?: string;
    idempotencyKey: string;
    quotedTotalPaise: number;
    confirmPriceChange?: boolean;
  }) => Promise<{ ok: boolean; orderId?: string; message: string; priceChanged?: boolean }>;
  transitionOrder: (orderId: string, toStatus: OrderStatus, note?: string) => Promise<{ ok: boolean; message: string }>;
  toggleMenuAvailability: (menuItemId: string) => Promise<void>;
  updateMenuItem: (menuItemId: string, patch: Partial<MenuItem>) => Promise<void>;
  addMenuItem: (item: Omit<MenuItem, 'id' | 'updatedAt'>) => Promise<void>;
  updateRestaurantSettings: (restaurantId: string, patch: Partial<Restaurant>) => Promise<void>;
  updateRestaurantStatusAdmin: (restaurantId: string, status: Restaurant['status']) => Promise<void>;
  claimDeliveryAssignment: (assignmentId: string) => Promise<void>;
  updateAssignmentStatus: (
    assignmentId: string,
    status: DeliveryAssignment['status'],
    exceptionNote?: string,
  ) => Promise<void>;
  saveMealPlan: (plan: MealPlan) => Promise<void>;
  createGroupOrder: (params: {
    restaurantId: string;
    neighbourhood: string;
    cutoffAt: string;
  }) => Promise<GroupOrder>;
  joinGroupOrder: (groupId: string, item: MenuItem, quantity: number) => Promise<void>;
  leaveGroupOrder: (groupId: string) => Promise<void>;
  reserveSurplus: (listingId: string, quantity: number) => Promise<{ ok: boolean; message: string }>;
  publishSurplus: (listing: Omit<SurplusListing, 'id' | 'updatedAt'>) => Promise<void>;
  createSupportTicket: (params: {
    orderId: string;
    category: SupportCategory;
    description: string;
    requestRefundPaise?: number;
  }) => Promise<{ ok: boolean; message: string }>;
  reviewRefundAdmin: (refundId: string, status: RefundRequest['status']) => Promise<void>;
  updateTicketAdmin: (ticketId: string, status: SupportTicket['status'], notes: string) => Promise<void>;
  updatePlatformSettingsAdmin: (patch: Partial<PlatformSettings>) => Promise<void>;
  updateUserProfile: (patch: Partial<Pick<UserProfile, 'displayName' | 'neighbourhood' | 'dietaryPreferences' | 'allergensToAvoid'>>) => Promise<void>;
  seedDemoToFirestore: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const PROMO_RULES: Record<string, DiscountRule> = {
  PILOT20: {
    code: 'PILOT20',
    label: 'Pilot Welcome ₹20 Off (Platform-funded)',
    fundingSource: 'PLATFORM',
    discountPaise: 2000,
  },
  CAMPUS30: {
    code: 'CAMPUS30',
    label: 'Campus Lunch ₹30 Off (Restaurant-funded)',
    fundingSource: 'RESTAURANT',
    discountPaise: 3000,
  },
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [liveUserProfile, setLiveUserProfile] = useState<UserProfile | null>(null);
  const [demoRole, setDemoRole] = useState<UserRole>('customer');
  const [firestoreConnected, setFirestoreConnected] = useState(false);
  const [firestoreStatusMsg, setFirestoreStatusMsg] = useState('Checking Firestore connection...');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [settings, setSettings] = useState<PlatformSettings>(INITIAL_SETTINGS);
  const [restaurants, setRestaurants] = useState<Restaurant[]>(SEED_RESTAURANTS);
  const [menus, setMenus] = useState<MenuItem[]>(SEED_MENUS);
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [assignments, setAssignments] = useState<DeliveryAssignment[]>(SEED_ASSIGNMENTS);
  const [groupOrders, setGroupOrders] = useState<GroupOrder[]>(SEED_GROUP_ORDERS);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [surplusListings, setSurplusListings] = useState<SurplusListing[]>(SEED_SURPLUS);
  const [tickets, setTickets] = useState<SupportTicket[]>(SEED_TICKETS);
  const [refunds, setRefunds] = useState<RefundRequest[]>(SEED_REFUNDS);
  const [usersList, setUsersList] = useState<UserProfile[]>(DEMO_USERS);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(SEED_AUDIT_EVENTS);

  const [cartRestaurantId, setCartRestaurantId] = useState<string | null>(null);
  const [cartItems, setCartItems] = useState<CartEntry[]>([]);
  const [promoCode, setPromoCode] = useState('');
  const [processedOrderKeys, setProcessedOrderKeys] = useState<Record<string, string>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3800);
  };

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => setHealth(null));

    testFirestoreConnection().then((res) => {
      setFirestoreConnected(res.connected);
      setFirestoreStatusMsg(res.message);
    });
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && db) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const data = snap.data() as Record<string, unknown>;
            const inferredAdmin =
              user.email === 'ashwinsivasamy08@gmail.com' && user.emailVerified;
            setLiveUserProfile({
              uid: user.uid,
              displayName: String(data.displayName || user.displayName || 'FoodFlow User'),
              email: String(data.email || user.email || ''),
              role: inferredAdmin ? 'admin' : ((data.role as UserRole) || 'customer'),
              status: (data.status as 'active' | 'suspended') || 'active',
              neighbourhood: data.neighbourhood ? String(data.neighbourhood) : 'Indiranagar Pilot Zone',
              dietaryPreferences: Array.isArray(data.dietaryPreferences)
                ? (data.dietaryPreferences as UserProfile['dietaryPreferences'])
                : [],
              allergensToAvoid: Array.isArray(data.allergensToAvoid)
                ? (data.allergensToAvoid as string[])
                : [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          } else {
            const isBootAdmin =
              user.email === 'ashwinsivasamy08@gmail.com' && user.emailVerified;
            const newProfile: UserProfile = {
              uid: user.uid,
              displayName: user.displayName || 'FoodFlow Member',
              email: user.email || '',
              role: 'customer', // Always created as customer per security rules
              status: 'active',
              neighbourhood: 'Indiranagar Pilot Zone',
              dietaryPreferences: [],
              allergensToAvoid: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            await setDoc(userRef, {
              uid: newProfile.uid,
              displayName: newProfile.displayName,
              email: newProfile.email,
              role: 'customer',
              status: 'active',
              neighbourhood: newProfile.neighbourhood,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setLiveUserProfile(
              isBootAdmin ? { ...newProfile, role: 'admin' } : newProfile,
            );
          }

          // Load public catalog & user's own orders from Firestore if seeded
          const restSnap = await getDocs(
            query(collection(db, 'restaurants'), where('status', '==', 'approved'), limit(20)),
          );
          if (!restSnap.empty) {
            const loadedRestaurants = restSnap.docs.map((d) => ({
              ...(d.data() as Restaurant),
              id: d.id,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }));
            setRestaurants(loadedRestaurants);
          }
        } catch (err) {
          console.warn('Firestore profile bootstrap warning:', err);
        }
      } else {
        setLiveUserProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isDemoMode = !firebaseUser;
  const activeUser: UserProfile = liveUserProfile
    ? liveUserProfile
    : DEMO_USERS.find((u) => u.role === demoRole) || DEMO_USERS[0];

  const signInGoogle = async () => {
    if (!auth) {
      setLastError('Firebase Authentication is not configured in this environment.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setLastError(message);
    }
  };

  const logout = async () => {
    if (auth && firebaseUser) {
      await signOut(auth);
      setLiveUserProfile(null);
      showToast('Signed out.');
    }
  };

  const activeDiscount = promoCode.trim()
    ? PROMO_RULES[promoCode.trim().toUpperCase()] ?? null
    : null;

  const addToCart = (
    restaurantId: string,
    menuItemId: string,
    variantIds: string[] = [],
  ): { ok: boolean; message: string } => {
    const item = menus.find((m) => m.id === menuItemId && m.restaurantId === restaurantId);
    const rest = restaurants.find((r) => r.id === restaurantId);
    if (!item || !rest) {
      return { ok: false, message: 'Dish or restaurant not found.' };
    }
    if (!rest.isOpen || rest.status !== 'approved') {
      return { ok: false, message: `${rest.name} is currently closed.` };
    }
    if (!item.isAvailable || item.stockCount <= 0) {
      return { ok: false, message: `${item.name} is currently out of stock.` };
    }

    if (cartRestaurantId && cartRestaurantId !== restaurantId && cartItems.length > 0) {
      setCartRestaurantId(restaurantId);
      setCartItems([{ menuItemId, quantity: 1, selectedVariantIds: variantIds }]);
      showToast(`Started new cart from ${rest.name}.`);
      return { ok: true, message: `Added ${item.name} to cart.` };
    }

    setCartRestaurantId(restaurantId);
    setCartItems((prev) => {
      const idx = prev.findIndex((p) => p.menuItemId === menuItemId);
      if (idx >= 0) {
        const nextQty = Math.min(item.stockCount, prev[idx].quantity + 1);
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: nextQty, selectedVariantIds: variantIds };
        return copy;
      }
      return [...prev, { menuItemId, quantity: 1, selectedVariantIds: variantIds }];
    });
    showToast(`Added ${item.name} to cart.`);
    return { ok: true, message: `Added ${item.name} to cart.` };
  };

  const updateCartQty = (menuItemId: string, delta: number) => {
    setCartItems((prev) => {
      const next = prev
        .map((item) =>
          item.menuItemId === menuItemId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0);
      if (next.length === 0) setCartRestaurantId(null);
      return next;
    });
  };

  const clearCart = () => {
    setCartItems([]);
    setCartRestaurantId(null);
    setPromoCode('');
  };

  const getCartPriceLock = () => {
    if (!cartRestaurantId || cartItems.length === 0) return null;
    const rest = restaurants.find((r) => r.id === cartRestaurantId);
    if (!rest) return null;
    const selections: CartSelection[] = cartItems.map((c) => ({
      menuItemId: c.menuItemId,
      quantity: c.quantity,
      selectedVariantIds: c.selectedVariantIds,
    }));
    return calculatePriceLock({
      restaurant: rest,
      menuItems: menus,
      selections,
      settings,
      discount: activeDiscount,
    });
  };

  const recordAudit = async (action: string, targetPath: string, summary: string) => {
    const ev: AuditEvent = {
      id: `aud_${Date.now()}`,
      actorUid: activeUser.uid,
      actorRole: activeUser.role,
      action,
      targetPath,
      summary,
      createdAt: new Date().toISOString(),
    };
    setAuditEvents((prev) => [ev, ...prev]);
    if (firebaseUser && db) {
      try {
        await setDoc(doc(db, 'auditEvents', ev.id), {
          id: ev.id,
          actorUid: firebaseUser.uid,
          action: ev.action,
          targetPath: ev.targetPath,
          summary: ev.summary,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log write skipped:', err);
      }
    }
  };

  const placeOrder: AppContextValue['placeOrder'] = async ({
    neighbourhood,
    deliveryAddressNote,
    scheduledFor,
    idempotencyKey,
    quotedTotalPaise,
    confirmPriceChange,
  }) => {
    if (processedOrderKeys[idempotencyKey]) {
      return {
        ok: true,
        orderId: processedOrderKeys[idempotencyKey],
        message: 'Order already placed (duplicate submission prevented).',
      };
    }

    const rest = restaurants.find((r) => r.id === cartRestaurantId);
    if (!rest || cartItems.length === 0) {
      return { ok: false, message: 'Cart is empty or restaurant unavailable.' };
    }

    const newOrderId = `ord_${Date.now()}`;
    // Server-side PriceLock validation
    let breakdown: PriceBreakdown;
    let kitchenSync: ReturnType<typeof estimateDeliveryWindow>;

    try {
      const resp = await fetch('/api/pricing/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          commitOrderId: newOrderId,
          restaurant: rest,
          menuItems: menus.filter((m) => m.restaurantId === rest.id),
          selections: cartItems,
          settings: {
            platformFeePaise: settings.platformFeePaise,
            gstRatePercent: settings.gstRatePercent,
          },
          discount: activeDiscount,
        }),
      });
      const data = await resp.json();
      if (resp.status === 409 && data.existingOrderId) {
        return {
          ok: true,
          orderId: data.existingOrderId,
          message: data.message,
        };
      }
      if (!resp.ok || !data.ok) {
        return { ok: false, message: data.message || 'Server price verification failed.' };
      }
      breakdown = data.breakdown;
      kitchenSync = data.kitchenSync;
    } catch {
      const fallback = getCartPriceLock();
      if (!fallback || !fallback.ok) {
        return { ok: false, message: fallback ? fallback.message : 'Unable to calculate total.' };
      }
      breakdown = fallback.breakdown;
      kitchenSync = estimateDeliveryWindow({
        restaurant: rest,
        items: menus.filter((m) => cartItems.some((c) => c.menuItemId === m.id)),
      });
    }

    const delta = detectPriceDelta(quotedTotalPaise, breakdown.totalPaise);
    if (delta.changed && !confirmPriceChange) {
      return {
        ok: false,
        priceChanged: true,
        message: delta.reason || 'Price changed during verification. Please confirm.',
      };
    }

    const nowIso = new Date().toISOString();
    const newOrder: Order = {
      id: newOrderId,
      idempotencyKey,
      customerUid: activeUser.uid,
      customerName: activeUser.displayName,
      restaurantId: rest.id,
      restaurantName: rest.name,
      restaurantOwnerUid: rest.ownerUid,
      status: 'PENDING_CONFIRMATION',
      paymentStatus: 'PILOT_SIMULATED_PAID',
      paymentMethodLabel: 'Pilot Simulated Order (No live charge)',
      totalPaise: breakdown.totalPaise,
      itemsSummary: breakdown.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
      priceSnapshot: breakdown,
      deliveryWindowText: kitchenSync.windowLabel,
      kitchenSync,
      neighbourhood,
      deliveryAddressNote,
      scheduledFor,
      isDemo: isDemoMode,
      events: [
        {
          id: `ev_${Date.now()}`,
          orderId: newOrderId,
          actorUid: activeUser.uid,
          actorRole: 'customer',
          fromStatus: 'CART',
          toStatus: 'PENDING_CONFIRMATION',
          note: scheduledFor
            ? `Scheduled order placed for ${scheduledFor} with PriceLock total.`
            : 'Order placed with verified PriceLock snapshot.',
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (firebaseUser && db) {
      try {
        await setDoc(doc(db, 'orders', newOrderId), {
          id: newOrderId,
          idempotencyKey,
          customerUid: firebaseUser.uid,
          restaurantId: rest.id,
          restaurantOwnerUid: rest.ownerUid,
          status: 'PENDING_CONFIRMATION',
          paymentStatus: 'PILOT_SIMULATED_PAID',
          totalPaise: breakdown.totalPaise,
          itemsSummary: newOrder.itemsSummary,
          priceSnapshot: breakdown,
          deliveryWindowText: kitchenSync.windowLabel,
          neighbourhood,
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${newOrderId}`);
      }
    }

    setProcessedOrderKeys((prev) => ({ ...prev, [idempotencyKey]: newOrderId }));
    setOrders((prev) => [newOrder, ...prev]);
    setMenus((prev) =>
      prev.map((m) => {
        const bought = cartItems.find((c) => c.menuItemId === m.id);
        return bought ? { ...m, stockCount: Math.max(0, m.stockCount - bought.quantity) } : m;
      }),
    );
    clearCart();
    showToast(`Order ${newOrderId} placed.`);
    return { ok: true, orderId: newOrderId, message: 'Order created.' };
  };

  const transitionOrder: AppContextValue['transitionOrder'] = async (
    orderId,
    toStatus,
    note,
  ) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, message: 'Order not found.' };

    const effectiveRole: UserRole =
      activeUser.role === 'restaurant' ||
      activeUser.role === 'delivery' ||
      activeUser.role === 'admin'
        ? activeUser.role
        : 'customer';

    const check = canActorTransitionOrder({
      order,
      actorRole: effectiveRole,
      actorUid: activeUser.uid,
      toStatus,
    });
    if (!check.allowed) {
      return { ok: false, message: check.reason || 'Transition rejected.' };
    }

    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: toStatus,
              updatedAt: nowIso,
              events: [
                ...o.events,
                {
                  id: `ev_${Date.now()}`,
                  orderId,
                  actorUid: activeUser.uid,
                  actorRole: effectiveRole,
                  fromStatus: o.status,
                  toStatus,
                  note: note || `Status updated to ${toStatus}.`,
                  createdAt: nowIso,
                },
              ],
            }
          : o,
      ),
    );

    // Automatically open delivery assignment when KitchenSync reaches READY_FOR_PICKUP
    if (toStatus === 'READY_FOR_PICKUP') {
      setAssignments((prev) => {
        if (prev.some((a) => a.orderId === orderId)) return prev;
        return [
          {
            id: `asgn_${Date.now()}`,
            orderId: order.id,
            restaurantId: order.restaurantId,
            restaurantName: order.restaurantName,
            restaurantOwnerUid: order.restaurantOwnerUid,
            pickupNeighbourhood:
              restaurants.find((r) => r.id === order.restaurantId)?.neighbourhood || 'Pilot Zone',
            dropNeighbourhood: order.neighbourhood,
            customerFirstName: order.customerName.split(' ')[0],
            status: 'OPEN',
            payoutPaise: Math.max(3000, order.priceSnapshot.deliveryFeePaise + 1000),
            updatedAt: nowIso,
          },
          ...prev,
        ];
      });
    }

    showToast(`Order moved to ${toStatus.replace(/_/g, ' ')}.`);
    return { ok: true, message: 'Updated.' };
  };

  const toggleMenuAvailability = async (menuItemId: string) => {
    setMenus((prev) =>
      prev.map((m) =>
        m.id === menuItemId
          ? { ...m, isAvailable: !m.isAvailable, updatedAt: new Date().toISOString() }
          : m,
      ),
    );
    showToast('Menu availability updated.');
  };

  const updateMenuItem = async (menuItemId: string, patch: Partial<MenuItem>) => {
    setMenus((prev) =>
      prev.map((m) =>
        m.id === menuItemId ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m,
      ),
    );
    showToast('Menu item saved.');
  };

  const addMenuItem = async (item: Omit<MenuItem, 'id' | 'updatedAt'>) => {
    const created: MenuItem = {
      ...item,
      id: `menu_${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    setMenus((prev) => [created, ...prev]);
    showToast(`Added "${created.name}" to menu.`);
  };

  const updateRestaurantSettings = async (
    restaurantId: string,
    patch: Partial<Restaurant>,
  ) => {
    setRestaurants((prev) =>
      prev.map((r) =>
        r.id === restaurantId ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r,
      ),
    );
    showToast('Restaurant settings saved.');
  };

  const updateRestaurantStatusAdmin = async (
    restaurantId: string,
    status: Restaurant['status'],
  ) => {
    setRestaurants((prev) =>
      prev.map((r) =>
        r.id === restaurantId ? { ...r, status, updatedAt: new Date().toISOString() } : r,
      ),
    );
    await recordAudit('RESTAURANT_STATUS_CHANGED', `restaurants/${restaurantId}`, `Status set to ${status}`);
    showToast(`Restaurant marked ${status}.`);
  };

  const claimDeliveryAssignment = async (assignmentId: string) => {
    const target = assignments.find((a) => a.id === assignmentId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignmentId
          ? { ...a, deliveryPartnerUid: activeUser.uid, status: 'ACCEPTED', updatedAt: nowIso }
          : a,
      ),
    );
    setOrders((prev) =>
      prev.map((o) =>
        o.id === target.orderId ? { ...o, deliveryPartnerUid: activeUser.uid } : o,
      ),
    );
    showToast('Delivery assignment accepted.');
  };

  const updateAssignmentStatus = async (
    assignmentId: string,
    status: DeliveryAssignment['status'],
    exceptionNote?: string,
  ) => {
    const target = assignments.find((a) => a.id === assignmentId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignmentId ? { ...a, status, exceptionNote, updatedAt: nowIso } : a,
      ),
    );

    const orderMap: Record<DeliveryAssignment['status'], OrderStatus | null> = {
      OPEN: null,
      ACCEPTED: null,
      PICKED_UP: 'PICKED_UP',
      IN_TRANSIT: 'IN_TRANSIT',
      DELIVERED: 'DELIVERED',
      EXCEPTION: 'DELIVERY_FAILED',
    };
    const nextOrderStatus = orderMap[status];
    if (nextOrderStatus) {
      await transitionOrder(target.orderId, nextOrderStatus, exceptionNote);
    }
  };

  const saveMealPlan = async (plan: MealPlan) => {
    setMealPlans((prev) => [plan, ...prev.filter((p) => p.id !== plan.id)]);
    if (firebaseUser && db) {
      try {
        await setDoc(doc(db, 'mealPlans', plan.id), {
          id: plan.id,
          customerUid: firebaseUser.uid,
          title: plan.title,
          dailyBudgetPaise: plan.dailyBudgetPaise,
          estimatedTotalPaise: plan.estimatedTotalPaise,
          slots: plan.slots,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('MealPlan Firestore save skipped:', err);
      }
    }
    showToast('Meal plan saved.');
  };

  const createGroupOrder: AppContextValue['createGroupOrder'] = async ({
    restaurantId,
    neighbourhood,
    cutoffAt,
  }) => {
    const rest = restaurants.find((r) => r.id === restaurantId) || restaurants[0];
    const code = `FF-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const newGroup: GroupOrder = {
      id: `pool_${Date.now()}`,
      hostUid: activeUser.uid,
      hostName: activeUser.displayName,
      restaurantId: rest.id,
      restaurantName: rest.name,
      inviteCode: code,
      neighbourhood,
      status: 'OPEN',
      cutoffAt,
      routeEfficiencyNote: `Voluntary Neighbourhood Food Pool at ${rest.name}. Delivery fee splits dynamically as members confirm.`,
      members: [],
      createdAt: new Date().toISOString(),
    };
    setGroupOrders((prev) => [newGroup, ...prev]);
    showToast(`Food Pool created (Invite: ${code}).`);
    return newGroup;
  };

  const joinGroupOrder = async (groupId: string, item: MenuItem, quantity: number) => {
    setGroupOrders((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const existingMember = g.members.find((m) => m.uid === activeUser.uid);
        const lineTotal = item.pricePaise * quantity;
        const nextItems = existingMember
          ? [
              ...existingMember.items.filter((i) => i.menuItemId !== item.id),
              { menuItemId: item.id, name: item.name, quantity, lineTotalPaise: lineTotal },
            ]
          : [{ menuItemId: item.id, name: item.name, quantity, lineTotalPaise: lineTotal }];
        const nextSubtotal = nextItems.reduce((s, i) => s + i.lineTotalPaise, 0);
        const nextCount = nextItems.reduce((s, i) => s + i.quantity, 0);
        const updatedMember = {
          uid: activeUser.uid,
          displayName: activeUser.displayName,
          items: nextItems,
          itemCount: nextCount,
          subtotalPaise: nextSubtotal,
          estimatedDeliverySharePaise: 1250,
          confirmed: true,
          updatedAt: new Date().toISOString(),
        };
        const others = g.members.filter((m) => m.uid !== activeUser.uid);
        return { ...g, members: [...others, updatedMember] };
      }),
    );
    showToast(`Added ${item.name} to Food Pool.`);
  };

  const leaveGroupOrder = async (groupId: string) => {
    setGroupOrders((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, members: g.members.filter((m) => m.uid !== activeUser.uid) }
          : g,
      ),
    );
    showToast('Left Food Pool before cutoff.');
  };

  const reserveSurplus = async (listingId: string, quantity: number) => {
    const listing = surplusListings.find((l) => l.id === listingId);
    if (!listing) return { ok: false, message: 'Surplus listing not found.' };

    const nowIso = new Date().toISOString();
    const res = reserveSurplusListing({ listing, quantityRequested: quantity, nowIso });
    if (!res.ok) {
      return { ok: false, message: res.message };
    }

    if (firebaseUser && db) {
      const firestore = db;
      try {
        await runTransaction(firestore, async (tx) => {
          const ref = doc(firestore, 'surplusListings', listingId);
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const curQty = Number(snap.data().quantityAvailable || 0);
          if (curQty < quantity) throw new Error('Insufficient stock in Firestore');
          tx.update(ref, {
            quantityAvailable: curQty - quantity,
            status: curQty - quantity === 0 ? 'SOLD_OUT' : 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        });
      } catch (err) {
        console.warn('Firestore surplus transaction notice:', err);
      }
    }

    setSurplusListings((prev) =>
      prev.map((l) => (l.id === listingId ? res.updatedListing : l)),
    );
    showToast(`Reserved ${quantity} surplus box(es) from ${listing.restaurantName}.`);
    return { ok: true, message: 'Surplus meal reserved.' };
  };

  const publishSurplus = async (listing: Omit<SurplusListing, 'id' | 'updatedAt'>) => {
    const created: SurplusListing = {
      ...listing,
      id: `surplus_${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    setSurplusListings((prev) => [created, ...prev]);
    showToast(`Published "${created.mealName}" on RescueWindow.`);
  };

  const createSupportTicket: AppContextValue['createSupportTicket'] = async ({
    orderId,
    category,
    description,
    requestRefundPaise,
  }) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, message: 'Order not found.' };

    let aiSuggestedCategory: SupportCategory = category;
    let aiDraftResponse =
      'Your TrustTrace report has been received for verification by our operations team.';
    try {
      const resp = await fetch('/api/ai/support-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          description,
          orderStatus: order.status,
          orderTotalPaise: order.totalPaise,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        aiSuggestedCategory = data.suggestedCategory || category;
        aiDraftResponse = data.draftResponse || aiDraftResponse;
      }
    } catch {
      // Fallback already set
    }

    const nowIso = new Date().toISOString();
    const ticket: SupportTicket = {
      id: `tkt_${Date.now()}`,
      orderId,
      customerUid: activeUser.uid,
      category,
      description,
      status: 'OPEN',
      aiSuggestedCategory,
      aiDraftResponse,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setTickets((prev) => [ticket, ...prev]);

    if (requestRefundPaise && requestRefundPaise > 0) {
      const elig = evaluateRefundEligibility({
        order,
        category,
        requestedAmountPaise: requestRefundPaise,
        autoRefundLimitPaise: settings.autoRefundLimitPaise,
      });
      const refundReq: RefundRequest = {
        id: `ref_${Date.now()}`,
        orderId,
        customerUid: activeUser.uid,
        amountPaise: requestRefundPaise,
        reason: description,
        eligibilityOutcome: elig.outcome,
        eligibilityReason: elig.reason,
        status: elig.valid ? 'PENDING_REVIEW' : 'REJECTED',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setRefunds((prev) => [refundReq, ...prev]);
    }

    showToast(`Support ticket ${ticket.id} submitted.`);
    return { ok: true, message: 'Support report submitted.' };
  };

  const reviewRefundAdmin = async (refundId: string, status: RefundRequest['status']) => {
    setRefunds((prev) =>
      prev.map((r) =>
        r.id === refundId ? { ...r, status, updatedAt: new Date().toISOString() } : r,
      ),
    );
    await recordAudit(
      'REFUND_REVIEWED',
      `refundRequests/${refundId}`,
      `Refund request marked ${status} (payment provider settlement not auto-executed in pilot).`,
    );
    showToast(`Refund request marked ${status}.`);
  };

  const updateTicketAdmin = async (
    ticketId: string,
    status: SupportTicket['status'],
    notes: string,
  ) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status,
              reviewerUid: activeUser.uid,
              resolutionNotes: notes,
              updatedAt: new Date().toISOString(),
            }
          : t,
      ),
    );
    await recordAudit('SUPPORT_TICKET_UPDATED', `supportTickets/${ticketId}`, `Ticket -> ${status}`);
    showToast(`Ticket ${ticketId} updated.`);
  };

  const updatePlatformSettingsAdmin = async (patch: Partial<PlatformSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch, updatedAt: new Date().toISOString() }));
    await recordAudit('PLATFORM_SETTINGS_UPDATED', 'platformSettings/global', 'Updated pilot fees/rules.');
    showToast('Platform settings updated.');
  };

  const updateUserProfile: AppContextValue['updateUserProfile'] = async (patch) => {
    if (liveUserProfile) {
      const updated = { ...liveUserProfile, ...patch, updatedAt: new Date().toISOString() };
      setLiveUserProfile(updated);
      if (firebaseUser && db) {
        try {
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
        }
      }
    } else {
      setUsersList((prev) =>
        prev.map((u) => (u.uid === activeUser.uid ? { ...u, ...patch } : u)),
      );
    }
    showToast('Profile preferences saved.');
  };

  const seedDemoToFirestore = async () => {
    if (!firebaseUser || !db) {
      showToast('Sign in with Google first to seed Firestore.');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const rest of SEED_RESTAURANTS.slice(0, 5)) {
        batch.set(doc(db, 'restaurants', rest.id), {
          id: rest.id,
          ownerUid: firebaseUser.uid,
          name: rest.name,
          cuisine: rest.cuisine,
          neighbourhood: rest.neighbourhood,
          description: rest.description,
          status: rest.status,
          isOpen: rest.isOpen,
          basePrepMinutes: rest.basePrepMinutes,
          openOrderCount: rest.openOrderCount,
          deliveryFeePaise: rest.deliveryFeePaise,
          packagingFeePaise: rest.packagingFeePaise,
          minOrderPaise: rest.minOrderPaise,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Seeded 5 demo restaurants to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'restaurants');
    }
  };

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        activeUser,
        isDemoMode,
        demoRole,
        setDemoRole,
        signInGoogle,
        logout,
        firestoreConnected,
        firestoreStatusMsg,
        health,
        lastError,
        clearError: () => setLastError(null),
        toast,
        showToast,
        settings,
        restaurants,
        menus,
        orders,
        assignments,
        groupOrders,
        mealPlans,
        surplusListings,
        tickets,
        refunds,
        usersList,
        auditEvents,
        cartRestaurantId,
        cartItems,
        promoCode,
        setPromoCode,
        activeDiscount,
        addToCart,
        updateCartQty,
        clearCart,
        getCartPriceLock,
        placeOrder,
        transitionOrder,
        toggleMenuAvailability,
        updateMenuItem,
        addMenuItem,
        updateRestaurantSettings,
        updateRestaurantStatusAdmin,
        claimDeliveryAssignment,
        updateAssignmentStatus,
        saveMealPlan,
        createGroupOrder,
        joinGroupOrder,
        leaveGroupOrder,
        reserveSurplus,
        publishSurplus,
        createSupportTicket,
        reviewRefundAdmin,
        updateTicketAdmin,
        updatePlatformSettingsAdmin,
        updateUserProfile,
        seedDemoToFirestore,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
