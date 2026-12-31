import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../services/appContext';

export const HelpPage: React.FC = () => {
  const { health } = useApp();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <h1 className="text-2xl font-bold text-stone-900">FoodFlow Pilot Help &amp; Transparency Guide</h1>
        <div className="space-y-4 text-sm text-stone-700 leading-relaxed">
          <div>
            <h2 className="font-bold text-stone-900 mb-1">1. PriceLock Pricing</h2>
            <p>
              All prices are computed in integer paise (INR ₹) and verified server-side. Every checkout shows item prices, packaging, delivery, platform fee, 5% GST, and any promo funding source separately.
            </p>
          </div>
          <div>
            <h2 className="font-bold text-stone-900 mb-1">2. KitchenSync Delivery Windows</h2>
            <p>
              Delivery windows are rules-based estimates combining kitchen base prep time, dish complexity, open order queue count, and hyperlocal pilot transit time. Live rider GPS and kitchen sensors are not active in this pilot.
            </p>
          </div>
          <div>
            <h2 className="font-bold text-stone-900 mb-1">3. Payments &amp; External Integrations</h2>
            <p>
              Live payment collection is disabled for the MVP pilot ({health?.paymentIntegration.mode || 'PILOT_SIMULATED_ONLY'}). No card details are collected or stored.
            </p>
          </div>
        </div>
        <div className="pt-4 border-t border-stone-100 flex gap-4 text-sm font-medium">
          <Link to="/support" className="text-[#D94E1F] hover:underline">Open TrustTrace Support</Link>
          <Link to="/explore" className="text-stone-700 hover:underline">Browse Meals</Link>
        </div>
      </div>
    </div>
  );
};

export const TermsPage: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
    <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-4 text-sm text-stone-700 leading-relaxed">
      <h1 className="text-2xl font-bold text-stone-900">Terms of Service (Pilot Phase)</h1>
      <p>
        FoodFlow Intelligence operates as a controlled pilot food delivery and restaurant operations platform in India (INR, Asia/Kolkata).
      </p>
      <p>
        Orders placed in pilot mode use simulated payment confirmation only and do not process real card or UPI charges. RescueWindow surplus listings expire automatically at their posted cutoff time and must follow posted storage and handling guidance.
      </p>
      <p>
        Allergen and dietary metadata are supplied by partner restaurants. FoodFlow never guarantees medical allergen safety where restaurant verification is absent or kitchen cross-contact exists.
      </p>
    </div>
  </div>
);

export const PrivacyPage: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
    <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-4 text-sm text-stone-700 leading-relaxed">
      <h1 className="text-2xl font-bold text-stone-900">Privacy &amp; Data Protection</h1>
      <p>
        Customer profile details (email, neighbourhood, dietary preferences) are isolated under owner-only and admin Firestore Security Rules.
      </p>
      <p>
        In Neighbourhood Food Pool group orders, participants can view item counts and shared delivery estimates without exposing private home addresses or contact information to other group members.
      </p>
      <p>
        AI-assisted meal search and support triage minimize personal data sent to server-side Gemini models and avoid sending addresses, payment details, or identity fields.
      </p>
    </div>
  </div>
);
