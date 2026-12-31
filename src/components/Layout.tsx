import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CalendarClock,
  Compass,
  LayoutGrid,
  PackageCheck,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../services/appContext';
import { FoodFlowLogo } from './FoodFlowLogo';
import { AssistantDrawer } from './AssistantDrawer';
import type { UserRole } from '../domain/types';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeUser,
    isDemoMode,
    demoRole,
    setDemoRole,
    cartItems,
    toast,
    lastError,
    clearError,
    settings,
  } = useApp();
  const location = useLocation();
  const totalCartQty = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const isActive = (path: string) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(path));

  const roles: Array<{ role: UserRole; label: string; homePath: string }> = [
    { role: 'customer', label: 'Customer', homePath: '/explore' },
    { role: 'restaurant', label: 'Restaurant Partner', homePath: '/restaurant/dashboard' },
    { role: 'delivery', label: 'Delivery Partner', homePath: '/delivery/dashboard' },
    { role: 'admin', label: 'Admin', homePath: '/admin' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-stone-900">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D2A] rounded-lg"
          >
            <FoodFlowLogo className="w-7 h-7" />
            <span>FoodFlow</span>
          </Link>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600"
          >
            <Link
              to="/explore"
              className={`whitespace-nowrap shrink-0 hover:text-stone-900 transition-colors ${
                isActive('/explore') ? 'text-stone-900 underline underline-offset-8 decoration-[#E85D2A] decoration-2' : ''
              }`}
            >
              Explore
            </Link>
            <Link
              to="/meal-planner"
              className={`whitespace-nowrap shrink-0 hover:text-stone-900 transition-colors ${
                isActive('/meal-planner') ? 'text-stone-900 underline underline-offset-8 decoration-[#E85D2A] decoration-2' : ''
              }`}
            >
              Meal OS
            </Link>
            <Link
              to="/group-orders"
              className={`whitespace-nowrap shrink-0 hover:text-stone-900 transition-colors ${
                isActive('/group-orders') ? 'text-stone-900 underline underline-offset-8 decoration-[#E85D2A] decoration-2' : ''
              }`}
            >
              Food Pool
            </Link>
            <Link
              to="/surplus-meals"
              className={`whitespace-nowrap shrink-0 hover:text-stone-900 transition-colors ${
                isActive('/surplus-meals') ? 'text-stone-900 underline underline-offset-8 decoration-[#E85D2A] decoration-2' : ''
              }`}
            >
              RescueWindow
            </Link>
            <Link
              to="/orders"
              className={`whitespace-nowrap shrink-0 hover:text-stone-900 transition-colors ${
                isActive('/orders') ? 'text-stone-900 underline underline-offset-8 decoration-[#E85D2A] decoration-2' : ''
              }`}
            >
              Orders
            </Link>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {totalCartQty > 0 ? (
              <Link
                to="/cart"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Cart ({totalCartQty})
              </Link>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                {isDemoMode ? 'Account' : activeUser.displayName.split(' ')[0]}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Pilot Sandbox & Workspace Role Strip (below header to preserve Top Bar Contract) */}
      {(isDemoMode || settings.demoModeBannerEnabled) && (
        <div className="bg-stone-100 border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 sm:py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs">
            <div className="flex items-center gap-2 text-stone-700">
              <span className="font-mono font-semibold text-stone-900">
                {isDemoMode ? 'DEMO DATA · PILOT SANDBOX' : 'LIVE SESSION'}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline">{settings.pilotAreaName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Workspace portal switcher">
              {roles.map((r) => {
                const selected = (isDemoMode ? demoRole : activeUser.role) === r.role;
                return (
                  <Link
                    key={r.role}
                    to={r.homePath}
                    onClick={() => {
                      if (isDemoMode) setDemoRole(r.role);
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'bg-white text-stone-900 border border-stone-300 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                    }`}
                  >
                    {r.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {lastError && (
        <div
          role="alert"
          className="max-w-7xl mx-auto w-full px-4 sm:px-6 mt-4"
        >
          <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-sm">
            <span>{lastError}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-50 bg-stone-900 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}

      <main className="flex-1 pb-20 md:pb-8">{children}</main>

      <AssistantDrawer />

      {/* Mobile Bottom Navigation Bar (height 56px, well under 15% of 844px mobile viewport) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-stone-200 grid grid-cols-5"
      >
        <Link
          to="/explore"
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            isActive('/explore') ? 'text-[#E85D2A]' : 'text-stone-600'
          }`}
        >
          <Compass className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Explore</span>
        </Link>
        <Link
          to="/meal-planner"
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            isActive('/meal-planner') ? 'text-[#E85D2A]' : 'text-stone-600'
          }`}
        >
          <CalendarClock className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Meal OS</span>
        </Link>
        <Link
          to="/orders"
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            isActive('/orders') ? 'text-[#E85D2A]' : 'text-stone-600'
          }`}
        >
          <PackageCheck className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Orders</span>
        </Link>
        <Link
          to="/cart"
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            isActive('/cart') ? 'text-[#E85D2A]' : 'text-stone-600'
          }`}
        >
          <ShoppingBag className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Cart{totalCartQty > 0 ? ` (${totalCartQty})` : ''}</span>
        </Link>
        <Link
          to="/profile"
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            isActive('/profile') ? 'text-[#E85D2A]' : 'text-stone-600'
          }`}
        >
          <LayoutGrid className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Account</span>
        </Link>
      </nav>

      {/* Clean Footer */}
      <footer className="bg-white border-t border-stone-200 mt-16 mb-14 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2 font-bold text-stone-900 mb-2">
              <FoodFlowLogo className="w-5 h-5" />
              <span>FoodFlow Intelligence</span>
            </div>
            <p className="text-xs text-stone-500 leading-relaxed">
              Hyperlocal meal discovery, PriceLock final-price clarity, and KitchenSync preparation intelligence. Pilot market: India (INR ₹ · Asia/Kolkata).
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-stone-900 mb-2.5">Customer</h3>
            <ul className="space-y-1.5 text-stone-600">
              <li><Link to="/explore" className="hover:text-stone-900">Explore Restaurants</Link></li>
              <li><Link to="/meal-planner" className="hover:text-stone-900">Meal OS Planner</Link></li>
              <li><Link to="/group-orders" className="hover:text-stone-900">Neighbourhood Food Pool</Link></li>
              <li><Link to="/surplus-meals" className="hover:text-stone-900">RescueWindow Surplus</Link></li>
              <li><Link to="/support" className="hover:text-stone-900">TrustTrace Support</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-stone-900 mb-2.5">Operations</h3>
            <ul className="space-y-1.5 text-stone-600">
              <li><Link to="/restaurant/dashboard" className="hover:text-stone-900">Restaurant Portal</Link></li>
              <li><Link to="/restaurant/analytics" className="hover:text-stone-900">ProfitPilot Margin Analytics</Link></li>
              <li><Link to="/delivery/dashboard" className="hover:text-stone-900">Delivery Partner Portal</Link></li>
              <li><Link to="/admin" className="hover:text-stone-900">Admin Command Centre</Link></li>
              <li><Link to="/admin/intelligence" className="hover:text-stone-900">Data Intelligence Engine</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-stone-900 mb-2.5">Trust & Legal</h3>
            <ul className="space-y-1.5 text-stone-600">
              <li><Link to="/help" className="hover:text-stone-900">Help & Pilot Guide</Link></li>
              <li><Link to="/terms" className="hover:text-stone-900">Terms of Service</Link></li>
              <li><Link to="/privacy" className="hover:text-stone-900">Privacy & Allergen Disclosure</Link></li>
              <li><Link to="/login" className="hover:text-stone-900">Sign In / Register</Link></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};
