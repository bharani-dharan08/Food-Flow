import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, UserCheck } from 'lucide-react';
import { useApp } from '../services/appContext';
import type { UserRole } from '../domain/types';

export const AuthPage: React.FC<{ mode: 'login' | 'register' }> = ({ mode }) => {
  const {
    firebaseUser,
    activeUser,
    isDemoMode,
    demoRole,
    setDemoRole,
    signInGoogle,
    logout,
    firestoreConnected,
    firestoreStatusMsg,
    seedDemoToFirestore,
  } = useApp();
  const navigate = useNavigate();

  const roleTargets: Array<{ role: UserRole; label: string; desc: string; path: string }> = [
    {
      role: 'customer',
      label: 'Customer',
      desc: 'Browse meals, verify PriceLock totals, place & track orders, use Meal OS.',
      path: '/explore',
    },
    {
      role: 'restaurant',
      label: 'Restaurant Partner',
      desc: 'Manage KitchenSync queue, update menu stock, inspect ProfitPilot margins.',
      path: '/restaurant/dashboard',
    },
    {
      role: 'delivery',
      label: 'Delivery Partner',
      desc: 'View eligible open assignments, update transit milestones, track earnings.',
      path: '/delivery/dashboard',
    },
    {
      role: 'admin',
      label: 'Administrator',
      desc: 'Inspect platform metrics, review TrustTrace disputes, manage settings & audit logs.',
      path: '/admin',
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <section className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-stone-900 mb-2">
          {mode === 'login' ? 'Sign in to FoodFlow Intelligence' : 'Create your FoodFlow account'}
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed mb-6">
          Google Sign-In is configured via Firebase Authentication. New accounts receive the default <span className="font-mono font-semibold">customer</span> role—privileged roles are enforced in Firestore Security Rules and never self-assigned from the browser.
        </p>

        {firebaseUser ? (
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-stone-500">Signed in via Firebase Auth</p>
                <p className="text-base font-bold text-stone-900">{activeUser.displayName}</p>
                <p className="text-xs text-stone-600">
                  {activeUser.email} · Verified role: <span className="font-mono font-semibold">{activeUser.role}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100"
              >
                Sign out
              </button>
            </div>
            <div className="flex flex-wrap gap-3 pt-2 border-t border-stone-200">
              <Link
                to="/explore"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B]"
              >
                Continue to Explore
              </Link>
              <button
                type="button"
                onClick={seedDemoToFirestore}
                className="px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100"
              >
                Seed 5 demo restaurants to Firestore
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={signInGoogle}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#E85D2A] rounded-xl hover:bg-[#D14C1B] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{mode === 'login' ? 'Sign in with Google' : 'Register with Google'}</span>
            </button>
            <p className="text-xs text-stone-500">
              Email/password and Phone OTP providers are not enabled on the default provisioned Firebase project; enabling them later in Firebase Console requires explicit configuration.
            </p>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-stone-100 text-xs text-stone-500">
          Firestore connectivity: <span className="font-mono text-stone-800">{firestoreConnected ? 'Reachable' : 'Unavailable'}</span> ({firestoreStatusMsg})
        </div>
      </section>

      {/* Pilot Sandbox Role Preview */}
      {isDemoMode && (
        <section className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-2">
            <UserCheck className="w-5 h-5 text-stone-700" aria-hidden="true" />
            <h2 className="text-lg font-bold text-stone-900">Pilot Sandbox (Demo Mode)</h2>
          </div>
          <p className="text-sm text-stone-600 mb-5">
            Explore any workspace role using clearly labelled synthetic demo data before connecting live user accounts.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {roleTargets.map((item) => {
              const selected = demoRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => {
                    setDemoRole(item.role);
                    navigate(item.path);
                  }}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    selected
                      ? 'border-[#E85D2A] bg-[#E85D2A]/5'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <p className="text-sm font-bold text-stone-900">{item.label}</p>
                  <p className="text-xs text-stone-600 mt-1">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
