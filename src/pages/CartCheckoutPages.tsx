import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../services/appContext';
import { PriceLockSummary } from '../components/PriceLockSummary';
import { formatINR } from '../domain/pricelock';

export const CartPage: React.FC = () => {
  const {
    restaurants,
    menus,
    cartRestaurantId,
    cartItems,
    promoCode,
    setPromoCode,
    updateCartQty,
    clearCart,
    getCartPriceLock,
  } = useApp();

  const restaurant = restaurants.find((r) => r.id === cartRestaurantId);
  const priceLock = getCartPriceLock();

  if (cartItems.length === 0 || !restaurant) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <h1 className="text-xl font-bold text-stone-900 mb-2">Your cart is empty</h1>
          <p className="text-sm text-stone-600 mb-5">
            Browse local kitchens to see itemized PriceLock totals before checkout.
          </p>
          <Link
            to="/explore"
            className="inline-block px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Explore meals
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            to={`/restaurants/${restaurant.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to {restaurant.name}</span>
          </Link>
          <h1 className="text-2xl font-bold text-stone-900">Your cart</h1>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-100"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear cart</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
            {cartItems.map((entry) => {
              const item = menus.find((m) => m.id === entry.menuItemId);
              if (!item) return null;
              return (
                <div key={entry.menuItemId} className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-stone-900">{item.name}</h2>
                    <p className="text-xs text-stone-500 mt-0.5 font-mono tabular-nums">
                      {formatINR(item.pricePaise)} each · Stock: {item.stockCount}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, -1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="w-8 h-8 rounded-lg border border-stone-300 text-stone-800 font-semibold hover:bg-stone-50"
                    >
                      −
                    </button>
                    <span className="w-7 text-center text-sm font-mono tabular-nums font-semibold">
                      {entry.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 1)}
                      disabled={entry.quantity >= item.stockCount}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="w-8 h-8 rounded-lg border border-stone-300 text-stone-800 font-semibold hover:bg-stone-50 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-5">
            <label htmlFor="promo-code" className="block text-sm font-semibold text-stone-900 mb-2">
              Pilot promo code (optional)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="promo-code"
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Enter PILOT20 or CAMPUS30"
                className="flex-1 min-w-[200px] px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
              />
              <button
                type="button"
                onClick={() => setPromoCode('PILOT20')}
                className="px-3 py-2 text-xs font-medium bg-stone-100 text-stone-800 rounded-lg hover:bg-stone-200"
              >
                Apply PILOT20
              </button>
              <button
                type="button"
                onClick={() => setPromoCode('CAMPUS30')}
                className="px-3 py-2 text-xs font-medium bg-stone-100 text-stone-800 rounded-lg hover:bg-stone-200"
              >
                Apply CAMPUS30
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {priceLock && priceLock.ok ? (
            <>
              <PriceLockSummary breakdown={priceLock.breakdown} />
              <Link
                to="/checkout"
                className="block w-full text-center px-5 py-3 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] transition-colors"
              >
                Continue to checkout
              </Link>
            </>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-900">
              <p className="font-semibold mb-1">Cannot proceed to checkout yet</p>
              <p>{priceLock && !priceLock.ok ? priceLock.message : 'Unable to compute PriceLock total.'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CheckoutPage: React.FC = () => {
  const {
    activeUser,
    restaurants,
    cartRestaurantId,
    cartItems,
    getCartPriceLock,
    placeOrder,
  } = useApp();
  const navigate = useNavigate();

  const priceLock = getCartPriceLock();
  const restaurant = restaurants.find((r) => r.id === cartRestaurantId);

  const [neighbourhood, setNeighbourhood] = useState(
    activeUser.neighbourhood || '12th Main, Indiranagar Pilot Zone',
  );
  const [addressNote, setAddressNote] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsPriceConfirmation, setNeedsPriceConfirmation] = useState(false);

  const [checkoutNonce] = useState(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  );

  const idempotencyKey = useMemo(
    () => `idem_${activeUser.uid}_${cartRestaurantId || 'none'}_${checkoutNonce}`,
    [activeUser.uid, cartRestaurantId, checkoutNonce],
  );

  if (!priceLock || !priceLock.ok || !restaurant) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-stone-900 mb-2">Checkout unavailable</h1>
          <p className="text-sm text-stone-600 mb-5">
            {priceLock && !priceLock.ok
              ? priceLock.message
              : 'Add items to your cart before checking out.'}
          </p>
          <Link
            to="/cart"
            className="inline-block px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 rounded-xl"
          >
            Return to cart
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!addressNote.trim()) {
      setErrorMsg('Please enter a drop-off landmark or room/desk instruction.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    const res = await placeOrder({
      neighbourhood: neighbourhood.trim(),
      deliveryAddressNote: addressNote.trim(),
      scheduledFor: scheduledFor || undefined,
      idempotencyKey,
      quotedTotalPaise: priceLock.breakdown.totalPaise,
      confirmPriceChange: needsPriceConfirmation,
    });
    setSubmitting(false);

    if (res.priceChanged) {
      setNeedsPriceConfirmation(true);
      setErrorMsg(res.message);
      return;
    }
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    navigate(`/orders/${res.orderId}`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">Verified checkout · {restaurant.name}</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-stone-900">Delivery details</h2>

            <div>
              <label htmlFor="chk-zone" className="block text-xs font-medium text-stone-700 mb-1">
                Pilot neighbourhood / campus zone
              </label>
              <input
                id="chk-zone"
                type="text"
                required
                value={neighbourhood}
                onChange={(e) => setNeighbourhood(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
              />
            </div>

            <div>
              <label htmlFor="chk-note" className="block text-xs font-medium text-stone-700 mb-1">
                Building, gate, or desk drop-off note
              </label>
              <input
                id="chk-note"
                type="text"
                required
                value={addressNote}
                onChange={(e) => setAddressNote(e.target.value)}
                placeholder="e.g. Gate 2 Reception, call on arrival"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
              />
            </div>

            <div>
              <label htmlFor="chk-schedule" className="block text-xs font-medium text-stone-700 mb-1">
                Delivery timing (optional schedule)
              </label>
              <select
                id="chk-schedule"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
              >
                <option value="">Immediate (KitchenSync preparation-aware window)</option>
                <option value="Today 13:00–13:30 IST">Schedule: Today 13:00–13:30 IST</option>
                <option value="Today 20:00–20:30 IST">Schedule: Today 20:00–20:30 IST</option>
              </select>
            </div>
          </section>

          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-stone-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-stone-900">Pilot payment boundary</h2>
                <p className="text-sm text-stone-600 mt-1 leading-relaxed">
                  Live payment gateway collection is disabled in MVP Phase 1. Placing this order records a{' '}
                  <span className="font-mono text-xs font-semibold">PILOT_SIMULATED_PAID</span> status without collecting card or UPI credentials.
                </p>
              </div>
            </div>
          </section>

          {errorMsg && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-xl p-4 text-sm">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <PriceLockSummary breakdown={priceLock.breakdown} />
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-5 py-3.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Verifying PriceLock on server...'
              : needsPriceConfirmation
                ? `Confirm updated total (${formatINR(priceLock.breakdown.totalPaise)})`
                : `Place pilot order · ${formatINR(priceLock.breakdown.totalPaise)}`}
          </button>
          <p className="text-xs text-stone-500 text-center">
            Server recalculates and verifies item availability before creating the order.
          </p>
        </div>
      </form>
    </div>
  );
};
