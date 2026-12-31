import React, { useState } from 'react';
import { useApp } from '../services/appContext';
import { PortalShell, RequireRole } from '../components/PortalShell';
import { formatINR } from '../domain/pricelock';

const DELIVERY_NAV = [
  { to: '/delivery/dashboard', label: 'Overview' },
  { to: '/delivery/assignments', label: 'Assignments' },
  { to: '/delivery/history', label: 'History' },
  { to: '/delivery/earnings', label: 'Earnings' },
];

export const DeliveryDashboardPage: React.FC = () => {
  const { activeUser, assignments, isDemoMode } = useApp();
  const mine = assignments.filter((a) => a.deliveryPartnerUid === activeUser.uid);
  const open = assignments.filter((a) => a.status === 'OPEN');
  const completed = mine.filter((a) => a.status === 'DELIVERED');
  const totalPayout = completed.reduce((s, a) => s + a.payoutPaise, 0);

  return (
    <RequireRole allowedRoles={['delivery', 'admin']}>
      <PortalShell
        title="Delivery Partner"
        subtitle={isDemoMode ? 'DEMO DATA · Pilot Rider' : 'Active rider portal'}
        navItems={DELIVERY_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Delivery overview</h1>
        <p className="text-xs text-stone-600 bg-white border border-stone-200 rounded-xl p-3.5">
          Location notice: Live GPS tracking is not enabled in MVP pilot mode. Update pickup, transit, and delivery milestones manually upon physical handoff.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Eligible open pickups</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D94E1F] mt-1">
              {open.length}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Completed deliveries</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {completed.length}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Recorded earnings</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
              {formatINR(totalPayout)}
            </p>
          </div>
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const DeliveryAssignmentsPage: React.FC = () => {
  const { activeUser, assignments, claimDeliveryAssignment, updateAssignmentStatus } = useApp();
  const [exceptionInput, setExceptionInput] = useState<Record<string, string>>({});

  const visible = assignments.filter(
    (a) =>
      (a.status === 'OPEN' || a.deliveryPartnerUid === activeUser.uid) &&
      a.status !== 'DELIVERED' &&
      a.status !== 'EXCEPTION',
  );

  return (
    <RequireRole allowedRoles={['delivery', 'admin']}>
      <PortalShell
        title="Delivery Partner"
        subtitle="Eligible assignments"
        navItems={DELIVERY_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Active &amp; eligible assignments</h1>

        {visible.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-600">
            No ready-for-pickup assignments right now. Assignments appear once kitchens mark orders READY_FOR_PICKUP.
          </div>
        ) : (
          <div className="space-y-4">
            {visible.map((a) => (
              <div key={a.id} className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-stone-500">
                      {a.id} · Order {a.orderId} · Status: {a.status}
                    </p>
                    <h2 className="text-base font-bold text-stone-900 mt-0.5">
                      Pickup: {a.restaurantName} ({a.pickupNeighbourhood})
                    </h2>
                    <p className="text-sm text-stone-600 mt-1">
                      Drop zone: {a.dropNeighbourhood} · Customer: {a.customerFirstName}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-stone-500 block">Rider payout</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#15803D]">
                      {formatINR(a.payoutPaise)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-100">
                  {a.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => claimDeliveryAssignment(a.id)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
                    >
                      Accept assignment
                    </button>
                  )}
                  {a.status === 'ACCEPTED' && (
                    <button
                      type="button"
                      onClick={() => updateAssignmentStatus(a.id, 'PICKED_UP')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg"
                    >
                      Confirm pickup
                    </button>
                  )}
                  {a.status === 'PICKED_UP' && (
                    <button
                      type="button"
                      onClick={() => updateAssignmentStatus(a.id, 'IN_TRANSIT')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg"
                    >
                      Mark in transit
                    </button>
                  )}
                  {a.status === 'IN_TRANSIT' && (
                    <button
                      type="button"
                      onClick={() => updateAssignmentStatus(a.id, 'DELIVERED')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] rounded-lg"
                    >
                      Mark delivered
                    </button>
                  )}

                  {a.status !== 'OPEN' && (
                    <div className="flex items-center gap-2 ml-auto">
                      <input
                        type="text"
                        placeholder="Exception reason..."
                        value={exceptionInput[a.id] || ''}
                        onChange={(e) =>
                          setExceptionInput((prev) => ({ ...prev, [a.id]: e.target.value }))
                        }
                        className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateAssignmentStatus(
                            a.id,
                            'EXCEPTION',
                            exceptionInput[a.id] || 'Customer unreachable at drop point',
                          )
                        }
                        className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-300 rounded-lg hover:bg-red-50"
                      >
                        Report exception
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </PortalShell>
    </RequireRole>
  );
};

export const DeliveryHistoryPage: React.FC = () => {
  const { activeUser, assignments } = useApp();
  const history = assignments.filter(
    (a) =>
      a.deliveryPartnerUid === activeUser.uid &&
      (a.status === 'DELIVERED' || a.status === 'EXCEPTION'),
  );

  return (
    <RequireRole allowedRoles={['delivery', 'admin']}>
      <PortalShell title="Delivery Partner" subtitle="Completed trips" navItems={DELIVERY_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Assignment history</h1>
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Kitchen</th>
                <th className="py-3 px-4">Drop Zone</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {history.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-mono text-xs">{a.orderId}</td>
                  <td className="py-3 px-4 font-medium text-stone-900">{a.restaurantName}</td>
                  <td className="py-3 px-4 text-stone-600">{a.dropNeighbourhood}</td>
                  <td className="py-3 px-4 text-xs font-semibold">{a.status}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(a.payoutPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const DeliveryEarningsPage: React.FC = () => {
  const { activeUser, assignments } = useApp();
  const completed = assignments.filter(
    (a) => a.deliveryPartnerUid === activeUser.uid && a.status === 'DELIVERED',
  );
  const total = completed.reduce((s, a) => s + a.payoutPaise, 0);

  return (
    <RequireRole allowedRoles={['delivery', 'admin']}>
      <PortalShell title="Delivery Partner" subtitle="Earnings ledger" navItems={DELIVERY_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Calculated earnings</h1>
        <div className="bg-white border border-stone-200 rounded-2xl p-6">
          <p className="text-xs text-stone-500">Total settled pilot delivery payouts</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {formatINR(total)}
          </p>
          <p className="text-xs text-stone-500 mt-2">
            Calculated across {completed.length} completed assignment(s).
          </p>
        </div>
      </PortalShell>
    </RequireRole>
  );
};
