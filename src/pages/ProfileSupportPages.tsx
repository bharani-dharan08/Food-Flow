import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../services/appContext';
import { formatINR } from '../domain/pricelock';
import type { DietaryType, SupportCategory } from '../domain/types';

export const ProfilePage: React.FC = () => {
  const { activeUser, updateUserProfile } = useApp();
  const [displayName, setDisplayName] = useState(activeUser.displayName);
  const [neighbourhood, setNeighbourhood] = useState(activeUser.neighbourhood || '');
  const [allergens, setAllergens] = useState((activeUser.allergensToAvoid || []).join(', '));
  const [diet, setDiet] = useState<DietaryType>(activeUser.dietaryPreferences?.[0] || 'veg');
  const [notifyOrders, setNotifyOrders] = useState(true);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile({
      displayName: displayName.trim(),
      neighbourhood: neighbourhood.trim(),
      dietaryPreferences: [diet],
      allergensToAvoid: allergens
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">Your profile &amp; privacy preferences</h1>

      <form onSubmit={handleSave} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <div>
          <label htmlFor="prof-name" className="block text-xs font-medium text-stone-700 mb-1">
            Display name
          </label>
          <input
            id="prof-name"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl"
          />
        </div>

        <div>
          <label htmlFor="prof-zone" className="block text-xs font-medium text-stone-700 mb-1">
            Default pilot neighbourhood
          </label>
          <input
            id="prof-zone"
            type="text"
            value={neighbourhood}
            onChange={(e) => setNeighbourhood(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-diet" className="block text-xs font-medium text-stone-700 mb-1">
              Dietary preference
            </label>
            <select
              id="prof-diet"
              value={diet}
              onChange={(e) => setDiet(e.target.value as DietaryType)}
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              <option value="veg">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="non-veg">Non-vegetarian</option>
              <option value="eggetarian">Eggetarian</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-allergens" className="block text-xs font-medium text-stone-700 mb-1">
              Allergens to avoid
            </label>
            <input
              id="prof-allergens"
              type="text"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="peanuts, dairy"
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-700 pt-2">
          <input
            type="checkbox"
            checked={notifyOrders}
            onChange={(e) => setNotifyOrders(e.target.checked)}
            className="rounded border-stone-300 accent-[#E85D2A]"
          />
          <span>Show KitchenSync milestone updates in portal</span>
        </label>

        <button
          type="submit"
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
        >
          Save preferences
        </button>
      </form>
    </div>
  );
};

export const SupportPage: React.FC = () => {
  const { activeUser, orders, tickets, refunds, createSupportTicket } = useApp();
  const [searchParams] = useSearchParams();
  const myOrders = orders.filter((o) => o.customerUid === activeUser.uid);

  const [orderId, setOrderId] = useState(searchParams.get('orderId') || myOrders[0]?.id || '');
  const [category, setCategory] = useState<SupportCategory>('MISSING_ITEMS');
  const [description, setDescription] = useState('');
  const [requestRefundInr, setRequestRefundInr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const myTickets = tickets.filter((t) => t.customerUid === activeUser.uid);
  const myRefunds = refunds.filter((r) => r.customerUid === activeUser.uid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId || description.trim().length < 5) return;
    setSubmitting(true);
    const refundPaise = requestRefundInr ? Math.round(Number(requestRefundInr) * 100) : undefined;
    await createSupportTicket({
      orderId,
      category,
      description: description.trim(),
      requestRefundPaise: refundPaise,
    });
    setDescription('');
    setRequestRefundInr('');
    setSubmitting(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">TrustTrace — Order support &amp; disputes</h1>
        <p className="text-sm text-stone-600 mt-1">
          Submit structured order reports. Automated eligibility checks flag policy compliance, while human operators review and confirm any refund settlement.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-stone-900">Report an order issue</h2>

          <div>
            <label htmlFor="sup-order" className="block text-xs font-medium text-stone-700 mb-1">
              Related order
            </label>
            <select
              id="sup-order"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              {myOrders.length === 0 ? (
                <option value="">No orders available</option>
              ) : (
                myOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.restaurantName} ({formatINR(o.totalPaise)})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="sup-cat" className="block text-xs font-medium text-stone-700 mb-1">
              Issue category
            </label>
            <select
              id="sup-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportCategory)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              <option value="MISSING_ITEMS">Missing items</option>
              <option value="INCORRECT_ITEMS">Incorrect items</option>
              <option value="DAMAGED_PACKAGING">Damaged packaging</option>
              <option value="LATE_DELIVERY">Late delivery</option>
              <option value="RESTAURANT_CANCELLATION">Restaurant cancellation</option>
              <option value="PAYMENT_OR_REFUND">Payment or refund problem</option>
              <option value="OTHER">Other issue</option>
            </select>
          </div>

          <div>
            <label htmlFor="sup-desc" className="block text-xs font-medium text-stone-700 mb-1">
              Description
            </label>
            <textarea
              id="sup-desc"
              rows={3}
              required
              minLength={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label htmlFor="sup-refund" className="block text-xs font-medium text-stone-700 mb-1">
              Optional refund request amount (₹ INR)
            </label>
            <input
              id="sup-refund"
              type="number"
              min={1}
              value={requestRefundInr}
              onChange={(e) => setRequestRefundInr(e.target.value)}
              placeholder="Leave blank if no refund requested"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || myOrders.length === 0}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] disabled:opacity-50"
          >
            {submitting ? 'Logging TrustTrace report...' : 'Submit report'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-stone-200 rounded-2xl p-6">
            <h2 className="text-base font-bold text-stone-900 mb-3">
              Your TrustTrace tickets ({myTickets.length})
            </h2>
            {myTickets.length === 0 ? (
              <p className="text-sm text-stone-500">No support tickets filed.</p>
            ) : (
              <div className="space-y-3">
                {myTickets.map((t) => (
                  <div key={t.id} className="p-4 border border-stone-200 rounded-xl space-y-1.5">
                    <div className="flex justify-between text-xs font-mono text-stone-500">
                      <span>{t.id} · Order {t.orderId}</span>
                      <span className="font-semibold text-stone-900">{t.status}</span>
                    </div>
                    <p className="text-sm font-semibold text-stone-900">
                      {t.category.replace(/_/g, ' ')}
                    </p>
                    <p className="text-sm text-stone-600">{t.description}</p>
                    {t.aiDraftResponse && (
                      <p className="text-xs text-stone-500 bg-stone-50 p-2.5 rounded-lg">
                        Acknowledgement: {t.aiDraftResponse}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-stone-200 rounded-2xl p-6">
            <h2 className="text-base font-bold text-stone-900 mb-3">
              Refund requests ({myRefunds.length})
            </h2>
            {myRefunds.length === 0 ? (
              <p className="text-sm text-stone-500">No refund requests submitted.</p>
            ) : (
              <div className="space-y-3">
                {myRefunds.map((r) => (
                  <div key={r.id} className="p-4 border border-stone-200 rounded-xl">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-stone-500">{r.id} · Order {r.orderId}</span>
                      <span className="font-semibold text-stone-900">{r.status}</span>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-900 mt-1">
                      {formatINR(r.amountPaise)}
                    </p>
                    <p className="text-xs text-stone-600 mt-1">{r.eligibilityReason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
