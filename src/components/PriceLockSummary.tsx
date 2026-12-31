import React from 'react';
import type { PriceBreakdown } from '../domain/types';
import { formatINR } from '../domain/pricelock';

export const PriceLockSummary: React.FC<{
  breakdown: PriceBreakdown;
  compact?: boolean;
}> = ({ breakdown, compact = false }) => {
  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5">
      <div className="flex items-baseline justify-between border-b border-stone-200 pb-3 mb-3">
        <h3 className="text-base font-semibold text-stone-900">PriceLock breakdown</h3>
        <span className="text-xs font-mono text-stone-500">INR (₹)</span>
      </div>

      {!compact && (
        <ul className="space-y-2 mb-4 pb-3 border-b border-stone-100 text-sm">
          {breakdown.items.map((item) => (
            <li key={item.menuItemId} className="flex items-start justify-between gap-4">
              <div className="text-stone-700">
                <span className="font-medium text-stone-900">
                  {item.quantity} × {item.name}
                </span>
                {item.variantLabels.length > 0 && (
                  <p className="text-xs text-stone-500">{item.variantLabels.join(', ')}</p>
                )}
              </div>
              <span className="font-mono tabular-nums text-stone-900 shrink-0">
                {formatINR(item.lineTotalPaise)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-2 text-sm">
        <div className="flex justify-between text-stone-600">
          <dt>Items subtotal</dt>
          <dd className="font-mono tabular-nums text-stone-900">
            {formatINR(breakdown.itemsSubtotalPaise)}
          </dd>
        </div>

        {breakdown.discountPaise > 0 && (
          <div className="flex justify-between text-[#15803D]">
            <dt>
              {breakdown.discountLabel} ({breakdown.discountFundingSource.toLowerCase()})
            </dt>
            <dd className="font-mono tabular-nums">−{formatINR(breakdown.discountPaise)}</dd>
          </div>
        )}

        <div className="flex justify-between text-stone-600">
          <dt>Packaging fee</dt>
          <dd className="font-mono tabular-nums text-stone-900">
            {formatINR(breakdown.packagingFeePaise)}
          </dd>
        </div>

        <div className="flex justify-between text-stone-600">
          <dt>Delivery fee</dt>
          <dd className="font-mono tabular-nums text-stone-900">
            {formatINR(breakdown.deliveryFeePaise)}
          </dd>
        </div>

        <div className="flex justify-between text-stone-600">
          <dt>Platform fee</dt>
          <dd className="font-mono tabular-nums text-stone-900">
            {formatINR(breakdown.platformFeePaise)}
          </dd>
        </div>

        <div className="flex justify-between text-stone-600">
          <dt>GST ({breakdown.gstRatePercent}%)</dt>
          <dd className="font-mono tabular-nums text-stone-900">
            {formatINR(breakdown.gstPaise)}
          </dd>
        </div>

        <div className="flex justify-between items-baseline pt-3 mt-2 border-t border-stone-200 text-base font-bold text-stone-900">
          <dt>Final payable total</dt>
          <dd className="font-mono tabular-nums text-lg text-[#D94E1F]">
            {formatINR(breakdown.totalPaise)}
          </dd>
        </div>
      </dl>

      {!compact && breakdown.explanations.length > 0 && (
        <ul className="mt-4 pt-3 border-t border-stone-100 space-y-1 text-xs text-stone-500">
          {breakdown.explanations.map((line, idx) => (
            <li key={idx}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
