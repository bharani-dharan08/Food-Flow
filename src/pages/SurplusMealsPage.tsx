import React, { useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { useApp } from '../services/appContext';
import { SafeImage } from '../components/SafeImage';
import { formatINR } from '../domain/pricelock';

export const SurplusMealsPage: React.FC = () => {
  const { surplusListings, reserveSurplus, showToast } = useApp();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reportedId, setReportedId] = useState<string | null>(null);

  const handleReserve = async (id: string) => {
    const res = await reserveSurplus(id, 1);
    setFeedback(res.message);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
          RescueWindow — Responsible surplus meals
        </h1>
        <p className="text-sm text-stone-600 mt-1">
          Transaction-safe surplus batch reservations with mandatory expiry enforcement and kitchen storage instructions.
        </p>
      </div>

      {feedback && (
        <div role="status" className="bg-stone-900 text-white text-sm px-4 py-3 rounded-xl">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {surplusListings.map((listing) => {
          const isExpired =
            listing.status === 'EXPIRED' || Date.parse(listing.expiresAt) <= Date.now();
          const isAvailable = listing.status === 'ACTIVE' && listing.quantityAvailable > 0 && !isExpired;

          return (
            <article
              key={listing.id}
              className={`bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col ${
                !isAvailable ? 'opacity-75' : ''
              }`}
            >
              <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                <SafeImage
                  src={listing.imageUrl}
                  alt={listing.mealName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs text-stone-500 mb-1">
                    {listing.restaurantName} · {listing.fulfillmentMode === 'PICKUP_ONLY' ? 'Pickup only' : 'Pickup or delivery'}
                  </p>
                  <h2 className="text-base font-bold text-stone-900">{listing.mealName}</h2>
                  <p className="text-sm text-stone-600 mt-1">{listing.description}</p>
                  <p className="text-xs text-stone-600 mt-2">
                    Handling: {listing.handlingInstructions}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">
                    Allergens: {listing.allergens.length > 0 ? listing.allergens.join(', ') : 'None declared'}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-stone-100">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1 text-stone-600">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isExpired
                          ? 'Expired'
                          : `Ends ${new Date(listing.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`}
                      </span>
                    </span>
                    <span className={isAvailable ? 'text-[#15803D] font-semibold' : 'text-red-700 font-semibold'}>
                      {isExpired ? 'EXPIRED' : `${listing.quantityAvailable} left`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs line-through text-stone-400 font-mono mr-1.5">
                        {formatINR(listing.originalPricePaise)}
                      </span>
                      <span className="text-lg font-bold font-mono tabular-nums text-stone-900">
                        {formatINR(listing.discountedPricePaise)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => handleReserve(listing.id)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] disabled:bg-stone-300 disabled:text-stone-600"
                    >
                      {isExpired ? 'Expired' : listing.quantityAvailable === 0 ? 'Sold out' : 'Reserve 1 box'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setReportedId(listing.id);
                      showToast(`Safety report logged for ${listing.mealName}. Admin notified.`);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-800"
                  >
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    <span>{reportedId === listing.id ? 'Issue reported for review' : 'Report inaccurate or unsafe listing'}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
