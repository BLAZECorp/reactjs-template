import React from 'react';
import { Link } from '@tanstack/react-router';
import { Blocks } from 'lucide-react';
import { HorizontalCarousel } from '@/components/composite';
import { PageContainer } from '@/components/layout';

const QUICK_SERVICES: {
  to: string;
  label: string;
  imageSrc?: string;
  imageAlt: string;
  badge: string | null;
  iconBg?: string;
}[] = [
  {
    to: '/food',
    label: 'Food',
    imageSrc: '/images/landing/service-food.png',
    imageAlt: 'Food delivery',
    badge: null,
  },
  {
    to: '/supermall',
    label: 'SuperMall',
    imageSrc: '/images/landing/service-groceries.png',
    imageAlt: 'SuperMall groceries',
    badge: null,
  },
  {
    to: '/rides',
    label: 'Rides',
    imageSrc: '/images/landing/service-rides.png',
    imageAlt: 'City rides',
    badge: null,
  },
  {
    to: '/packages',
    label: 'Packages',
    imageSrc: '/images/landing/service-packages.png',
    imageAlt: 'Express packages',
    badge: null,
  },
  {
    to: '/hire',
    label: 'Hire Pros',
    imageSrc: '/images/landing/service-hire.png',
    imageAlt: 'Hire skilled professionals',
    badge: 'New',
  },
  {
    to: '/referrals',
    label: 'Referral Rewards',
    imageSrc: '/images/landing/service-referrals.png',
    imageAlt: 'Refer friends and earn SC rewards',
    badge: 'Earn SC',
  },
  {
    to: '/builder',
    label: '3D Builder',
    imageAlt: '3D Construction Simulator & Cost Planner',
    badge: '3D',
    iconBg: 'from-[#004aad] to-[#0066ff]',
  },
];

export const HomeServicesGrid: React.FC = () => {
  return (
    <section className="relative z-20 bg-[#f8fafc] pb-2">
      <PageContainer>
        <HorizontalCarousel
          itemGapClassName="gap-2.5 sm:gap-5 px-0.5 pb-1 snap-x snap-mandatory touch-pan-x"
          scrollStepPx={240}
        >
          {QUICK_SERVICES.map((svc) => (
            <Link
              key={svc.to}
              to={svc.to}
              className="shrink-0 w-[70px] sm:w-[92px] md:flex-1 md:min-w-[88px] snap-start group flex flex-col items-center text-center gap-1.5 py-1 transition-transform active:scale-95"
            >
              <div className="relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center">
                {svc.imageSrc ? (
                  <img
                    src={svc.imageSrc}
                    alt={svc.imageAlt}
                    className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-200"
                  />
                ) : (
                  <div
                    className={`h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-gradient-to-br ${
                      svc.iconBg || 'from-blue-600 to-sky-500'
                    } text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-200`}
                  >
                    <Blocks size={24} />
                  </div>
                )}
                {svc.badge && (
                  <span className="absolute -top-0.5 -right-1 rounded-full bg-[#11a800] text-white px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide shadow-xs whitespace-nowrap">
                    {svc.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-bold text-slate-800 leading-tight">
                {svc.label}
              </span>
            </Link>
          ))}
        </HorizontalCarousel>
      </PageContainer>
    </section>
  );
};
