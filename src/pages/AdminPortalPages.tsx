import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../services/appContext';
import { PortalShell, RequireRole } from '../components/PortalShell';
import { formatINR } from '../domain/pricelock';
import { ORDER_STATUS_LABELS } from '../domain/kitchensync';

const ADMIN_NAV = [
  { to: '/admin', label: 'Command Centre' },
  { to: '/admin/intelligence', label: 'Data Intelligence' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/restaurants', label: 'Restaurants' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/support', label: 'Support Queue' },
  { to: '/admin/refunds', label: 'Refunds' },
  { to: '/admin/settings', label: 'Platform Settings' },
  { to: '/admin/audit', label: 'Audit Trail' },
];

export const AdminOverviewPage: React.FC = () => {
  const { isDemoMode, orders, restaurants, tickets, refunds, surplusListings, health } = useApp();

  const cancelled = orders.filter((o) => o.status === 'CANCELLED' || o.status === 'REJECTED').length;
  const cancelRate = orders.length > 0 ? ((cancelled / orders.length) * 100).toFixed(1) : '0.0';

  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell
        title="Command Centre"
        subtitle={isDemoMode ? 'DEMO DATA · Operations' : 'Live platform admin'}
        navItems={ADMIN_NAV}
      >
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-stone-900">FoodFlow Command Centre</h1>
          {isDemoMode && <span className="text-xs font-mono font-semibold text-stone-600">DEMO DATA</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Total orders</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{orders.length}</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Cancellation / reject rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{cancelRate}%</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Open support tickets</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D94E1F] mt-1">
              {tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Pending refunds</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">
              {refunds.filter((r) => r.status === 'PENDING_REVIEW').length}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-stone-900">Operational readiness</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-stone-600">Approved kitchens open</dt>
                <dd className="font-mono tabular-nums font-semibold">
                  {restaurants.filter((r) => r.status === 'approved' && r.isOpen).length} / {restaurants.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-600">Active RescueWindow packs</dt>
                <dd className="font-mono tabular-nums font-semibold">
                  {surplusListings.filter((s) => s.status === 'ACTIVE').length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-600">Gemini AI integration</dt>
                <dd className="font-mono text-xs">
                  {health?.geminiConfigured ? 'Configured (server-side)' : 'Fallback mode (no API key)'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-600">Payment gateway</dt>
                <dd className="font-mono text-xs">
                  {health?.paymentIntegration.mode || 'PILOT_SIMULATED_ONLY'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-stone-900">Orders by lifecycle state</h2>
            <ul className="space-y-1.5 text-sm">
              {Object.entries(
                orders.reduce<Record<string, number>>((acc, o) => {
                  acc[o.status] = (acc[o.status] || 0) + 1;
                  return acc;
                }, {}),
              ).map(([status, count]) => (
                <li key={status} className="flex justify-between">
                  <span className="text-stone-700">{status}</span>
                  <span className="font-mono tabular-nums font-semibold">{count}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const AdminOrdersPage: React.FC = () => {
  const { orders } = useApp();
  const [search, setSearch] = useState('');
  const filtered = orders.filter(
    (o) =>
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.restaurantName.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="All orders" navItems={ADMIN_NAV}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-stone-900">Orders monitor</h1>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by order ID or kitchen..."
            aria-label="Filter orders"
            className="px-3.5 py-2 text-sm border border-stone-300 rounded-xl bg-white"
          />
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Restaurant</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td className="py-3 px-4 font-mono text-xs">{o.id}</td>
                  <td className="py-3 px-4 font-medium text-stone-900">{o.restaurantName}</td>
                  <td className="py-3 px-4 text-xs">{ORDER_STATUS_LABELS[o.status]}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(o.totalPaise)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link to={`/orders/${o.id}`} className="text-xs font-semibold text-[#D94E1F] hover:underline">
                      Timeline
                    </Link>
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

export const AdminRestaurantsPage: React.FC = () => {
  const { restaurants, updateRestaurantStatusAdmin } = useApp();

  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="Partner approval" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Restaurant accounts</h1>
        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Kitchen</th>
                <th className="py-3 px-4">Cuisine</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {restaurants.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-semibold text-stone-900">{r.name}</td>
                  <td className="py-3 px-4 text-stone-600">{r.cuisine}</td>
                  <td className="py-3 px-4 font-mono text-xs">{r.status}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => updateRestaurantStatusAdmin(r.id, 'approved')}
                      className="px-2.5 py-1 text-xs font-medium bg-green-50 text-[#15803D] border border-green-200 rounded"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRestaurantStatusAdmin(r.id, 'paused')}
                      className="px-2.5 py-1 text-xs font-medium bg-stone-100 text-stone-700 border border-stone-200 rounded"
                    >
                      Pause
                    </button>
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

export const AdminUsersPage: React.FC = () => {
  const { usersList } = useApp();
  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="User directory" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Pilot user accounts</h1>
        <p className="text-xs text-stone-600">
          Role changes in live Firebase mode require trusted admin updates protected by Firestore Security Rules.
        </p>
        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {usersList.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-4 font-semibold text-stone-900">{u.displayName}</td>
                  <td className="py-3 px-4 text-stone-600 font-mono text-xs">{u.email}</td>
                  <td className="py-3 px-4 font-mono text-xs">{u.role}</td>
                  <td className="py-3 px-4 text-xs">{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const AdminSupportPage: React.FC = () => {
  const { tickets, updateTicketAdmin } = useApp();
  const [notes, setNotes] = useState<Record<string, string>>({});

  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="TrustTrace queue" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Support ticket queue</h1>
        <div className="space-y-4">
          {tickets.map((t) => (
            <div key={t.id} className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div className="flex justify-between text-xs font-mono text-stone-500">
                <span>{t.id} · Order {t.orderId}</span>
                <span className="font-semibold text-stone-900">{t.status}</span>
              </div>
              <p className="text-sm font-bold text-stone-900">{t.category.replace(/_/g, ' ')}</p>
              <p className="text-sm text-stone-600">{t.description}</p>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                <input
                  type="text"
                  placeholder="Resolution notes..."
                  value={notes[t.id] || ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [t.id]: e.target.value }))}
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => updateTicketAdmin(t.id, 'RESOLVED', notes[t.id] || 'Resolved by operator.')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] rounded-lg"
                >
                  Resolve
                </button>
                <button
                  type="button"
                  onClick={() => updateTicketAdmin(t.id, 'ESCALATED', notes[t.id] || 'Escalated for audit.')}
                  className="px-3 py-1.5 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Escalate
                </button>
              </div>
            </div>
          ))}
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const AdminRefundsPage: React.FC = () => {
  const { refunds, reviewRefundAdmin } = useApp();
  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="Refund verification" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Refund requests</h1>
        <p className="text-xs text-stone-600">
          Approving a request marks it APPROVED_AWAITING_PROVIDER. Real payment refunds require confirmation from a connected payment gateway.
        </p>
        <div className="space-y-4">
          {refunds.map((r) => (
            <div key={r.id} className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-4">
              <div>
                <p className="text-xs font-mono text-stone-500">
                  {r.id} · Order {r.orderId} · {r.eligibilityOutcome}
                </p>
                <p className="text-base font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                  {formatINR(r.amountPaise)}
                </p>
                <p className="text-xs text-stone-600 mt-1">{r.reason}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono mr-2">{r.status}</span>
                <button
                  type="button"
                  onClick={() => reviewRefundAdmin(r.id, 'APPROVED_AWAITING_PROVIDER')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] rounded-lg"
                >
                  Approve (await provider)
                </button>
                <button
                  type="button"
                  onClick={() => reviewRefundAdmin(r.id, 'REJECTED')}
                  className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-300 rounded-lg"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const AdminSettingsPage: React.FC = () => {
  const { settings, updatePlatformSettingsAdmin } = useApp();
  const [pilotAreaName, setPilotAreaName] = useState(settings.pilotAreaName);
  const [platformFeeInr, setPlatformFeeInr] = useState(settings.platformFeePaise / 100);
  const [gstRatePercent, setGstRatePercent] = useState(settings.gstRatePercent);
  const [allowPreReadyDispatch, setAllowPreReadyDispatch] = useState(settings.allowPreReadyDispatch);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePlatformSettingsAdmin({
      pilotAreaName: pilotAreaName.trim(),
      platformFeePaise: Math.round(platformFeeInr * 100),
      gstRatePercent,
      allowPreReadyDispatch,
    });
  };

  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="Platform rules" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Platform settings</h1>
        <form onSubmit={handleSave} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4 max-w-xl">
          <div>
            <label htmlFor="as-area" className="block text-xs font-medium text-stone-700 mb-1">
              Operating pilot area
            </label>
            <input
              id="as-area"
              type="text"
              value={pilotAreaName}
              onChange={(e) => setPilotAreaName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="as-fee" className="block text-xs font-medium text-stone-700 mb-1">
                Platform fee (₹)
              </label>
              <input
                id="as-fee"
                type="number"
                min={0}
                value={platformFeeInr}
                onChange={(e) => setPlatformFeeInr(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label htmlFor="as-gst" className="block text-xs font-medium text-stone-700 mb-1">
                GST rate (%)
              </label>
              <input
                id="as-gst"
                type="number"
                min={0}
                max={28}
                value={gstRatePercent}
                onChange={(e) => setGstRatePercent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={allowPreReadyDispatch}
              onChange={(e) => setAllowPreReadyDispatch(e.target.checked)}
              className="accent-[#E85D2A]"
            />
            <span>Allow pre-readiness delivery partner dispatch</span>
          </label>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Save platform settings
          </button>
        </form>
      </PortalShell>
    </RequireRole>
  );
};

export const AdminAuditPage: React.FC = () => {
  const { auditEvents } = useApp();
  return (
    <RequireRole allowedRoles={['admin']}>
      <PortalShell title="Command Centre" subtitle="Immutable audit log" navItems={ADMIN_NAV}>
        <h1 className="text-2xl font-bold text-stone-900">Audit events</h1>
        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-3 px-4 font-mono text-xs text-stone-500">
                    {new Date(ev.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-stone-900">
                    {ev.action}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-stone-600">{ev.targetPath}</td>
                  <td className="py-3 px-4 text-stone-700">{ev.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PortalShell>
    </RequireRole>
  );
};
