import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageSquare, Send, X } from 'lucide-react';
import { useApp } from '../services/appContext';

const HIDDEN_PORTAL_PREFIXES = ['/admin', '/restaurant', '/delivery', '/intelligence'];

export const AssistantDrawer: React.FC = () => {
  const { menus, restaurants } = useApp();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; source?: string }>>([
    {
      role: 'assistant',
      text: 'Ask about dishes, PriceLock fees, KitchenSync prep times, or Meal OS planning. Available in English and தமிழ்.',
    },
  ]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);
    try {
      const summary = restaurants
        .map((r) => {
          const items = menus
            .filter((m) => m.restaurantId === r.id && m.isAvailable)
            .map((m) => `${m.name} ₹${m.pricePaise / 100} (${m.dietaryType})`)
            .join(', ');
          return `${r.name} [${r.cuisine}]: ${items}`;
        })
        .join(' | ');
      const resp = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          catalogSummary: summary.slice(0, 1400),
        }),
      });
      const data = await resp.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'Unable to answer right now. Use Explore filters to browse meals.',
          source: data.source,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Network error contacting FoodFlow helper. Core browsing and checkout remain active.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (HIDDEN_PORTAL_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open FoodFlow meal assistant"
        className="fixed bottom-16 md:bottom-6 right-3 sm:right-5 z-40 inline-flex items-center gap-2 p-3 sm:px-4 sm:py-2.5 rounded-xl bg-stone-900 text-white text-sm font-medium shadow-lg hover:bg-stone-800 transition-colors whitespace-nowrap"
      >
        <MessageSquare className="w-4 h-4" aria-hidden="true" />
        <span className="hidden sm:inline">Meal Assistant</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="FoodFlow Meal Assistant"
      className="fixed bottom-20 md:bottom-6 right-4 z-50 w-[min(92vw,380px)] bg-white border border-stone-200 rounded-2xl shadow-xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-stone-50">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">FoodFlow Assistant</h2>
          <p className="text-xs text-stone-500">Catalog-grounded guidance</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-stone-200/70 rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 rounded-md font-medium ${language === 'en' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ta')}
              className={`px-2 py-1 rounded-md font-medium ${language === 'ta' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'}`}
            >
              தமிழ்
            </button>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Meal Assistant"
            className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3 max-h-72 overflow-y-auto text-sm">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-xl leading-relaxed ${
              m.role === 'user'
                ? 'bg-[#E85D2A] text-white ml-6'
                : 'bg-stone-100 text-stone-800 mr-4'
            }`}
          >
            <p>{m.text}</p>
            {m.source === 'deterministic_fallback' && (
              <p className="mt-1 text-[11px] text-stone-500">Standard guide response</p>
            )}
          </div>
        ))}
        {loading && <p className="text-xs text-stone-500">Checking catalog...</p>}
      </div>

      <form onSubmit={sendMessage} className="p-3 border-t border-stone-200 flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={language === 'ta' ? 'கேள்வி கேட்கவும்...' : 'Ask about veg meals under ₹200...'}
          aria-label="Message FoodFlow Assistant"
          className="flex-1 px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E85D2A]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="p-2.5 bg-[#E85D2A] text-white rounded-lg hover:bg-[#D14C1B] disabled:opacity-50"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
};
