import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Save, ShoppingBag, SkipForward, Sparkles } from 'lucide-react';
import { useApp } from '../services/appContext';
import { generateDeterministicMealPlan } from '../domain/features';
import { formatINR } from '../domain/pricelock';
import type { DietaryType, MealPlan } from '../domain/types';

export const MealPlannerPage: React.FC = () => {
  const { activeUser, restaurants, menus, settings, mealPlans, saveMealPlan, addToCart } = useApp();
  const navigate = useNavigate();

  const [dailyBudgetInr, setDailyBudgetInr] = useState(450);
  const [mealTimes, setMealTimes] = useState<Array<'Breakfast' | 'Lunch' | 'Dinner'>>([
    'Breakfast',
    'Lunch',
    'Dinner',
  ]);
  const [dietaryPreference, setDietaryPreference] = useState<'any' | DietaryType>('veg');
  const [allergensInput, setAllergensInput] = useState('peanuts');
  const [maxDeliveryMinutes, setMaxDeliveryMinutes] = useState(50);
  const [excludedRestaurantIds, setExcludedRestaurantIds] = useState<string[]>([]);
  const [currentPlan, setCurrentPlan] = useState<MealPlan>(() =>
    generateDeterministicMealPlan({
      customerUid: activeUser.uid,
      menus,
      restaurants,
      prefs: {
        dailyBudgetPaise: 45000,
        mealTimes: ['Breakfast', 'Lunch', 'Dinner'],
        cuisines: [],
        dietaryPreference: 'veg',
        allergensToAvoid: ['peanuts'],
        excludedRestaurantIds: [],
        maxDeliveryMinutes: 50,
      },
      settings,
      nowIso: new Date().toISOString(),
    }),
  );
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  const toggleMealTime = (t: 'Breakfast' | 'Lunch' | 'Dinner') => {
    setMealTimes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t],
    );
  };

  const regeneratePlan = (nextExcluded = excludedRestaurantIds) => {
    const allergens = allergensInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const plan = generateDeterministicMealPlan({
      customerUid: activeUser.uid,
      menus,
      restaurants,
      prefs: {
        dailyBudgetPaise: Math.max(100, dailyBudgetInr) * 100,
        mealTimes,
        cuisines: [],
        dietaryPreference,
        allergensToAvoid: allergens,
        excludedRestaurantIds: nextExcluded,
        maxDeliveryMinutes,
      },
      settings,
      nowIso: new Date().toISOString(),
    });
    setCurrentPlan(plan);
    setAiExplanation(null);
  };

  const replaceSlot = (slotId: string) => {
    const slot = currentPlan.slots.find((s) => s.slotId === slotId);
    if (!slot) return;
    const usedIds = new Set(currentPlan.slots.map((s) => s.menuItemId));
    const alt = menus.find(
      (m) =>
        m.isAvailable &&
        m.stockCount > 0 &&
        !usedIds.has(m.id) &&
        !excludedRestaurantIds.includes(m.restaurantId) &&
        (dietaryPreference === 'any' || m.dietaryType === dietaryPreference || (dietaryPreference === 'veg' && m.dietaryType === 'vegan')),
    );
    if (!alt) return;
    const rest = restaurants.find((r) => r.id === alt.restaurantId);
    if (!rest) return;
    const taxable = alt.pricePaise + rest.packagingFeePaise;
    const gst = Math.round((taxable * settings.gstRatePercent) / 100);
    const estFinal = taxable + gst + rest.deliveryFeePaise + settings.platformFeePaise;

    const updatedSlots = currentPlan.slots.map((s) =>
      s.slotId === slotId
        ? {
            ...s,
            menuItemId: alt.id,
            menuItemName: alt.name,
            restaurantId: rest.id,
            restaurantName: rest.name,
            dietaryType: alt.dietaryType,
            allergens: alt.allergens,
            allergenVerified: alt.allergenVerified,
            estimatedFinalPricePaise: estFinal,
            skipped: false,
          }
        : s,
    );
    const total = updatedSlots.reduce((sum, s) => (s.skipped ? sum : sum + s.estimatedFinalPricePaise), 0);
    setCurrentPlan({ ...currentPlan, slots: updatedSlots, estimatedTotalPaise: total });
  };

  const toggleSkipSlot = (slotId: string) => {
    const updatedSlots = currentPlan.slots.map((s) =>
      s.slotId === slotId ? { ...s, skipped: !s.skipped } : s,
    );
    const total = updatedSlots.reduce((sum, s) => (s.skipped ? sum : sum + s.estimatedFinalPricePaise), 0);
    setCurrentPlan({ ...currentPlan, slots: updatedSlots, estimatedTotalPaise: total });
  };

  const excludeRestaurant = (restaurantId: string) => {
    const next = [...excludedRestaurantIds, restaurantId];
    setExcludedRestaurantIds(next);
    regeneratePlan(next);
  };

  const requestAiExplanation = async () => {
    setExplaining(true);
    try {
      const resp = await fetch('/api/ai/meal-plan-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailyBudgetInr,
          dietaryPreference,
          slots: currentPlan.slots
            .filter((s) => !s.skipped)
            .map((s) => ({
              mealTime: s.mealTime,
              menuItemName: s.menuItemName,
              restaurantName: s.restaurantName,
              estimatedPriceInr: s.estimatedFinalPricePaise / 100,
              allergenVerified: s.allergenVerified,
            })),
        }),
      });
      const data = await resp.json();
      setAiExplanation(data.explanation);
    } catch {
      setAiExplanation('Plan built deterministically from current menu prices and estimated fees.');
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Meal OS — Budget-aware personal meal planner
        </h1>
        <p className="text-sm text-stone-600 mt-1">
          Build a daily schedule from currently available menu items and estimated final PriceLock prices. No automatic orders are ever placed without your explicit click.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls */}
        <section className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900">Plan parameters</h2>

          <div>
            <label htmlFor="mos-budget" className="block text-xs font-medium text-stone-700 mb-1">
              Daily budget (₹ INR)
            </label>
            <input
              id="mos-budget"
              type="number"
              min={100}
              max={3000}
              value={dailyBudgetInr}
              onChange={(e) => setDailyBudgetInr(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-stone-700 mb-1.5">Meal times</span>
            <div className="flex flex-wrap gap-2">
              {(['Breakfast', 'Lunch', 'Dinner'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleMealTime(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                    mealTimes.includes(t)
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="mos-diet" className="block text-xs font-medium text-stone-700 mb-1">
              Voluntary dietary preference
            </label>
            <select
              id="mos-diet"
              value={dietaryPreference}
              onChange={(e) => setDietaryPreference(e.target.value as 'any' | DietaryType)}
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl bg-white"
            >
              <option value="any">Any diet</option>
              <option value="veg">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="non-veg">Non-vegetarian</option>
            </select>
          </div>

          <div>
            <label htmlFor="mos-allergens" className="block text-xs font-medium text-stone-700 mb-1">
              Allergens to avoid (comma-separated)
            </label>
            <input
              id="mos-allergens"
              type="text"
              value={allergensInput}
              onChange={(e) => setAllergensInput(e.target.value)}
              placeholder="e.g. peanuts, dairy, fish"
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label htmlFor="mos-window" className="block text-xs font-medium text-stone-700 mb-1">
              Max delivery window: {maxDeliveryMinutes} min
            </label>
            <input
              id="mos-window"
              type="range"
              min={30}
              max={65}
              step={5}
              value={maxDeliveryMinutes}
              onChange={(e) => setMaxDeliveryMinutes(Number(e.target.value))}
              className="w-full accent-[#E85D2A]"
            />
          </div>

          {excludedRestaurantIds.length > 0 && (
            <div className="text-xs text-stone-600">
              Excluded kitchens: {excludedRestaurantIds.length}{' '}
              <button
                type="button"
                onClick={() => {
                  setExcludedRestaurantIds([]);
                  regeneratePlan([]);
                }}
                className="underline text-[#D94E1F]"
              >
                Restore all
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => regeneratePlan()}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
          >
            Generate meal plan
          </button>

          <p className="text-[11px] text-stone-500 leading-relaxed">
            Safety disclosure: Dietary filters reflect user-selected tags and restaurant-supplied metadata. Always verify directly with the kitchen for severe allergies.
          </p>
        </section>

        {/* Plan Output */}
        <section className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-stone-500">Estimated daily PriceLock total</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-stone-900">
                {formatINR(currentPlan.estimatedTotalPaise)}{' '}
                <span className="text-sm font-normal text-stone-500">
                  / {formatINR(currentPlan.dailyBudgetPaise)} budget
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={requestAiExplanation}
                disabled={explaining}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{explaining ? 'Summarizing...' : 'Explain plan'}</span>
              </button>
              <button
                type="button"
                onClick={() => saveMealPlan(currentPlan)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save plan</span>
              </button>
            </div>
          </div>

          {aiExplanation && (
            <div className="bg-stone-100 border border-stone-200 rounded-xl p-4 text-sm text-stone-800">
              {aiExplanation}
            </div>
          )}

          {currentPlan.slots.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
              <h3 className="text-base font-bold text-stone-900 mb-1">No eligible meals fit these constraints</h3>
              <p className="text-sm text-stone-600">
                Try increasing your daily budget or delivery window.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {currentPlan.slots.map((slot) => (
                <div
                  key={slot.slotId}
                  className={`bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    slot.skipped ? 'opacity-55' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs text-stone-500">
                      {slot.mealTime} · {slot.restaurantName} ·{' '}
                      <button
                        type="button"
                        onClick={() => excludeRestaurant(slot.restaurantId)}
                        className="underline hover:text-stone-900"
                      >
                        Remove kitchen
                      </button>
                    </p>
                    <h3 className="text-base font-bold text-stone-900 mt-0.5">
                      {slot.menuItemName}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1">
                      {slot.explanation}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums font-bold text-stone-900 mr-2">
                      {formatINR(slot.estimatedFinalPricePaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => replaceSlot(slot.slotId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Replace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSkipSlot(slot.slotId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50"
                    >
                      <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{slot.skipped ? 'Include' : 'Skip'}</span>
                    </button>
                    {!slot.skipped && (
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(slot.restaurantId, slot.menuItemId);
                          navigate('/cart');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Order meal</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {mealPlans.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-stone-900 mb-2">
                Saved plans ({mealPlans.length})
              </h3>
              <ul className="space-y-1.5 text-xs text-stone-600">
                {mealPlans.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span>{p.title} ({p.preferencesSummary})</span>
                    <span className="font-mono tabular-nums font-semibold text-stone-900">
                      {formatINR(p.estimatedTotalPaise)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
