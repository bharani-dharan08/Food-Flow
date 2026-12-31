import React, { useMemo, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import { useApp } from '../services/appContext';
import { PortalShell, RequireRole } from '../components/PortalShell';
import { formatINR } from '../domain/pricelock';
import { ORDER_STATUS_LABELS } from '../domain/kitchensync';
import {
  calculateProfitPilotMetrics,
  generateProfitPilotCsv,
  simulateDiscountWhatIf,
} from '../domain/features';
import type { DietaryType } from '../domain/types';

const RESTAURANT_NAV = [
  { to: '/restaurant/dashboard', label: 'Overview' },
  { to: '/restaurant/orders', label: 'KitchenSync Orders' },
  { to: '/restaurant/menu', label: 'Menu' },
  { to: '/restaurant/inventory', label: 'Inventory & Costs' },
  { to: '/restaurant/analytics', label: 'ProfitPilot Analytics' },
  { to: '/restaurant/surplus', label: 'RescueWindow' },
  { to: '/restaurant/settings', label: 'Settings' },
];

function useOwnedRestaurant() {
  const { activeUser, restaurants, menus, orders, surplusListings } = useApp();
  const restaurant =
    restaurants.find((r) => r.ownerUid === activeUser.uid) || restaurants[0];
  const myMenus = menus.filter((m) => m.restaurantId === restaurant?.id);
  const myOrders = orders.filter((o) => o.restaurantId === restaurant?.id);
  const mySurplus = surplusListings.filter((s) => s.restaurantId === restaurant?.id);
  return { restaurant, myMenus, myOrders, mySurplus };
}

export const RestaurantDashboardPage: React.FC = () => {
  const { isDemoMode } = useApp();
  const { restaurant, myMenus, myOrders } = useOwnedRestaurant();

  const pendingCount = myOrders.filter((o) => o.status === 'PENDING_CONFIRMATION').length;
  const activeCount = myOrders.filter((o) =>
    ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.status),
  ).length;
  const totalSalesPaise = myOrders
    .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED')
    .reduce((s, o) => s + o.priceSnapshot.itemsSubtotalPaise, 0);

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle={isDemoMode ? 'DEMO DATA · Scoped to partner' : 'Live kitchen operations'}
        navItems={RESTAURANT_NAV}
      >
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-stone-900">Kitchen overview</h1>
          {isDemoMode && <span className="text-xs font-mono text-stone-500">DEMO DATA</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Pending confirmation</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D94E1F] mt-1">
              {pendingCount}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">In kitchen / ready</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {activeCount}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Active menu items</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {myMenus.filter((m) => m.isAvailable).length} / {myMenus.length}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <p className="text-xs text-stone-500">Food sales (pilot)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {formatINR(totalSalesPaise)}
            </p>
          </div>
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const RestaurantOrdersPage: React.FC = () => {
  const { transitionOrder } = useApp();
  const { restaurant, myOrders } = useOwnedRestaurant();

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle="KitchenSync order queue"
        navItems={RESTAURANT_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Incoming &amp; active orders</h1>

        {myOrders.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-600">
            No orders in queue for this restaurant.
          </div>
        ) : (
          <div className="space-y-4">
            {myOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-mono text-stone-500">
                    {order.id} · {ORDER_STATUS_LABELS[order.status]} · Est. {order.deliveryWindowText}
                  </p>
                  <h2 className="text-base font-bold text-stone-900 mt-0.5">{order.itemsSummary}</h2>
                  <p className="text-xs text-stone-600 mt-1">
                    Drop zone: {order.neighbourhood} · Total:{' '}
                    <span className="font-mono font-semibold">{formatINR(order.totalPaise)}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.status === 'PENDING_CONFIRMATION' && (
                    <>
                      <button
                        type="button"
                        onClick={() => transitionOrder(order.id, 'ACCEPTED', 'Accepted by kitchen')}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-green-800"
                      >
                        Accept order
                      </button>
                      <button
                        type="button"
                        onClick={() => transitionOrder(order.id, 'REJECTED', 'Kitchen capacity limit')}
                        className="px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-300 rounded-lg hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {order.status === 'ACCEPTED' && (
                    <button
                      type="button"
                      onClick={() => transitionOrder(order.id, 'PREPARING', 'Cooking started')}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
                    >
                      Start preparing
                    </button>
                  )}
                  {order.status === 'PREPARING' && (
                    <button
                      type="button"
                      onClick={() =>
                        transitionOrder(order.id, 'READY_FOR_PICKUP', 'Packed & ready for rider')
                      }
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
                    >
                      Mark ready for pickup
                    </button>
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

export const RestaurantMenuPage: React.FC = () => {
  const { addMenuItem, toggleMenuAvailability } = useApp();
  const { restaurant, myMenus } = useOwnedRestaurant();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Breakfast & Tiffin');
  const [priceInr, setPriceInr] = useState(140);
  const [dietaryType, setDietaryType] = useState<DietaryType>('veg');
  const [allergens, setAllergens] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !name.trim()) return;
    await addMenuItem({
      restaurantId: restaurant.id,
      restaurantOwnerUid: restaurant.ownerUid,
      name: name.trim(),
      category,
      description: 'Freshly prepared kitchen item.',
      pricePaise: Math.max(20, Math.round(priceInr)) * 100,
      isAvailable: true,
      stockCount: 20,
      prepComplexityMinutes: 6,
      dietaryType,
      allergens: allergens
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      allergenVerified: true,
      ingredientCostPaise: Math.round(priceInr * 100 * 0.36),
      packagingCostPaise: 900,
      costAssumptionSource: 'Restaurant entry',
      costUpdatedAt: new Date().toISOString(),
      imageUrl: restaurant.imageUrl,
    });
    setName('');
    setAllergens('');
  };

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle="Menu catalog"
        navItems={RESTAURANT_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Menu management</h1>

        <form onSubmit={handleAdd} className="bg-white border border-stone-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="m-name" className="block text-xs font-medium text-stone-700 mb-1">
              Dish name
            </label>
            <input
              id="m-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Millet Pongal Bowl"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="m-price" className="block text-xs font-medium text-stone-700 mb-1">
              Price (₹ INR)
            </label>
            <input
              id="m-price"
              type="number"
              min={20}
              value={priceInr}
              onChange={(e) => setPriceInr(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="m-diet" className="block text-xs font-medium text-stone-700 mb-1">
              Diet
            </label>
            <select
              id="m-diet"
              value={dietaryType}
              onChange={(e) => setDietaryType(e.target.value as DietaryType)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              <option value="veg">Veg</option>
              <option value="vegan">Vegan</option>
              <option value="non-veg">Non-veg</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Add dish
          </button>
          <div className="sm:col-span-3">
            <label htmlFor="m-cat" className="block text-xs font-medium text-stone-700 mb-1">
              Category
            </label>
            <input
              id="m-cat"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="m-allergens" className="block text-xs font-medium text-stone-700 mb-1">
              Allergens (comma-separated)
            </label>
            <input
              id="m-allergens"
              type="text"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="dairy, peanuts"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
        </form>

        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Dish</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {myMenus.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-4 font-semibold text-stone-900">{item.name}</td>
                  <td className="py-3 px-4 text-stone-600">{item.category}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(item.pricePaise)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{item.stockCount}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleMenuAvailability(item.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                        item.isAvailable
                          ? 'bg-green-50 text-[#15803D] border border-green-200'
                          : 'bg-stone-100 text-stone-600 border border-stone-200'
                      }`}
                    >
                      {item.isAvailable ? 'Available' : 'Paused'}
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

export const RestaurantInventoryPage: React.FC = () => {
  const { updateMenuItem } = useApp();
  const { restaurant, myMenus } = useOwnedRestaurant();

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle="Stock & estimated cost assumptions"
        navItems={RESTAURANT_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Inventory &amp; unit cost assumptions</h1>
        <p className="text-sm text-stone-600">
          Ingredient and packaging cost entries are marked as restaurant-supplied estimates (not audited accounting books).
        </p>

        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Dish</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Est. Ingredient Cost</th>
                <th className="py-3 px-4 text-right">Est. Packaging Cost</th>
                <th className="py-3 px-4">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {myMenus.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-4 font-semibold text-stone-900">{item.name}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateMenuItem(item.id, { stockCount: Math.max(0, item.stockCount - 1) })
                        }
                        className="w-7 h-7 border border-stone-300 rounded text-xs"
                      >
                        −
                      </button>
                      <span className="font-mono tabular-nums w-8 text-center">{item.stockCount}</span>
                      <button
                        type="button"
                        onClick={() => updateMenuItem(item.id, { stockCount: item.stockCount + 5 })}
                        className="w-7 h-7 border border-stone-300 rounded text-xs"
                      >
                        +5
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(item.ingredientCostPaise ?? 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(item.packagingCostPaise ?? 0)}
                  </td>
                  <td className="py-3 px-4 text-xs text-stone-500">
                    {item.costAssumptionSource || 'Default estimate'}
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

export const RestaurantAnalyticsPage: React.FC = () => {
  const { isDemoMode } = useApp();
  const { restaurant, myMenus, myOrders } = useOwnedRestaurant();

  const metrics = useMemo(
    () => calculateProfitPilotMetrics({ menus: myMenus, orders: myOrders }),
    [myMenus, myOrders],
  );

  const [simDiscountPct, setSimDiscountPct] = useState(10);
  const [simLiftPct, setSimLiftPct] = useState(25);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const topItem = metrics[0];
  const topMenu = myMenus.find((m) => m.id === topItem?.menuItemId);
  const whatIf = topMenu
    ? simulateDiscountWhatIf({
        unitPricePaise: topMenu.pricePaise,
        unitIngredientCostPaise: topMenu.ingredientCostPaise ?? Math.round(topMenu.pricePaise * 0.38),
        unitPackagingCostPaise: topMenu.packagingCostPaise ?? 1000,
        currentUnits: Math.max(5, topItem.unitsSold || 10),
        proposedDiscountPercent: simDiscountPct,
        projectedVolumeLiftPercent: simLiftPct,
      })
    : null;

  const cancelled = myOrders.filter(
    (o) => o.status === 'CANCELLED' || o.status === 'REJECTED',
  ).length;
  const cancelRate = myOrders.length > 0 ? (cancelled / myOrders.length) * 100 : 0;

  const downloadCsv = () => {
    const csv = generateProfitPilotCsv(metrics);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `profitpilot_${restaurant?.id || 'report'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const generateAiBrief = async () => {
    setLoadingAi(true);
    try {
      const resp = await fetch('/api/ai/restaurant-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantName: restaurant?.name || 'Kitchen',
          orderCount: myOrders.length,
          cancellationRatePercent: cancelRate,
          avgPrepMinutes: restaurant?.basePrepMinutes ?? 15,
          topItems: metrics.slice(0, 3).map((m) => ({
            name: m.name,
            unitsSold: m.unitsSold,
            estimatedMarginInr: m.estimatedContributionMarginPaise / 100,
          })),
        }),
      });
      const data = await resp.json();
      setAiSummary(data.summary);
    } catch {
      setAiSummary('Summary unavailable. Review contribution margin table below.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle={isDemoMode ? 'DEMO DATA · Estimated margins' : 'ProfitPilot intelligence'}
        navItems={RESTAURANT_NAV}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              ProfitPilot — Contribution margin intelligence
            </h1>
            <p className="text-xs text-stone-600 mt-1">
              Contribution margin = Net sales − est. ingredient cost − est. packaging cost − est. variable platform cost. Marked as estimated (not audited profit).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={generateAiBrief}
              disabled={loadingAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingAi ? 'Summarizing...' : 'AI summary'}</span>
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        {aiSummary && (
          <div className="bg-stone-100 border border-stone-200 rounded-xl p-4 text-sm text-stone-800">
            {aiSummary}
          </div>
        )}

        <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4 text-right">Units</th>
                <th className="py-3 px-4 text-right">Net Sales</th>
                <th className="py-3 px-4 text-right">Est. Costs</th>
                <th className="py-3 px-4 text-right">Est. Margin</th>
                <th className="py-3 px-4 text-right">Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {metrics.map((m) => (
                <tr key={m.menuItemId}>
                  <td className="py-3 px-4 font-semibold text-stone-900">{m.name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{m.unitsSold}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(m.netSalesPaise)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-stone-600">
                    {formatINR(
                      m.estimatedIngredientCostPaise +
                        m.estimatedPackagingCostPaise +
                        m.estimatedVariablePlatformCostPaise,
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#15803D]">
                    {formatINR(m.estimatedContributionMarginPaise)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {m.marginPercent.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* What-If Simulator */}
        {whatIf && topMenu && (
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-stone-900">
              Discount what-if simulator ({topMenu.name})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sim-disc" className="block text-xs font-medium text-stone-700 mb-1">
                  Proposed discount: {simDiscountPct}%
                </label>
                <input
                  id="sim-disc"
                  type="range"
                  min={0}
                  max={35}
                  value={simDiscountPct}
                  onChange={(e) => setSimDiscountPct(Number(e.target.value))}
                  className="w-full accent-[#E85D2A]"
                />
              </div>
              <div>
                <label htmlFor="sim-lift" className="block text-xs font-medium text-stone-700 mb-1">
                  Assumed volume lift: +{simLiftPct}%
                </label>
                <input
                  id="sim-lift"
                  type="range"
                  min={0}
                  max={80}
                  value={simLiftPct}
                  onChange={(e) => setSimLiftPct(Number(e.target.value))}
                  className="w-full accent-[#E85D2A]"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-stone-100 text-xs">
              <div>
                <span className="text-stone-500 block">Baseline est. margin</span>
                <span className="text-base font-bold font-mono tabular-nums">
                  {formatINR(whatIf.baselineMarginPaise)}
                </span>
              </div>
              <div>
                <span className="text-stone-500 block">Simulated margin ({whatIf.projectedUnits} units)</span>
                <span className="text-base font-bold font-mono tabular-nums text-stone-900">
                  {formatINR(whatIf.projectedMarginPaise)}
                </span>
              </div>
              <div>
                <span className="text-stone-500 block">Net delta</span>
                <span
                  className={`text-base font-bold font-mono tabular-nums ${
                    whatIf.deltaPaise >= 0 ? 'text-[#15803D]' : 'text-red-700'
                  }`}
                >
                  {whatIf.deltaPaise >= 0 ? '+' : ''}
                  {formatINR(whatIf.deltaPaise)}
                </span>
              </div>
            </div>
          </section>
        )}
      </PortalShell>
    </RequireRole>
  );
};

export const RestaurantSurplusPage: React.FC = () => {
  const { publishSurplus } = useApp();
  const { restaurant, mySurplus } = useOwnedRestaurant();

  const [mealName, setMealName] = useState('');
  const [qty, setQty] = useState(4);
  const [discountedInr, setDiscountedInr] = useState(85);
  const [originalInr, setOriginalInr] = useState(180);
  const [handling, setHandling] = useState('Consume within 4 hours or refrigerate below 5°C.');

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !mealName.trim()) return;
    const expires = new Date(Date.now() + 5 * 3600_000).toISOString();
    await publishSurplus({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantOwnerUid: restaurant.ownerUid,
      mealName: mealName.trim(),
      description: 'End-of-batch surplus pack published directly from kitchen.',
      quantityAvailable: qty,
      discountedPricePaise: discountedInr * 100,
      originalPricePaise: Math.max(discountedInr, originalInr) * 100,
      fulfillmentMode: 'PICKUP_OR_DELIVERY',
      handlingInstructions: handling,
      allergens: ['dairy'],
      allergenVerified: true,
      packagedAt: new Date().toISOString(),
      expiresAt: expires,
      status: 'ACTIVE',
      imageUrl: restaurant.imageUrl,
    });
    setMealName('');
  };

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant?.name || 'Restaurant Partner'}
        subtitle="RescueWindow publisher"
        navItems={RESTAURANT_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Publish surplus meal batch</h1>

        <form onSubmit={handlePublish} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="sur-name" className="block text-xs font-medium text-stone-700 mb-1">
                Surplus batch title
              </label>
              <input
                id="sur-name"
                type="text"
                required
                value={mealName}
                onChange={(e) => setMealName(e.target.value)}
                placeholder="e.g. Evening Tiffin Surplus Pack"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label htmlFor="sur-qty" className="block text-xs font-medium text-stone-700 mb-1">
                Portions
              </label>
              <input
                id="sur-qty"
                type="number"
                min={1}
                max={50}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label htmlFor="sur-price" className="block text-xs font-medium text-stone-700 mb-1">
                Surplus price (₹)
              </label>
              <input
                id="sur-price"
                type="number"
                min={20}
                value={discountedInr}
                onChange={(e) => setDiscountedInr(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="sur-orig" className="block text-xs font-medium text-stone-700 mb-1">
                Original price (₹)
              </label>
              <input
                id="sur-orig"
                type="number"
                min={20}
                value={originalInr}
                onChange={(e) => setOriginalInr(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sur-hand" className="block text-xs font-medium text-stone-700 mb-1">
                Storage &amp; handling instructions
              </label>
              <input
                id="sur-hand"
                type="text"
                required
                value={handling}
                onChange={(e) => setHandling(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Publish to RescueWindow
          </button>
        </form>

        <div className="space-y-3">
          {mySurplus.map((s) => (
            <div key={s.id} className="bg-white border border-stone-200 rounded-xl p-4 flex justify-between items-center">
              <div>
                <p className="font-bold text-stone-900 text-sm">{s.mealName}</p>
                <p className="text-xs text-stone-500">
                  {s.quantityAvailable} left · {s.status}
                </p>
              </div>
              <span className="font-mono font-bold text-stone-900">
                {formatINR(s.discountedPricePaise)}
              </span>
            </div>
          ))}
        </div>
      </PortalShell>
    </RequireRole>
  );
};

export const RestaurantSettingsPage: React.FC = () => {
  const { updateRestaurantSettings } = useApp();
  const { restaurant } = useOwnedRestaurant();

  const [isOpen, setIsOpen] = useState(restaurant?.isOpen ?? true);
  const [prepMins, setPrepMins] = useState(restaurant?.basePrepMinutes ?? 15);
  const [deliveryInr, setDeliveryInr] = useState((restaurant?.deliveryFeePaise ?? 2500) / 100);
  const [minOrderInr, setMinOrderInr] = useState((restaurant?.minOrderPaise ?? 10000) / 100);

  if (!restaurant) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateRestaurantSettings(restaurant.id, {
      isOpen,
      basePrepMinutes: prepMins,
      deliveryFeePaise: Math.round(deliveryInr * 100),
      minOrderPaise: Math.round(minOrderInr * 100),
    });
  };

  return (
    <RequireRole allowedRoles={['restaurant', 'admin']}>
      <PortalShell
        title={restaurant.name}
        subtitle="Kitchen operational settings"
        navItems={RESTAURANT_NAV}
      >
        <h1 className="text-2xl font-bold text-stone-900">Kitchen &amp; fee settings</h1>
        <form onSubmit={handleSave} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4 max-w-xl">
          <label className="flex items-center gap-2 text-sm font-medium text-stone-900">
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
              className="accent-[#E85D2A]"
            />
            <span>Kitchen open for incoming orders</span>
          </label>
          <div>
            <label htmlFor="rs-prep" className="block text-xs font-medium text-stone-700 mb-1">
              Base preparation time (minutes)
            </label>
            <input
              id="rs-prep"
              type="number"
              min={5}
              max={90}
              value={prepMins}
              onChange={(e) => setPrepMins(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="rs-deliv" className="block text-xs font-medium text-stone-700 mb-1">
              Delivery fee (₹ INR)
            </label>
            <input
              id="rs-deliv"
              type="number"
              min={0}
              value={deliveryInr}
              onChange={(e) => setDeliveryInr(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="rs-min" className="block text-xs font-medium text-stone-700 mb-1">
              Minimum order (₹ INR)
            </label>
            <input
              id="rs-min"
              type="number"
              min={0}
              value={minOrderInr}
              onChange={(e) => setMinOrderInr(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Save kitchen settings
          </button>
        </form>
      </PortalShell>
    </RequireRole>
  );
};
