import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, LifeBuoy } from 'lucide-react';
import { useApp } from '../services/appContext';
import { formatINR } from '../domain/pricelock';
import { ORDER_STATUS_LABELS } from '../domain/kitchensync';
import { PriceLockSummary } from '../components/PriceLockSummary';
import type { OrderStatus } from '../domain/types';

const PIPELINE_STEPS: OrderStatus[] = [
  'PENDING_CONFIRMATION',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
];

export const OrdersListPage: React.FC = () => {
  const { activeUser, orders } = useApp();
  const myOrders = orders.filter((o) => o.customerUid === activeUser.uid);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Your orders</h1>
          <p className="text-sm text-stone-600 mt-1">
            Track KitchenSync preparation milestones and inspect verified PriceLock receipts.
          </p>
        </div>
        <Link
          to="/explore"
          className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
        >
          Order new meal
        </Link>
      </div>

      {myOrders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <h2 className="text-lg font-bold text-stone-900 mb-1">No orders yet</h2>
          <p className="text-sm text-stone-600 mb-4">
            Orders placed from Explore or Meal OS appear here with live status updates.
          </p>
          <Link
            to="/explore"
            className="inline-block px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-lg"
          >
            Browse kitchens
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {myOrders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="block bg-white border border-stone-200 rounded-2xl p-5 hover:shadow-sm transition-shadow"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-stone-500">
                    {order.id} · {new Date(order.createdAt).toLocaleString('en-IN')}
                  </p>
                  <h2 className="text-base font-bold text-stone-900 mt-0.5">
                    {order.restaurantName}
                  </h2>
                  <p className="text-sm text-stone-600 mt-1">{order.itemsSummary}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#D94E1F]">
                    {ORDER_STATUS_LABELS[order.status]}
                  </p>
                  <p className="text-base font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                    {formatINR(order.totalPaise)}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Est. window: {order.deliveryWindowText}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { activeUser, orders, transitionOrder } = useApp();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const order = orders.find((o) => o.id === id);

  if (!order) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-stone-900 mb-2">Order not found</h1>
          <Link to="/orders" className="text-sm font-semibold text-[#D94E1F] hover:underline">
            Back to your orders
          </Link>
        </div>
      </div>
    );
  }

  // Ownership check on customer view
  if (
    activeUser.role === 'customer' &&
    order.customerUid !== activeUser.uid
  ) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center text-red-900">
          <h1 className="text-lg font-bold mb-1">Access denied</h1>
          <p className="text-sm">You can only inspect orders belonging to your own account.</p>
        </div>
      </div>
    );
  }

  const currentStepIdx = PIPELINE_STEPS.indexOf(order.status);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>All orders</span>
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-stone-500">
            Order {order.id} · {order.paymentMethodLabel}
          </p>
          <h1 className="text-2xl font-bold text-stone-900 mt-1">
            {ORDER_STATUS_LABELS[order.status]}
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {order.restaurantName} · Drop zone: {order.neighbourhood} ({order.deliveryAddressNote})
          </p>
        </div>

        <div className="flex items-center gap-3">
          {order.status === 'PENDING_CONFIRMATION' && !confirmCancel && (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
            >
              Cancel order
            </button>
          )}
          {confirmCancel && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
              <span className="text-xs text-red-900">Confirm cancel?</span>
              <button
                type="button"
                onClick={async () => {
                  await transitionOrder(order.id, 'CANCELLED', 'Cancelled by customer before confirmation.');
                  setConfirmCancel(false);
                }}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 rounded"
              >
                Yes, cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="px-2.5 py-1 text-xs text-stone-700"
              >
                Keep
              </button>
            </div>
          )}
          <Link
            to={`/support?orderId=${order.id}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
          >
            <LifeBuoy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>TrustTrace support</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* KitchenSync ETA */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#E85D2A]" aria-hidden="true" />
                <span>KitchenSync delivery window: {order.deliveryWindowText}</span>
              </h2>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              {order.kitchenSync.uncertaintyExplanation}
            </p>

            {/* Step Progress */}
            <ol className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-stone-100">
              {PIPELINE_STEPS.map((step, idx) => {
                const completed = currentStepIdx >= idx;
                return (
                  <li
                    key={step}
                    className={`p-3 rounded-xl border text-xs ${
                      completed
                        ? 'border-[#15803D]/30 bg-[#15803D]/5 text-stone-900'
                        : 'border-stone-200 text-stone-500'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                      {completed && <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />}
                      <span>{ORDER_STATUS_LABELS[step]}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Milestone Event Log */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6">
            <h2 className="text-base font-bold text-stone-900 mb-4">Order audit timeline</h2>
            <ul className="space-y-3 text-sm">
              {order.events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-start justify-between gap-4 pb-3 border-b border-stone-100 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      {ORDER_STATUS_LABELS[ev.toStatus]}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {ev.note} · Actor: <span className="font-mono">{ev.actorRole}</span>
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-stone-500 shrink-0">
                    {new Date(ev.createdAt).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="lg:col-span-5">
          <PriceLockSummary breakdown={order.priceSnapshot} />
        </div>
      </div>
    </div>
  );
};
