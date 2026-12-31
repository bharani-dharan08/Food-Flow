import React from 'react';

export const FoodFlowLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#E85D2A" />
    <path
      d="M9 12.5C9 10.567 10.567 9 12.5 9H22.5M9 17H19.5M9 21.5H15.5"
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <circle cx="22" cy="21" r="2.5" fill="#FFFFFF" />
  </svg>
);
