import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { useApp } from '../services/appContext';
import { SafeImage } from '../components/SafeImage';
import { formatINR } from '../domain/pricelock';
import { estimateDeliveryWindow } from '../domain/kitchensync';

export const RestaurantDetailPage: React.FC<{ mode: 'restaurant' | 'menu' }> = ({ mode }) => {
  const { id } = useParams<{ id: string }>();
  const { restaurants, menus, settings, addToCart, cartItems } = useApp();

  const selectedMenuItem = mode === 'menu' ? menus.find((m) => m.id === id) : undefined;
  const restaurant =
    mode === 'restaurant'
      ? restaurants.find((r) => r.id === id)
      : restaurants.find((r) => r.id === selectedMenuItem?.restaurantId);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [chosenVariants, setChosenVariants] = useState<Record<string, string[]>>({});

  const restaurantMenus = useMemo(
    () => (restaurant ? menus.filter((m) => m.restaurantId === restaurant.id) : []),
    [menus, restaurant],
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(restaurantMenus.map((m) => m.category)))],
    [restaurantMenus],
  );

  if (!restaurant) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-stone-900 mb-2">Restaurant or dish not found</h1>
          <p className="text-sm text-stone-600 mb-4">
            This listing may have been removed or is unavailable in the current pilot zone.
          </p>
          <Link
            to="/explore"
            className="inline-block px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-lg"
          >
            Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  const kitchenEstimate = estimateDeliveryWindow({
    restaurant,
    items: selectedMenuItem ? [selectedMenuItem] : restaurantMenus.slice(0, 2),
  });

  const visibleItems =
    mode === 'menu' && selectedMenuItem
      ? [selectedMenuItem, ...restaurantMenus.filter((m) => m.id !== selectedMenuItem.id)]
      : restaurantMenus.filter((m) => selectedCategory === 'All' || m.category === selectedCategory);

  const toggleVariant = (menuId: string, variantId: string) => {
    setChosenVariants((prev) => {
      const cur = prev[menuId] ?? [];
      return {
        ...prev,
        [menuId]: cur.includes(variantId) ? cur.filter((v) => v !== variantId) : [...cur, variantId],
      };
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        to="/explore"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Explore</span>
      </Link>

      {/* Restaurant Header */}
      <section className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 aspect-[4/3] lg:aspect-auto bg-stone-100">
          <SafeImage
            src={selectedMenuItem?.imageUrl || restaurant.imageUrl}
            alt={selectedMenuItem?.name || restaurant.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs text-stone-500 mb-1">
              {restaurant.cuisine} · {restaurant.neighbourhood} ·{' '}
              <span className={restaurant.isOpen ? 'text-[#15803D] font-semibold' : 'text-red-700 font-semibold'}>
                {restaurant.isOpen ? 'Accepting orders' : 'Currently closed'}
              </span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 mb-2">
              {selectedMenuItem ? `${selectedMenuItem.name} — ${restaurant.name}` : restaurant.name}
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed mb-5">
              {selectedMenuItem ? selectedMenuItem.description : restaurant.description}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-stone-100 text-xs">
            <div>
              <span className="text-stone-500 block">KitchenSync window</span>
              <span className="font-mono font-semibold text-stone-900 text-sm">
                {kitchenEstimate.windowLabel}
              </span>
            </div>
            <div>
              <span className="text-stone-500 block">Delivery fee</span>
              <span className="font-mono font-semibold text-stone-900 text-sm">
                {formatINR(restaurant.deliveryFeePaise)}
              </span>
            </div>
            <div>
              <span className="text-stone-500 block">Packaging fee</span>
              <span className="font-mono font-semibold text-stone-900 text-sm">
                {formatINR(restaurant.packagingFeePaise)}
              </span>
            </div>
            <div>
              <span className="text-stone-500 block">Minimum order</span>
              <span className="font-mono font-semibold text-stone-900 text-sm">
                {formatINR(restaurant.minOrderPaise)}
              </span>
            </div>
          </div>

          <div className="mt-4 bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-600 flex items-start gap-2">
            <Info className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {kitchenEstimate.uncertaintyExplanation} Platform fee is {formatINR(settings.platformFeePaise)} + {settings.gstRatePercent}% GST.
            </span>
          </div>
        </div>
      </section>

      {/* Category Filter */}
      {mode === 'restaurant' && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Menu categories">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                selectedCategory === cat
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Menu Items */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {visibleItems.map((item) => {
          const inCart = cartItems.find((c) => c.menuItemId === item.id);
          const variantIds = chosenVariants[item.id] ?? [];
          const variantsSum = (item.variants ?? [])
            .filter((v) => variantIds.includes(v.id))
            .reduce((s, v) => s + v.priceDeltaPaise, 0);

          return (
            <div
              key={item.id}
              className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex gap-4">
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-stone-100 shrink-0">
                  <SafeImage src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-stone-500 flex items-center gap-1.5 mb-0.5">
                    <span className="capitalize">{item.dietaryType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Stock: {item.stockCount}</span>
                  </div>
                  <Link
                    to={`/menu/${item.id}`}
                    className="text-base font-bold text-stone-900 hover:text-[#D94E1F]"
                  >
                    {item.name}
                  </Link>
                  <p className="text-sm text-stone-600 mt-1">{item.description}</p>
                  <p className="text-xs text-stone-500 mt-2">
                    Allergens:{' '}
                    {item.allergens.length > 0 ? item.allergens.join(', ') : 'None declared'} ·{' '}
                    {item.allergenVerified ? 'Restaurant verified' : 'Unverified allergen status'}
                  </p>
                  {item.nutritionSummary && (
                    <p className="text-xs text-stone-500">{item.nutritionSummary}</p>
                  )}
                </div>
              </div>

              {item.variants && item.variants.length > 0 && (
                <div className="pt-3 border-t border-stone-100">
                  <p className="text-xs font-medium text-stone-700 mb-2">Optional extras</p>
                  <div className="flex flex-wrap gap-2">
                    {item.variants.map((v) => {
                      const active = variantIds.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => toggleVariant(item.id, v.id)}
                          className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                            active
                              ? 'bg-[#E85D2A]/10 border-[#E85D2A] text-[#C24115] font-semibold'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}
                        >
                          {v.label} (+{formatINR(v.priceDeltaPaise)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                <div>
                  <span className="text-base font-bold font-mono tabular-nums text-stone-900">
                    {formatINR(item.pricePaise + variantsSum)}
                  </span>
                  <span className="text-xs text-stone-500 ml-2">base dish</span>
                </div>
                {item.isAvailable && item.stockCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => addToCart(restaurant.id, item.id, variantIds)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] transition-colors whitespace-nowrap shrink-0"
                  >
                    {inCart ? `Add more (${inCart.quantity} in cart)` : 'Add to cart'}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-stone-500">Currently unavailable</span>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
