import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { useApp } from '../services/appContext';
import { HERO_IMAGE } from '../services/seedData';
import { SafeImage } from '../components/SafeImage';
import { formatINR, rankMealsByFinalEstimatedPrice } from '../domain/pricelock';
import { estimateDeliveryWindow } from '../domain/kitchensync';

export const HomePage: React.FC = () => {
  const { restaurants, menus, settings, addToCart } = useApp();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [maxBudgetInr, setMaxBudgetInr] = useState<string>('220');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (maxBudgetInr.trim()) params.set('budget', maxBudgetInr.trim());
    navigate(`/explore?${params.toString()}`);
  };

  const approvedRestaurants = restaurants.filter((r) => r.status === 'approved').slice(0, 6);
  const topValueDishes = rankMealsByFinalEstimatedPrice(
    menus,
    restaurants,
    25000,
    settings,
  ).slice(0, 3);

  return (
    <div className="space-y-16">
      {/* Section 1: Storefront Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
            <p className="text-xs font-medium text-stone-500 mb-3">
              Indiranagar &amp; Campus Pilot Zone · Transparent INR Pricing
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-stone-900 leading-[1.12] [text-wrap:balance] mb-4">
              Find better meals. Know the real price. Get food when you need it.
            </h1>
            <p className="text-base text-stone-600 leading-relaxed mb-7 max-w-xl">
              Compare meals by verified final payable total—including packaging, delivery, platform fees, and 5% GST—paired with preparation-aware KitchenSync delivery windows.
            </p>

            <form onSubmit={handleHeroSearch} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dosa, millet bowl, paneer thali..."
                    aria-label="Search meals or cuisines"
                    className="w-full pl-10 pr-4 py-3 text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A] focus:bg-white"
                  />
                </div>
                <div className="sm:w-36">
                  <label htmlFor="hero-budget" className="sr-only">
                    Max final budget in INR
                  </label>
                  <input
                    id="hero-budget"
                    type="number"
                    min={50}
                    max={2000}
                    value={maxBudgetInr}
                    onChange={(e) => setMaxBudgetInr(e.target.value)}
                    placeholder="Max ₹"
                    className="w-full px-3.5 py-3 text-sm font-mono tabular-nums bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E85D2A] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] transition-colors whitespace-nowrap shrink-0"
                >
                  Find meals
                </button>
              </div>
              <p className="text-xs text-stone-500">
                Filters rank dishes by estimated final PriceLock total, not hidden base menu prices.
              </p>
            </form>
          </div>

          <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px]">
            <SafeImage
              src={HERO_IMAGE}
              alt="South Indian masala dosa, vegetable curry, red rice, coconut chutney, and brass filter coffee"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Featured Kitchens */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Pilot neighbourhood kitchens</h2>
            <p className="text-sm text-stone-600 mt-1">
              Open kitchens with transparent fees and preparation-aware KitchenSync estimates.
            </p>
          </div>
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D94E1F] hover:text-[#B83E14] whitespace-nowrap shrink-0"
          >
            <span>View all dishes</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {approvedRestaurants.map((rest) => {
            const ks = estimateDeliveryWindow({ restaurant: rest, items: [] });
            return (
              <Link
                key={rest.id}
                to={`/restaurants/${rest.id}`}
                className="group bg-white border border-stone-200 rounded-2xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col"
              >
                <div className="aspect-[4/3] overflow-hidden bg-stone-100">
                  <SafeImage
                    src={rest.imageUrl}
                    alt={`${rest.name} signature dish`}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-stone-500 mb-1 flex items-center gap-1.5">
                    <span>{rest.cuisine}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rest.neighbourhood}</span>
                  </div>
                  <h3 className="text-base font-bold text-stone-900 mb-1.5">{rest.name}</h3>
                  <p className="text-sm text-stone-600 line-clamp-2 mb-4 flex-1">
                    {rest.description}
                  </p>
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-mono tabular-nums text-stone-700">
                    <span className={rest.isOpen ? 'text-[#15803D] font-semibold' : 'text-stone-500'}>
                      {rest.isOpen ? 'Open' : 'Closed'} · {ks.windowLabel}
                    </span>
                    <span>Delivery {formatINR(rest.deliveryFeePaise)}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Section 3: PriceLock Best Final-Price Meals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Lowest final-price meals right now</h2>
            <p className="text-sm text-stone-600 mt-1">
              Ranked by PriceLock total (menu price + packaging + delivery + platform fee + 5% GST).
            </p>
          </div>
          <Link
            to="/meal-planner"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-800 hover:text-stone-900 whitespace-nowrap shrink-0"
          >
            <span>Plan full day in Meal OS</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {topValueDishes.map(({ item, restaurant, estimatedFinalPricePaise }) => (
            <div
              key={item.id}
              className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="text-xs text-stone-500 mb-1 flex items-center gap-1.5">
                  <span>{restaurant.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{item.dietaryType}</span>
                </div>
                <Link
                  to={`/menu/${item.id}`}
                  className="text-base font-bold text-stone-900 hover:text-[#D94E1F] transition-colors"
                >
                  {item.name}
                </Link>
                <p className="text-sm text-stone-600 mt-1.5 line-clamp-2">{item.description}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-stone-500">
                    Menu {formatINR(item.pricePaise)} · Est. final
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-stone-900">
                    {formatINR(estimatedFinalPricePaise)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addToCart(restaurant.id, item.id)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Add to cart
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Ecosystem Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-base font-bold text-stone-900 mb-2">Meal OS Planner</h3>
            <p className="text-sm text-stone-600 leading-relaxed mb-4">
              Build a daily meal schedule around your INR budget, dietary choices, and allergen exclusions using live menu availability.
            </p>
            <Link to="/meal-planner" className="text-sm font-semibold text-[#D94E1F] hover:underline">
              Open Meal OS
            </Link>
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-900 mb-2">Neighbourhood Food Pool</h3>
            <p className="text-sm text-stone-600 leading-relaxed mb-4">
              Share a delivery window with neighbours or classmates with transparent individual totals and strict address privacy.
            </p>
            <Link to="/group-orders" className="text-sm font-semibold text-[#D94E1F] hover:underline">
              Join or create a pool
            </Link>
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-900 mb-2">RescueWindow Surplus</h3>
            <p className="text-sm text-stone-600 leading-relaxed mb-4">
              Reserve end-of-batch meals from approved kitchens with atomic stock locks, expiry timers, and handling disclosures.
            </p>
            <Link to="/surplus-meals" className="text-sm font-semibold text-[#D94E1F] hover:underline">
              Browse surplus packs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
