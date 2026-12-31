import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { useApp } from '../services/appContext';
import { calculatePoolMemberShares } from '../domain/features';
import { formatINR } from '../domain/pricelock';

export const GroupOrdersPage: React.FC = () => {
  const {
    activeUser,
    restaurants,
    menus,
    groupOrders,
    createGroupOrder,
    joinGroupOrder,
    leaveGroupOrder,
  } = useApp();

  const [selectedRestId, setSelectedRestId] = useState(restaurants[0]?.id || '');
  const [neighbourhood, setNeighbourhood] = useState(
    activeUser.neighbourhood || '12th Main, Indiranagar Pilot Zone',
  );
  const [cutoffTime, setCutoffTime] = useState('2026-12-18T13:00:00.000Z');
  const [selectedDishByGroup, setSelectedDishByGroup] = useState<Record<string, string>>({});

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestId || !neighbourhood.trim()) return;
    await createGroupOrder({
      restaurantId: selectedRestId,
      neighbourhood: neighbourhood.trim(),
      cutoffAt: cutoffTime,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Neighbourhood Food Pool — Voluntary shared delivery
        </h1>
        <p className="text-sm text-stone-600 mt-1">
          Pool scheduled orders with neighbours or campus peers to split delivery fees transparently. Personal street addresses are never shown to other group members.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-stone-900">Create a Food Pool</h2>
          <div>
            <label htmlFor="pool-rest" className="block text-xs font-medium text-stone-700 mb-1">
              Restaurant
            </label>
            <select
              id="pool-rest"
              value={selectedRestId}
              onChange={(e) => setSelectedRestId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (Base delivery {formatINR(r.deliveryFeePaise)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pool-zone" className="block text-xs font-medium text-stone-700 mb-1">
              Shared drop zone label
            </label>
            <input
              id="pool-zone"
              type="text"
              required
              value={neighbourhood}
              onChange={(e) => setNeighbourhood(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="pool-cutoff" className="block text-xs font-medium text-stone-700 mb-1">
              Order cutoff time
            </label>
            <input
              id="pool-cutoff"
              type="text"
              required
              value={cutoffTime}
              onChange={(e) => setCutoffTime(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-xl"
            />
          </div>
          <button
            type="submit"
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Create shared pool
          </button>
        </form>

        <div className="lg:col-span-8 space-y-5">
          {groupOrders.map((group) => {
            const rest = restaurants.find((r) => r.id === group.restaurantId);
            const restMenus = menus.filter(
              (m) => m.restaurantId === group.restaurantId && m.isAvailable,
            );
            const share = calculatePoolMemberShares({
              group,
              baseDeliveryFeePaise: rest?.deliveryFeePaise ?? 2500,
            });
            const isMember = group.members.some((m) => m.uid === activeUser.uid);
            const chosenDishId = selectedDishByGroup[group.id] || restMenus[0]?.id || '';

            return (
              <section
                key={group.id}
                className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-stone-500">
                      Invite code: {group.inviteCode} · Cutoff: {new Date(group.cutoffAt).toLocaleString('en-IN')}
                    </p>
                    <h2 className="text-lg font-bold text-stone-900 mt-0.5">
                      {group.restaurantName} · {group.neighbourhood}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">{share.batchReason}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{group.members.length} participant(s)</span>
                    </span>
                    <p className="text-xs font-mono tabular-nums text-stone-700 mt-1">
                      Delivery share: {formatINR(share.perMemberDeliveryPaise)} / person
                    </p>
                  </div>
                </div>

                {/* Members List (Address PII Isolated) */}
                {group.members.length > 0 && (
                  <div className="border-t border-stone-100 pt-3">
                    <h3 className="text-xs font-semibold text-stone-700 mb-2">
                      Participants (only names &amp; item counts shared)
                    </h3>
                    <ul className="space-y-1.5 text-sm">
                      {group.members.map((m) => (
                        <li key={m.uid} className="flex items-center justify-between text-stone-700">
                          <span>
                            {m.displayName} ({m.itemCount} item{m.itemCount === 1 ? '' : 's'})
                          </span>
                          <span className="font-mono tabular-nums text-stone-900">
                            {formatINR(m.subtotalPaise)} + {formatINR(share.perMemberDeliveryPaise)} delivery
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Join / Add Item Controls */}
                <div className="border-t border-stone-100 pt-4 flex flex-wrap items-center gap-3">
                  <select
                    aria-label={`Select dish for ${group.restaurantName}`}
                    value={chosenDishId}
                    onChange={(e) =>
                      setSelectedDishByGroup((prev) => ({ ...prev, [group.id]: e.target.value }))
                    }
                    className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                  >
                    {restMenus.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({formatINR(item.pricePaise)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const dish = restMenus.find((m) => m.id === chosenDishId);
                      if (dish) joinGroupOrder(group.id, dish, 1);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
                  >
                    {isMember ? 'Add another item' : 'Join & add item'}
                  </button>
                  {isMember && (
                    <button
                      type="button"
                      onClick={() => leaveGroupOrder(group.id)}
                      className="px-3.5 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50"
                    >
                      Leave pool
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
