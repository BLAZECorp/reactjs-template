import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Blocks,
  ClipboardList,
  Film,
  Gift,
  LogOut,
  Mail,
  Phone,
  Save,
  Settings,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { normalizeHttpError } from '@/lib/http';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout, updateUser } from '@/store/slices/authSlice';
import { fetchCustomerProfile, updateCustomerProfile } from '../api/account.api';
import { MyPostsSection } from '../components/MyPostsSection';
import { MyStudioProjectsSection } from '../components/MyStudioProjectsSection';

export const AccountView: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const [activityTab, setActivityTab] = useState<'posts' | 'studio'>('posts');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['customer', 'profile'],
    queryFn: fetchCustomerProfile,
    enabled: isAuthenticated,
  });

  const [draft, setDraft] = useState<{
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
  }>({});

  const firstName = draft.firstName ?? data?.firstName ?? user?.firstName ?? '';
  const lastName = draft.lastName ?? data?.lastName ?? user?.lastName ?? '';
  const phoneNumber = draft.phoneNumber ?? data?.phoneNumber ?? user?.phoneNumber ?? '';

  const saveMutation = useMutation({
    mutationFn: updateCustomerProfile,
    onSuccess: (updated) => {
      dispatch(
        updateUser({
          firstName: updated.firstName ?? '',
          lastName: updated.lastName ?? '',
          phoneNumber: updated.phoneNumber,
        })
      );
      setDraft({});
      void queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
      toast.success('Account profile saved');
    },
    onError: (err) => {
      toast.error(normalizeHttpError(err).message || 'Could not update profile');
    },
  });

  if (!isAuthenticated || !user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 p-10 shadow-sm">
          <User className="mx-auto mb-3 text-slate-400" size={34} />
          <h1 className="text-xl font-black text-slate-900 mb-2">Sign in to manage your account</h1>
          <Link
            to="/login"
            className="inline-flex mt-3 px-5 py-2.5 rounded-full bg-[#0066ff] text-slate-950 text-sm font-extrabold"
          >
            Log In
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      toast.error('First name and last name are required.');
      return;
    }
    saveMutation.mutate({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phoneNumber: phoneNumber.trim() ? phoneNumber.trim() : null,
    });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-950 tracking-tight">My Account</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your personal profile, contact details, and linked Super Rides activity.
          </p>
        </div>
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Settings size={15} />
          Account Settings &amp; Security
        </Link>
      </div>

      {isError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-rose-800">
            <AlertTriangle size={20} className="shrink-0" />
            <div>
              <p className="text-sm font-bold">Could not load latest profile</p>
              <p className="text-xs text-rose-700">
                {normalizeHttpError(error).message || 'Please check your connection and retry.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 font-black text-lg">
              {(firstName[0] || user.email[0] || 'U').toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold text-slate-950 truncate">
                {firstName} {lastName}
              </p>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-emerald-800 text-[10px] font-black uppercase">
                <ShieldCheck size={11} />
                {user.role}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <p className="flex items-center gap-2 truncate">
              <Mail size={14} className="text-slate-400 shrink-0" />
              <span className="font-semibold text-slate-800 truncate">{user.email}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone size={14} className="text-slate-400 shrink-0" />
              <span className="font-semibold text-slate-800">
                {phoneNumber || 'No phone number added'}
              </span>
            </p>
            {data?.createdAt && (
              <p className="text-[11px] text-slate-400">
                Member since {new Date(data.createdAt).toLocaleDateString()} •{' '}
                {data.activeSessionCount} active session(s)
              </p>
            )}
          </div>

          <div className="pt-2 space-y-2">
            <Link
              to="/orders"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              <ClipboardList size={14} />
              My Orders &amp; Tracking
            </Link>
            <Link
              to="/notifications"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              <Bell size={14} />
              Activity &amp; SC Refunds
            </Link>
            <Link
              to="/referrals"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50/70 hover:bg-blue-100/70 text-xs font-bold text-[#0066ff]"
            >
              <Gift size={14} />
              Referral Rewards &amp; Network
            </Link>
            <Link
              to="/cart"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              <Wallet size={14} />
              Cart &amp; Wallet Checkout
            </Link>
            <button
              type="button"
              onClick={() => {
                dispatch(logout());
                queryClient.clear();
                toast.success('Signed out successfully');
                void navigate({ to: '/login' });
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-600 transition"
            >
              <LogOut size={14} />
              Log Out
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="md:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 space-y-5"
        >
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">Personal Information</h2>
            <p className="text-xs text-slate-500">
              Your name and contact number are shared cleanly with merchants and assigned couriers for active deliveries.
            </p>
          </div>

          {isLoading && !data ? (
            <div className="space-y-4">
              <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">First Name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setDraft((p) => ({ ...p, firstName: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Last Name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setDraft((p) => ({ ...p, lastName: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-500 cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mobile / Contact Number
                </label>
                <input
                  type="tel"
                  placeholder="+63 9XX XXX XXXX"
                  value={phoneNumber}
                  onChange={(e) => setDraft((p) => ({ ...p, phoneNumber: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0066ff] text-slate-950 text-sm font-extrabold hover:brightness-95 disabled:opacity-60 transition"
            >
              <Save size={16} />
              {saveMutation.isPending ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>

      {/* Account Activity Pills: Posts vs Construction Studio */}
      <div className="space-y-4">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setActivityTab('posts')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              activityTab === 'posts'
                ? 'bg-[#0066ff] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Film size={14} />
            Posts
          </button>
          <button
            type="button"
            onClick={() => setActivityTab('studio')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              activityTab === 'studio'
                ? 'bg-[#0066ff] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Blocks size={14} />
            Construction Studio
          </button>
        </div>

        {activityTab === 'posts' ? <MyPostsSection /> : <MyStudioProjectsSection />}
      </div>
    </div>
  );
};
