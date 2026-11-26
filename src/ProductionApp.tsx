import React, { useEffect, useState } from 'react';
import { ArrowRight, GraduationCap, Lock, Mail, ShieldCheck } from 'lucide-react';
import { supabase, isLiveBackendConfigured } from './lib/supabase';
import { ApprovalStatus, Role } from './types/prisma';

interface LiveProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  status: string;
}

const roleValues = new Set<string>(Object.values(Role));
const INITIAL_ADMIN_EMAIL = 'dheenadhayalan071@gmail.com';

function getProfileStatus(status: string): ApprovalStatus {
  if (status === 'APPROVED') return ApprovalStatus.APPROVED;
  if (status === 'PENDING') return ApprovalStatus.PENDING_APPROVAL;
  return ApprovalStatus.REJECTED;
}

export default function ProductionApp() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(isLiveBackendConfigured);
  const [submitting, setSubmitting] = useState(false);
  const [profile, setProfile] = useState<LiveProfile | null>(null);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }
    let active = true;
    const loadProfile = async (userId: string | null) => {
      if (!active) return;
      setLoading(true);
      if (!userId) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const { data, error: profileError } = await client
        .from('profiles')
        .select('id,email,full_name,role,status')
        .eq('id', userId)
        .maybeSingle();
      if (!active) return;
      if (profileError) {
        console.error('Unable to load the signed-in profile.', profileError);
        setError('We could not load your academy access profile. Please try again later.');
        setProfile(null);
      } else if (data?.status === 'PENDING' && data.email.toLowerCase() === INITIAL_ADMIN_EMAIL) {
        const { error: bootstrapError } = await client.rpc('bootstrap_initial_admin');
        if (!bootstrapError) {
          const { data: bootstrappedProfile, error: refreshError } = await client
            .from('profiles')
            .select('id,email,full_name,role,status')
            .eq('id', userId)
            .maybeSingle();
          if (!refreshError && active) setProfile(bootstrappedProfile as LiveProfile | null);
          else if (refreshError) console.error('Unable to refresh the owner profile.', refreshError);
        } else {
          // A not-yet-confirmed invite or an existing admin both safely leave the account pending.
          setProfile(data as LiveProfile);
        }
      } else {
        setProfile(data as LiveProfile | null);
      }
      setLoading(false);
    };

    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      return loadProfile(data.session?.user.id ?? null);
    }).catch((sessionError) => {
      console.error('Unable to restore the secure session.', sessionError);
      if (active) {
        setProfile(null);
        setLoading(false);
      }
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      void Promise.resolve().then(() => loadProfile(session?.user.id ?? null));
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setError('');
    setSubmitting(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authError || !data.user) {
        setError('Sign-in failed. Check your email and password, and confirm your account was invited.');
        return;
      }
      const { data: account, error: accountError } = await supabase
        .from('profiles')
        .select('id,email,full_name,role,status')
        .eq('id', data.user.id)
        .maybeSingle();
      if (accountError || !account) {
        await supabase.auth.signOut();
        setError('This account has no academy profile yet. Contact the administrator.');
        return;
      }
      setProfile(account as LiveProfile);
    } catch (signInError) {
      console.error('Secure sign-in failed.', signInError);
      setError('Secure sign-in is temporarily unavailable. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setProfile(null);
    setPassword('');
  };

  if (loading) {
    return <main className="min-h-screen bg-[#0A0B0E] text-[#9CA3AF] flex items-center justify-center font-mono text-xs">Checking secure session…</main>;
  }

  if (profile) {
    const approved = getProfileStatus(profile.status) === ApprovalStatus.APPROVED;
    const role = roleValues.has(profile.role) ? profile.role : 'STUDENT';
    return (
      <main className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex items-center justify-center p-6">
        <section className="max-w-xl rounded-xl border border-[#232734] bg-[#13161F] p-8">
          <p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">{approved ? 'Secure account connected' : 'Account awaiting approval'}</p>
          <h1 className="mt-3 text-2xl font-bold">{approved ? `Welcome, ${profile.full_name || profile.email}` : 'Your account is pending'}</h1>
          <p className="mt-3 text-sm leading-6 text-[#9CA3AF]">{approved
            ? `Your ${role.toLowerCase()} identity is authenticated. LMS records remain hidden until the database-backed learning and administration workflows are complete.`
            : 'Your sign-in is verified, but an academy administrator must approve and assign your access before you can enter the LMS.'}</p>
          <button className="mt-6 rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={() => void signOut()}>Sign out</button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] flex flex-col justify-center items-center bg-[#0A0B0E] text-[#F3F4F6] px-4 py-6">
      <section className="w-full max-w-md rounded-lg border border-[#232734] bg-[#13161F] p-6 shadow-2xl md:p-8">
        <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-champagne">
          <ShieldCheck className="h-4 w-4" />
          <span>{isLiveBackendConfigured ? 'Secure account sign-in' : 'Sign-in not configured'}</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Sign in to Kanavugal Academy</h1>
        <p className="mt-2 text-sm leading-6 text-[#9CA3AF]">Use the email and password for your administrator-approved academy account. Public registration is disabled.</p>
        {!isLiveBackendConfigured && <p className="mt-5 rounded-md border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200" role="status">Secure sign-in is not configured on this deployment. No demo accounts or demo records are shipped in production.</p>}
        <form onSubmit={(event) => void signIn(event)} className="mt-6 space-y-4">
          <label className="block space-y-2 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]" htmlFor="live-email">
            Academy email
            <span className="relative block">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input id="live-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={!isLiveBackendConfigured} className="w-full rounded-md border border-[#232734] bg-[#0A0B0E] py-2.5 pl-9 pr-3.5 text-sm font-normal normal-case tracking-normal text-[#F3F4F6] focus:border-brand-champagne focus:outline-none disabled:opacity-50" />
            </span>
          </label>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]" htmlFor="live-password">
            Password
            <span className="relative block">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input id="live-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} disabled={!isLiveBackendConfigured} className="w-full rounded-md border border-[#232734] bg-[#0A0B0E] py-2.5 pl-9 pr-3.5 text-sm font-normal normal-case tracking-normal text-[#F3F4F6] focus:border-brand-champagne focus:outline-none disabled:opacity-50" />
            </span>
          </label>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={!isLiveBackendConfigured || submitting} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand-champagne py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F1C48F] disabled:cursor-not-allowed disabled:opacity-50">
            <span>{submitting ? 'Signing in…' : 'Sign in'}</span><ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </section>
      <footer className="mt-4 inline-flex items-center gap-2 text-xs text-[#9CA3AF]"><GraduationCap className="h-4 w-4 text-brand-champagne" />Kanavugal Academy · NEET · JEE · Classes 6–12</footer>
    </main>
  );
}
