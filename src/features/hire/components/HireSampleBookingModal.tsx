import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  MapPin,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { LeafletMapView } from '@/components/map/LeafletMapView';
import { cn, formatCurrency } from '@/lib/utils';
import { useAppSelector } from '@/store/hooks';
import { HIRE_CATEGORIES } from '../data/hire.data';
import {
  createHireBooking,
  fetchPublicWorkers,
  fetchWorkerAvailability,
  previewHireQuote,
  type PublicSkilledWorker,
} from '../api/hire.api';
import type { HireCategory, HireSkill } from '../types/hire.types';

export interface HireSampleBookingModalProps {
  open: boolean;
  onClose: () => void;
  initialCategory?: HireCategory | null;
  initialSkill?: HireSkill | null;
  initialWorker?: PublicSkilledWorker | null;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(startIso: string, offset: number): string {
  const base = new Date(`${startIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return startIso;
  base.setDate(base.getDate() + offset);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeEndDateLabel(startIso: string, durationDays: number): string {
  const base = new Date(`${startIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return startIso;
  base.setDate(base.getDate() + Math.max(0, durationDays - 1));
  return base.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const HireSampleBookingModal: React.FC<HireSampleBookingModalProps> = ({
  open,
  onClose,
  initialCategory,
  initialSkill,
  initialWorker,
}) => {
  const navigate = useNavigate();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const defaultAddress = useAppSelector((s) => s.location.address);
  const defaultLat = useAppSelector((s) => s.location.coordinates.latitude);
  const defaultLng = useAppSelector((s) => s.location.coordinates.longitude);

  const [step, setStep] = useState<'DETAILS' | 'RECEIPT'>('DETAILS');
  const [categoryId, setCategoryId] = useState(() => initialCategory?.id ?? HIRE_CATEGORIES[0].id);
  const activeCategory = useMemo(
    () => HIRE_CATEGORIES.find((c) => c.id === categoryId) ?? HIRE_CATEGORIES[0],
    [categoryId]
  );

  const [skillId, setSkillId] = useState(() => initialSkill?.id ?? activeCategory.skills[0].id);
  const activeSkill = useMemo(
    () => activeCategory.skills.find((s) => s.id === skillId) ?? activeCategory.skills[0],
    [activeCategory, skillId]
  );

  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(initialWorker?.workerId ?? '');
  const [rateMode, setRateMode] = useState<'DIRECT_RATE' | 'CONSULTATION'>('DIRECT_RATE');
  const [materialsIncluded, setMaterialsIncluded] = useState(false);
  const [startDate, setStartDate] = useState(getTodayIso);
  const [durationDays, setDurationDays] = useState(1);
  const [shiftStartHour, setShiftStartHour] = useState('08:00');
  const [shiftEndHour, setShiftEndHour] = useState('17:00');
  const [workMode, setWorkMode] = useState<'ON_SITE' | 'REMOTE'>('ON_SITE');
  const [location, setLocation] = useState(() => defaultAddress || 'Metro Manila');
  const [coords, setCoords] = useState(() => ({
    latitude: defaultLat || 14.5547,
    longitude: defaultLng || 121.0244,
  }));
  const [specificNeed, setSpecificNeed] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'WALLET' | 'GCASH' | 'MAYA' | 'CARD'>('WALLET');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setStep('DETAILS');
      if (initialCategory) setCategoryId(initialCategory.id);
      if (initialSkill) setSkillId(initialSkill.id);
      if (initialWorker) setSelectedWorkerId(initialWorker.workerId);
    }
  }, [open, initialCategory, initialSkill, initialWorker]);

  const { data: workers = [], isLoading: loadingWorkers } = useQuery({
    queryKey: ['hire', 'workers', categoryId, skillId],
    queryFn: () => fetchPublicWorkers({ categoryId, skillId }),
    enabled: open,
  });

  const activeWorker = useMemo(
    () => workers.find((w) => w.workerId === selectedWorkerId) ?? workers[0] ?? null,
    [workers, selectedWorkerId]
  );

  useEffect(() => {
    if (!selectedWorkerId && workers.length > 0) {
      setSelectedWorkerId(workers[0].workerId);
    }
  }, [workers, selectedWorkerId]);

  const { data: availability } = useQuery({
    queryKey: ['hire', 'availability', activeWorker?.workerId, startDate.slice(0, 7)],
    queryFn: () => fetchWorkerAvailability(activeWorker!.workerId, startDate.slice(0, 7)),
    enabled: open && Boolean(activeWorker?.workerId),
  });

  const unavailableSet = useMemo(() => {
    const s = new Set<string>(availability?.bookedDates ?? []);
    for (const b of availability?.blackoutDates ?? []) s.add(b.date);
    return s;
  }, [availability]);

  const dateConflicts = useMemo(() => {
    const list: string[] = [];
    for (let i = 0; i < durationDays; i++) {
      const d = addDaysIso(startDate, i);
      if (unavailableSet.has(d)) list.push(d);
    }
    return list;
  }, [startDate, durationDays, unavailableSet]);

  const { data: quoteBreakdown, isFetching: quoting } = useQuery({
    queryKey: [
      'hire',
      'quote-preview',
      activeWorker?.workerId ?? 'default',
      rateMode,
      durationDays,
      activeSkill.dailyRateMin,
    ],
    queryFn: () =>
      previewHireQuote({
        workerId: activeWorker?.workerId ?? null,
        rateMode,
        durationDays: rateMode === 'CONSULTATION' ? 1 : durationDays,
        agreedDailyRatePhp: activeWorker?.dailyRatePhp ?? activeSkill.dailyRateMin,
      }),
    enabled: open,
  });

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    const nextCat = HIRE_CATEGORIES.find((c) => c.id === nextCatId) ?? HIRE_CATEGORIES[0];
    setSkillId(nextCat.skills[0].id);
    setSelectedWorkerId('');
  };

