/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AppProvider } from './services/appContext';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { RestaurantDetailPage } from './pages/RestaurantDetailPage';
import { AuthPage } from './pages/AuthPages';
import { HelpPage, PrivacyPage, TermsPage } from './pages/LegalHelpPages';
import { CartPage, CheckoutPage } from './pages/CartCheckoutPages';
import { OrderDetailPage, OrdersListPage } from './pages/OrdersPages';
import { MealPlannerPage } from './pages/MealPlannerPage';
import { GroupOrdersPage } from './pages/GroupOrdersPage';
import { SurplusMealsPage } from './pages/SurplusMealsPage';
import { ProfilePage, SupportPage } from './pages/ProfileSupportPages';
import {
  RestaurantAnalyticsPage,
  RestaurantDashboardPage,
  RestaurantInventoryPage,
  RestaurantMenuPage,
  RestaurantOrdersPage,
  RestaurantSettingsPage,
  RestaurantSurplusPage,
} from './pages/RestaurantPortalPages';
import {
  DeliveryAssignmentsPage,
  DeliveryDashboardPage,
  DeliveryEarningsPage,
  DeliveryHistoryPage,
} from './pages/DeliveryPortalPages';
import {
  AdminAuditPage,
  AdminOrdersPage,
  AdminOverviewPage,
  AdminRefundsPage,
  AdminRestaurantsPage,
  AdminSettingsPage,
  AdminSupportPage,
  AdminUsersPage,
} from './pages/AdminPortalPages';
import { DataIntelligencePage } from './pages/DataIntelligencePage';

function NotFoundPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
        <h1 className="text-2xl font-bold text-stone-900 mb-2">Page not found</h1>
        <p className="text-sm text-stone-600 mb-5">
          The page you requested does not exist in FoodFlow Intelligence.
        </p>
        <Link
          to="/"
          className="inline-block px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B]"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/restaurants/:id" element={<RestaurantDetailPage mode="restaurant" />} />
              <Route path="/menu/:id" element={<RestaurantDetailPage mode="menu" />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />

              {/* Customer Routes */}
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/orders" element={<OrdersListPage />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
              <Route path="/meal-planner" element={<MealPlannerPage />} />
              <Route path="/group-orders" element={<GroupOrdersPage />} />
              <Route path="/surplus-meals" element={<SurplusMealsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/support" element={<SupportPage />} />

              {/* Restaurant Partner Routes */}
              <Route path="/restaurant/dashboard" element={<RestaurantDashboardPage />} />
              <Route path="/restaurant/orders" element={<RestaurantOrdersPage />} />
              <Route path="/restaurant/menu" element={<RestaurantMenuPage />} />
              <Route path="/restaurant/inventory" element={<RestaurantInventoryPage />} />
              <Route path="/restaurant/analytics" element={<RestaurantAnalyticsPage />} />
              <Route path="/restaurant/surplus" element={<RestaurantSurplusPage />} />
              <Route path="/restaurant/settings" element={<RestaurantSettingsPage />} />

              {/* Delivery Partner Routes */}
              <Route path="/delivery/dashboard" element={<DeliveryDashboardPage />} />
              <Route path="/delivery/assignments" element={<DeliveryAssignmentsPage />} />
              <Route path="/delivery/history" element={<DeliveryHistoryPage />} />
              <Route path="/delivery/earnings" element={<DeliveryEarningsPage />} />

              {/* Admin Command Centre Routes */}
              <Route path="/admin" element={<AdminOverviewPage />} />
              <Route path="/admin/intelligence" element={<DataIntelligencePage />} />
              <Route path="/intelligence" element={<DataIntelligencePage />} />
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/restaurants" element={<AdminRestaurantsPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/support" element={<AdminSupportPage />} />
              <Route path="/admin/refunds" element={<AdminRefundsPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/audit" element={<AdminAuditPage />} />

              {/* Fallback */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
