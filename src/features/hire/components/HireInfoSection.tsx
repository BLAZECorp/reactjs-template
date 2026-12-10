import React from 'react';
import { CalendarCheck2, QrCode, Receipt, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui';

const TRUST_CARDS = [
  {
    icon: ShieldCheck,
    badge: 'Escrow Shield',
    title: 'Protected Daily Tranches',
    desc: 'Funds stay in escrow and release per verified Time-Out QR scan. Auto-refunded if declined.',
  },
  {
    icon: QrCode,
    badge: 'QR + 150m GPS',
    title: 'Verified On-Site Attendance',
    desc: 'Rotating 90s Time-In & Time-Out QR codes confirm real arrival and shift completion.',
  },
  {
    icon: Receipt,
    badge: 'Official Receipt',
    title: 'Transparent Fee Breakdown',
    desc: 'Review Base Labor, System Fee, and Service Charge upfront before paying early.',
  },
] as const;

export const HireInfoSection: React.FC = () => {
  return (
    <section className="space-y-4 pt-2">
      <div className="flex items-center gap-2">
        <CalendarCheck2 size={18} className="text-[#0066ff]" />
        <h2 className="text-sm sm:text-lg font-extrabold text-slate-950">
          Why Book with LetsGrex Hire
        </h2>
      </div>

      <div className="flex sm:grid sm:grid-cols-3 gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
        {TRUST_CARDS.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.title}
              className="min-w-[240px] sm:min-w-0 snap-start p-4 bg-white border-slate-200/90 space-y-2 shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#0066ff]">
                  <Icon size={12} />
                  {item.badge}
                </span>
              </div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-950">{item.title}</h3>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">{item.desc}</p>
            </Card>
          );
        })}
      </div>
    </section>
  );
};
