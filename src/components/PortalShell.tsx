import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useApp } from '../services/appContext';
import type { UserRole } from '../domain/types';

export const RequireRole: React.FC<{
  allowedRoles: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { activeUser, isDemoMode, setDemoRole } = useApp();

  if (!allowedRoles.includes(activeUser.role)) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-8 h-8 text-stone-500 mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-stone-900">Role authorization required</h1>
          <p className="text-sm text-stone-600">
            Your current role (<span className="font-mono font-semibold">{activeUser.role}</span>) does not have permission to access this operational portal.
          </p>
          {isDemoMode ? (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {allowedRoles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDemoRole(r)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] capitalize"
                >
                  Switch Pilot Sandbox to {r}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              Privileged roles in live Firebase sessions are controlled by administrator approval and Firestore Security Rules.
            </p>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export const PortalShell: React.FC<{
  title: string;
  subtitle: string;
  navItems: Array<{ to: string; label: string }>;
  children: React.ReactNode;
}> = ({ title, subtitle, navItems, children }) => {
  const { isDemoMode } = useApp();
  const location = useLocation();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Navigation (240px desktop) */}
        <aside className="w-full lg:w-60 shrink-0 bg-white border border-stone-200 rounded-2xl p-4">
          <div className="pb-3 mb-3 border-b border-stone-100">
            <p className="text-xs font-mono text-stone-500">
              {isDemoMode ? 'DEMO DATA' : 'LIVE PORTAL'}
            </p>
            <h2 className="text-sm font-bold text-stone-900 mt-0.5">{title}</h2>
            <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>
          </div>
          <nav aria-label={`${title} navigation`} className="flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 w-full space-y-6">{children}</div>
      </div>
    </div>
  );
};