  const handleGoToReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorker) {
      toast.error('No verified skilled worker is currently available for this trade.');
      return;
    }
    if (dateConflicts.length > 0) {
      toast.error(`Worker is unavailable on ${dateConflicts.join(', ')}. Please pick other dates.`);
      return;
    }
    if (!location.trim() || !specificNeed.trim()) {
      toast.error('Please enter your location and scope of work.');
      return;
    }
    setStep('RECEIPT');
  };

  const handleConfirmAndPay = async () => {
    if (!isAuthenticated) {
      toast.error('Please sign in to complete your booking and escrow payment.');
      onClose();
      navigate({ to: '/login' });
      return;
    }
    if (!activeWorker) return;

    setSubmitting(true);
    try {
      const created = await createHireBooking({
        workerId: activeWorker.workerId,
        categoryId: activeCategory.id,
        skillId: activeSkill.id,
        skillName: activeSkill.name,
        workMode,
        rateMode,
        materialsIncluded,
        startDate,
        durationDays: rateMode === 'CONSULTATION' ? 1 : durationDays,
        shiftStartHour,
        shiftEndHour,
        serviceAddress: location.trim(),
        serviceLat: coords.latitude,
        serviceLng: coords.longitude,
        specificNeed: specificNeed.trim(),
        paymentMethod,
      });
      toast.success(`Booking ${created.bookingCode} confirmed! Receipt ${created.receiptNumber} issued.`);
      onClose();
      navigate({ to: '/hire/$bookingId', params: { bookingId: created.id } });
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Booking failed';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 'DETAILS' ? 'Book a Verified Skilled Worker' : 'Booking Receipt & Early Escrow'}
    >
      {step === 'RECEIPT' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#0066FF]" />
                <div>
                  <div className="text-sm font-bold text-slate-900">Itemized Payment Receipt Preview</div>
                  <div className="text-xs text-slate-500">
                    {activeSkill.name} &bull; {activeWorker ? `${activeWorker.firstName ?? ''} ${activeWorker.lastName ?? ''}`.trim() : 'Specialist'}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-[#0066FF]">
                {rateMode === 'CONSULTATION' ? 'CONSULTATION' : `${durationDays} DAY(S)`}
              </span>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Schedule</span>
                <span className="font-semibold text-slate-900">
                  {startDate} &ndash; {computeEndDateLabel(startDate, rateMode === 'CONSULTATION' ? 1 : durationDays)} ({shiftStartHour}–{shiftEndHour})
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Materials Policy</span>
                <span className="font-semibold text-slate-900">
                  {materialsIncluded ? 'Included in Rate' : 'Excluded (Optional Day-1 Addendum)'}
                </span>
              </div>
              <div className="border-t border-dashed border-slate-300 my-2 pt-2 space-y-1.5">
                <div className="flex justify-between text-slate-700">
                  <span>
                    {rateMode === 'CONSULTATION'
                      ? 'Consultation / Assessment Fee'
                      : `Base Labor (${formatCurrency(quoteBreakdown?.agreedDailyRatePhp ?? 0)} × ${durationDays}d)`}
                  </span>
                  <span className="font-semibold">
                    {quoting ? '...' : formatCurrency(quoteBreakdown?.baseLaborSubtotalPhp ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>System Fee (Platform Protection)</span>
                  <span className="font-semibold">
                    {quoting ? '...' : formatCurrency(quoteBreakdown?.systemFeePhp ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Service Charge ({quoteBreakdown?.serviceChargePercent ?? 8}%)</span>
                  <span className="font-semibold">
                    {quoting ? '...' : formatCurrency(quoteBreakdown?.serviceChargePhp ?? 0)}
                  </span>
                </div>
              </div>
              <div className="flex justify-between items-center border-t border-slate-300 pt-2.5">
                <span className="text-base font-extrabold text-slate-900">Total Escrow Payable</span>
                <div className="text-right">
                  <div className="text-lg font-extrabold text-[#11A800]">
                    {quoting ? '...' : formatCurrency(quoteBreakdown?.totalAmountPhp ?? 0)}
                  </div>
                  {quoteBreakdown && (
                    <div className="text-[11px] text-slate-500">
                      &asymp; {quoteBreakdown.estimatedScEquivalent} SC &bull; 100% refundable if declined/expired
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Early Payment Method
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['WALLET', 'GCASH', 'MAYA', 'CARD'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={cn(
                    'py-2.5 px-3 rounded-xl border text-xs font-bold transition-all',
                    paymentMethod === m
                      ? 'border-[#0066FF] bg-blue-50 text-[#0066FF]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {m === 'WALLET' ? 'Super Wallet' : m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>
              Your funds are held safely in escrow and released per verified daily Time-Out QR scan. If the worker declines or does not respond, 100% of this receipt is refunded.
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setStep('DETAILS')}>
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Edit Details
            </Button>
            <Button
              type="button"
              isLoading={submitting}
              onClick={handleConfirmAndPay}
              className="bg-[#11A800] hover:bg-[#0e8c00] text-white"
            >
              Confirm &amp; Pay {quoteBreakdown ? formatCurrency(quoteBreakdown.totalAmountPhp) : ''}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleGoToReceipt} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Trade Category</label>
              <select
                value={categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium focus:border-[#0066FF] focus:outline-none"
              >
                {HIRE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Specific Skill</label>
              <select
                value={skillId}
                onChange={(e) => setSkillId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium focus:border-[#0066FF] focus:outline-none"
              >
                {activeCategory.skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Verified Specialist {loadingWorkers && '(Loading...)'}
            </label>
            {workers.length === 0 && !loadingWorkers ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No verified specialists online for this skill yet. Register a Skilled Worker account in the Skilled Workers portal and verify KYC to test live bookings!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {workers.map((w) => {
                  const selected = activeWorker?.workerId === w.workerId;
                  return (
                    <button
                      key={w.workerId}
                      type="button"
                      onClick={() => setSelectedWorkerId(w.workerId)}
                      className={cn(
                        'text-left p-2.5 rounded-xl border transition-all',
                        selected
                          ? 'border-[#0066FF] bg-blue-50/70 ring-1 ring-[#0066FF]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {`${w.firstName ?? ''} ${w.lastName ?? ''}`.trim() || 'Specialist'}
                        </span>
                        <span className="inline-flex items-center rounded-md bg-[#003580] px-1.5 py-0.5 text-[11px] font-bold text-white">
                          {w.ratingAverage.toFixed(1)}/5
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {w.verifiedJobsCount} verified jobs &bull; {formatCurrency(w.dailyRatePhp)}/day
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Booking Mode</label>
              <div className="grid grid-cols-2 gap-2">
                {(['DIRECT_RATE', 'CONSULTATION'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setRateMode(mode)}
                    className={cn(
                      'py-2 px-2.5 rounded-xl border text-xs font-bold',
                      rateMode === mode
                        ? 'border-[#0066FF] bg-blue-50 text-[#0066FF]'
                        : 'border-slate-200 text-slate-600'
                    )}
                  >
                    {mode === 'DIRECT_RATE' ? 'Direct Rate' : 'Consultation'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 w-full cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={materialsIncluded}
                  onChange={(e) => setMaterialsIncluded(e.target.checked)}
                  className="rounded border-slate-300 text-[#0066FF]"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Include materials upfront (or quote on Day 1)
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                <Calendar className="w-3.5 h-3.5 inline mr-1" /> Start Date
              </label>
              <input
                type="date"
                min={getTodayIso()}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0066FF] focus:outline-none"
              />
            </div>

            {rateMode === 'DIRECT_RATE' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Days</label>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setDurationDays((d) => Math.max(1, d - 1))}
                    className="p-1 rounded-lg hover:bg-slate-100"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-bold">{durationDays} day(s)</span>
                  <button
                    type="button"
                    onClick={() => setDurationDays((d) => Math.min(30, d + 1))}
                    className="p-1 rounded-lg hover:bg-slate-100"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shift Window</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={shiftStartHour}
                  onChange={(e) => setShiftStartHour(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="time"
                  value={shiftEndHour}
                  onChange={(e) => setShiftEndHour(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {dateConflicts.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Worker unavailable on: {dateConflicts.join(', ')}.</span>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#0066FF]" />
                Pinned Service Location
              </label>
              <div className="flex gap-1.5">
                {(['ON_SITE', 'REMOTE'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setWorkMode(m)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-bold border',
                      workMode === m ? 'border-[#0066FF] bg-blue-50 text-[#0066FF]' : 'border-slate-200 text-slate-500'
                    )}
                  >
                    {m === 'ON_SITE' ? 'On-Site' : 'Remote'}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="House/Unit #, Street, Barangay, City"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0066FF] focus:outline-none"
            />
            <div className="rounded-xl overflow-hidden border border-slate-200">
              <LeafletMapView
                center={coords}
                zoom={15}
                height={150}
                interactivePinDrop
                onMapClick={(next) => setCoords(next)}
                markers={[{ id: 'hire-pin', latitude: coords.latitude, longitude: coords.longitude, type: 'pin' }]}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              <Wrench className="w-3.5 h-3.5 inline mr-1" /> Scope of Work
            </label>
            <textarea
              rows={2}
              value={specificNeed}
              onChange={(e) => setSpecificNeed(e.target.value)}
              placeholder="Describe the repair, installation, or service needed..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0066FF] focus:outline-none"
            />
          </div>

          {quoteBreakdown && (
            <div className="flex items-center justify-between rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-400" />
                <span>
                  Est. Total incl. ₱{quoteBreakdown.systemFeePhp.toFixed(0)} System Fee &amp; {quoteBreakdown.serviceChargePercent}% Service Charge
                </span>
              </div>
              <span className="text-sm font-extrabold text-emerald-400">
                {formatCurrency(quoteBreakdown.totalAmountPhp)}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!activeWorker || dateConflicts.length > 0}>
              Review Receipt &amp; Pay
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
