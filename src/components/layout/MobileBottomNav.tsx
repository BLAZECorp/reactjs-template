import React, { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { Home, ScanLine, ShoppingBag, ShoppingBasket, User } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { selectCartItemCount } from '@/store/slices/cartSlice';
import { ScanQrModal } from './ScanQrModal';

const BOTTOM_NAV_ALLOWED_PATHS = new Set([
  '/',
  '/food',
  '/supermall',
  '/account',
  '/cart',
  '/notifications',
  '/rides',
  '/packages',
  '/settings',
  '/referrals',
  '/hire',
  '/orders',
  '/reels',
]);

const LEFT_TABS = [
  { to: '/', label: 'Home', icon: Home, exact: true },
  { to: '/supermall', label: 'Mall', icon: ShoppingBasket, exact: false },
] as const;

const RIGHT_TABS = [
  { to: '/cart', label: 'Cart', icon: ShoppingBag, exact: false, showCartBadge: true },
  { to: '/account', label: 'Account', icon: User, exact: false, showCartBadge: false },
] as const;

export const MobileBottomNav: React.FC = () => {
  const { pathname } = useLocation();
  const [scanOpen, setScanOpen] = useState(false);
  const cartCount = useAppSelector(selectCartItemCount);

  if (!BOTTOM_NAV_ALLOWED_PATHS.has(pathname)) {
    return null;
  }

  const renderTab = (tab: {
    to: string;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    exact: boolean;
    showCartBadge?: boolean;
  }) => {
    const Icon = tab.icon;
    return (
      <Link
        key={tab.to}
        to={tab.to as '/'}
        activeOptions={{ exact: tab.exact }}
        activeProps={{
          className: 'text-[#0066ff] font-extrabold',
        }}
        inactiveProps={{
          className: 'text-slate-500 font-semibold hover:text-slate-800',
        }}
        className="flex flex-col items-center justify-center gap-1 text-[11px] leading-none transition-colors select-none"
      >
        {({ isActive }) => (
          <>
            <span
              className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors ${isActive ? 'bg-blue-50 text-[#0066ff]' : 'bg-transparent'
                }`}
            >
              <Icon size={18} strokeWidth={isActive ? 2.4 : 2} />
              {tab.showCartBadge && cartCount > 0 && (
                <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0066ff] text-white text-[9px] font-extrabold flex items-center justify-center">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </span>
            <span>{tab.label}</span>
          </>
        )}
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-[62px] max-w-lg mx-auto px-1">
          {LEFT_TABS.map((tab) => renderTab(tab))}

          {/* Elevated Overlapping Center Circular Scan QR Button */}
          <div className="flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              aria-label="Scan QR Code"
              className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#0066ff] hover:bg-[#0052cc] text-white ring-4 ring-white transition-transform active:scale-95"
            >
              <ScanLine size={21} strokeWidth={2.3} />
            </button>
            <span className="mt-0.5 text-[10.5px] font-extrabold text-[#0066ff] leading-none">
              Scan
            </span>
          </div>

          {RIGHT_TABS.map((tab) => renderTab(tab))}
        </div>
      </nav>

      <ScanQrModal open={scanOpen} onClose={() => setScanOpen(false)} />
    </>
  );
};
