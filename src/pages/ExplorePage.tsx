import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RotateCcw, Search, Sparkles } from 'lucide-react';
import { useApp } from '../services/appContext';
import { SafeImage } from '../components/SafeImage';
import { formatINR, rankMealsByFinalEstimatedPrice } from '../domain/pricelock';
import { estimateDeliveryWindow } from '../domain/kitchensync';
import type { DietaryType } from '../domain/types';

export const ExplorePage: React.FC = () => {
  const { restaurants, menus, settings, addToCart } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [cuisine, setCuisine] = useState('All');
  const [dietary, setDietary] = useState<'all' | DietaryType>('all');
  const [maxBudgetInr, setMaxBudgetInr] = useState<string>(searchParams.get('budget') || '');
  const [maxDeliveryMins, setMaxDeliveryMins] = useState<number>(60);
  const [aiMatchedIds, setAiMatchedIds] = useState<string[] | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const cuisines = useMemo(
    () => ['All', ...Array.from(new Set(restaurants.map((r) => r.cuisine)))],
    [restaurants],
  );

  useEffect(() => {
    const q = searchParams.get('q');
    const b = searchParams.get('budget');
    if (q) setQuery(q);
    if (b) setMaxBudgetInr(b);
  }, [searchParams]);

  const maxBudgetPaise = useMemo(() => {
    const n = Number(maxBudgetInr);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
  }, [maxBudgetInr]);

  const rankedDishes = useMemo(() => {
    const base = rankMealsByFinalEstimatedPrice(menus, restaurants, maxBudgetPaise, settings);
    return base.filter(({ item, restaurant }) => {
      if (cuisine !== 'All' && restaurant.cuisine !== cuisine) return false;
      if (dietary !== 'all' && item.dietaryType !== dietary) return false;
      const ks = estimateDeliveryWindow({ restaurant, items: [item] });
      if (ks.maxMinutes > maxDeliveryMins) return false;
      if (aiMatchedIds && aiMatchedIds.length > 0 && !aiMatchedIds.includes(item.id)) {
        return false;
      }
      if (!aiMatchedIds && query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${item.name} ${item.description} ${restaurant.name} ${restaurant.cuisine}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menus, restaurants, maxBudgetPaise, settings, cuisine, dietary, maxDeliveryMins, aiMatchedIds, query]);

  const runSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setAiMatchedIds(null);
      setAiSummary(null);
      return;
    }
    setAiLoading(true);
    try {
      const catalog = menus.map((m) => {
        const r = restaurants.find((rest) => rest.id === m.restaurantId);
        return {
          id: m.id,
          name: m.name,
          restaurantName: r?.name || '',
          cuisine: r?.cuisine || '',
          dietaryType: m.dietaryType,
          priceInr: m.pricePaise / 100,
          description: m.description,
        };
      });
      const resp = await fetch('/api/ai/meal-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          maxBudgetInr: maxBudgetInr ? Number(maxBudgetInr) : null,
          catalog,
        }),
      });
      const data = await resp.json();
      setAiMatchedIds(Array.isArray(data.matchedIds) ? data.matchedIds : null);
      setAiSummary(data.summary || null);
    } catch {
      setAiMatchedIds(null);
      setAiSummary('Applied local catalog keyword matching.');
    } finally {
      setAiLoading(false);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCuisine('All');
    setDietary('all');
    setMaxBudgetInr('');
    setMaxDeliveryMins(60);
    setAiMatchedIds(null);
    setAiSummary(null);
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
            Explore meals by real final price
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Every dish displays its estimated PriceLock total (including delivery, packaging, platform fee, and 5% GST).
          </p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 self-start md:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset filters</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
        <form onSubmit={runSmartSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setAiMatchedIds(null);
                  setAiSummary(null);
                }
              }}
              placeholder="Try 'high protein veg lunch' or 'crispy dosa'..."
              aria-label="Search meals"
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="explore-budget" className="sr-only">
              Max final price INR
            </label>
            <input
              id="explore-budget"
              type="number"
              min={50}
              max={2000}
              value={maxBudgetInr}
              onChange={(e) => setMaxBudgetInr(e.target.value)}
              placeholder="Max final ₹"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="explore-window" className="sr-only">
              Max delivery window minutes
            </label>
            <select
              id="explore-window"
              value={maxDeliveryMins}
              onChange={(e) => setMaxDeliveryMins(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
            >
              <option value={35}>Under 35 min</option>
              <option value={45}>Under 45 min</option>
              <option value={60}>Under 60 min</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={aiLoading}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{aiLoading ? 'Searching...' : 'Smart search'}</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-stone-100">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cuisine filter">
            {cuisines.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCuisine(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  cuisine === c
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dietary preference filter">
            {(['all', 'veg', 'vegan', 'non-veg'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDietary(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                  dietary === d
                    ? 'bg-[#E85D2A] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {d === 'all' ? 'All diets' : d}
              </button>
            ))}
          </div>
        </div>

        {aiSummary && (
          <p className="text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg px-3.5 py-2">
            {aiSummary}
          </p>
        )}
      </section>

      {/* Results Grid */}
      {rankedDishes.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <h2 className="text-lg font-bold text-stone-900 mb-1">No matching meals found</h2>
          <p className="text-sm text-stone-600 mb-4">
            Try raising your maximum PriceLock budget or clearing cuisine filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {rankedDishes.map(({ item, restaurant, estimatedFinalPricePaise }) => {
            const ks = estimateDeliveryWindow({ restaurant, items: [item] });
            return (
              <article
                key={item.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col"
              >
                <Link to={`/menu/${item.id}`} className="aspect-[4/3] bg-stone-100 overflow-hidden block">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                  />
                </Link>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-stone-500 flex items-center gap-1.5 mb-1">
                    <Link to={`/restaurants/${restaurant.id}`} className="hover:underline text-stone-700 font-medium">
                      {restaurant.name}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.dietaryType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ks.windowLabel}</span>
                  </div>
                  <Link
                    to={`/menu/${item.id}`}
                    className="text-base font-bold text-stone-900 hover:text-[#D94E1F] mb-1.5"
                  >
                    {item.name}
                  </Link>
                  <p className="text-sm text-stone-600 line-clamp-2 flex-1 mb-4">
                    {item.description}
                  </p>
                  <p className="text-xs text-stone-500 mb-3">
                    Allergens:{' '}
                    {item.allergens.length > 0 ? item.allergens.join(', ') : 'None listed'}{' '}
                    ({item.allergenVerified ? 'restaurant verified' : 'unverified'})
                  </p>
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-stone-500 block">
                        Menu {formatINR(item.pricePaise)} · Est. final total
                      </span>
                      <span className="text-lg font-bold font-mono tabular-nums text-stone-900">
                        {formatINR(estimatedFinalPricePaise)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(restaurant.id, item.id)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] transition-colors whitespace-nowrap shrink-0"
                    >
                      Add to cart
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
