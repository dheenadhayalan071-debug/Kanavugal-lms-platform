import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, GraduationCap, Lock, Mail, ShieldCheck } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isLiveBackendConfigured } from './lib/supabase';
import { normalizeEmail, validatePasswordPair } from './lib/authWorkflow';
import { loginIdToAuthEmail, validateAdminPasswordReset, validateLocalAccountDraft } from './lib/loginIdentity';
import { ApprovalStatus, Role } from './types/prisma';
import { ProductionWorkspace } from './ProductionWorkspace';

interface LiveProfile {
  id: string;
  email: string;
  username?: string | null;
  phone?: string | null;
  full_name: string | null;
  role: string;
  status: string;
  branch_id?: string | null;
  class_level?: string | null;
  academic_track?: string | null;
  created_at?: string;
}
interface Branch { id: string; name: string; code: string }
interface Batch { id: string; name: string; code: string; branch_id: string }
interface Enrollment { student_id: string; batch_id: string; is_active: boolean }

const INITIAL_ADMIN_EMAIL = 'kanavugalacademypvtltd@gmail.com';
const ASSIGNABLE_ROLES = [Role.STUDENT, Role.TEACHER, Role.PARENT] as const;
const APP_CLASS = 'min-h-screen bg-[#0A0B0E] text-[#F3F4F6]';
const PANEL_CLASS = 'w-full rounded-xl border border-[#232734] bg-[#13161F] p-6';
const INPUT_CLASS = 'w-full rounded-md border border-[#303544] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#DCC09A] focus:outline-none disabled:opacity-50';
const BUTTON_CLASS = 'inline-flex items-center justify-center gap-2 rounded-md bg-brand-champagne px-4 py-2 text-sm font-semibold text-[#0A0B0E] hover:bg-[#F1C48F] disabled:cursor-not-allowed disabled:opacity-50';

function getProfileStatus(status: string): ApprovalStatus {
  if (status === 'APPROVED') return ApprovalStatus.APPROVED;
  if (status === 'PENDING') return ApprovalStatus.PENDING_APPROVAL;
  return ApprovalStatus.REJECTED;
}
function navigate(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
function AppFrame({ children }: { children: React.ReactNode }) {
  return <main className={`${APP_CLASS} px-4 py-8`}><div className="mx-auto w-full max-w-6xl">{children}</div></main>;
}
function Notice({ children, kind = 'error' }: { children: React.ReactNode; kind?: 'error' | 'success' | 'info' }) {
  const colors = kind === 'success' ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-200' : kind === 'info' ? 'border-sky-700/50 bg-sky-950/30 text-sky-200' : 'border-red-700/50 bg-red-950/30 text-red-200';
  return <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-md border p-3 text-sm leading-5 ${colors}`}>{children}</p>;
}

export default function ProductionApp() {
  const [path, setPath] = useState(() => window.location.pathname);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<LiveProfile | null>(null);
  const [loading, setLoading] = useState(isLiveBackendConfigured);
  const [authError, setAuthError] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname);
    window.addEventListener('popstate', updatePath);
    return () => window.removeEventListener('popstate', updatePath);
  }, []);

  const loadProfile = useCallback(async (userId: string | null) => {
    if (!supabase || !userId) { setProfile(null); return; }
    const { data, error } = await supabase.from('profiles')
      .select('id,email,username,phone,full_name,role,status,branch_id,class_level,academic_track,created_at')
      .eq('id', userId).maybeSingle();
    if (error) throw error;
    if (data?.status === 'PENDING' && data.email.toLowerCase() === INITIAL_ADMIN_EMAIL) {
      // Refresh even when the one-time RPC reports a race/already-bootstrapped result.
      // This avoids leaving a stale PENDING profile in the browser after successful promotion.
      const { error: bootstrapError } = await supabase.rpc('bootstrap_initial_admin');
      const { data: refreshed, error: refreshError } = await supabase.from('profiles')
        .select('id,email,username,phone,full_name,role,status,branch_id,class_level,academic_track,created_at')
        .eq('id', userId).maybeSingle();
      if (refreshError) throw refreshError;
      if (!bootstrapError || refreshed?.role === Role.ADMIN) {
        setProfile(refreshed as LiveProfile | null);
        return;
      }
      // Invitation may be pending confirmation, or a different owner is already established.
      setProfile(refreshed as LiveProfile | null);
      return;
    }
    setProfile(data as LiveProfile | null);
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    const refresh = async (nextSession: Session | null) => {
      setSession(nextSession);
      try {
        await loadProfile(nextSession?.user.id ?? null);
        if (active) setAuthError('');
      } catch (error) {
        console.error('Unable to load the signed-in profile.', error);
        if (active) { setProfile(null); setAuthError('We could not load your academy profile. Please try again.'); }
      } finally { if (active) setLoading(false); }
    };
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return refresh(data.session);
    }).catch((error) => {
      console.error('Unable to restore the secure session.', error);
      if (active) { setSession(null); setProfile(null); setLoading(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void Promise.resolve().then(() => refresh(nextSession));
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [loadProfile]);

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthError(''); setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: loginIdToAuthEmail(loginId), password });
      if (error) setAuthError('Sign-in failed. Check the username or email and password supplied by the academy.');
      else {
        const requestedPath = window.location.pathname.replace(/\/+$/, '') || '/';
        const protectedPaths = new Set(['/admin', '/learning', '/content', '/exams', '/schedule', '/attendance', '/announcements', '/setup']);
        navigate(protectedPaths.has(requestedPath) ? requestedPath : '/');
      }
    } catch (error) {
      console.error('Secure sign-in failed.', error);
      setAuthError('Secure sign-in is temporarily unavailable. Please try again.');
    } finally { setSubmitting(false); }
  };
  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setPassword(''); setProfile(null); navigate('/login');
  };

  if (!isLiveBackendConfigured) return <AppFrame><section className={`${PANEL_CLASS} mx-auto max-w-xl`}><h1 className="text-2xl font-bold">Secure sign-in is not configured</h1><p className="mt-3 text-sm text-[#9CA3AF]">This production build does not include demo accounts. Configure the approved Supabase public URL and key for this deployment.</p></section></AppFrame>;
  if (loading) return <main className={`${APP_CLASS} flex items-center justify-center font-mono text-xs text-[#9CA3AF]`}>Checking secure session…</main>;

  if (path === '/auth/accept') return <PasswordActionPage mode="accept" session={session} onDone={() => navigate('/')} />;
  if (path === '/auth/reset-password') return <PasswordActionPage mode="reset" session={session} onDone={() => void signOut()} />;
  if (path === '/auth/forgot-password') return <ForgotPasswordPage initialEmail={loginId.includes('@') ? loginId : ''} onBack={() => navigate('/login')} />;

  if (session && profile) {
    const workspacePath = path === '/dashboard/parent/attendance' ? '/attendance' : path.startsWith('/dashboard') ? '/' : path;
    const approved = getProfileStatus(profile.status) === ApprovalStatus.APPROVED;
    if (path === '/admin') {
      if (profile.role !== Role.ADMIN || !approved) return <AppFrame><section className={`${PANEL_CLASS} mx-auto max-w-xl`}><h1 className="text-2xl font-bold">Administrator access required</h1><p className="mt-3 text-sm text-[#9CA3AF]">Only the approved academy administrator can manage accounts and class placements.</p><button className={`${BUTTON_CLASS} mt-5`} onClick={() => navigate('/')}>Return</button></section></AppFrame>;
      return <AdminConsole profile={profile} onSignOut={() => void signOut()} onWorkspace={(nextPath = '/') => navigate(nextPath)} />;
    }
    if (!approved) return <AppFrame><section className={`${PANEL_CLASS} mx-auto max-w-2xl`}>
      <p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">Account awaiting approval</p>
      <h1 className="mt-3 text-2xl font-bold">Your account is pending</h1>
      <p className="mt-3 text-sm leading-6 text-[#9CA3AF]">Your email is verified. An academy administrator must approve your account and assign your access before you can enter the LMS.</p>
      <button className="mt-6 rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={() => void signOut()}>Sign out</button>
    </section></AppFrame>;
    return <ProductionWorkspace profile={profile} path={workspacePath} onNavigate={navigate} onAdmin={() => navigate('/admin')} onSignOut={() => void signOut()} />;
  }

  return <main className={`${APP_CLASS} flex flex-col items-center justify-center px-4 py-8`}>
    <section className={`${PANEL_CLASS} max-w-md shadow-2xl`}>
      <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-champagne"><ShieldCheck className="h-4 w-4" />Secure account sign-in</div>
      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Sign in to Kanavugal Academy</h1>
      <p className="mt-2 text-sm leading-6 text-[#9CA3AF]">Enter the username and password given to you by the academy. The administrator creates your account; no email is needed.</p>
      {authError && <div className="mt-4"><Notice>{authError}</Notice></div>}
      <form onSubmit={(event) => void signIn(event)} className="mt-6 space-y-4">
        <label className="block space-y-2 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">Username or email<span className="relative block"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><input className={`${INPUT_CLASS} pl-9`} type="text" autoComplete="username" required value={loginId} onChange={(event) => setLoginId(event.target.value)} placeholder="e.g. STU-AB23CD" /></span></label>
        <label className="block space-y-2 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">Password<span className="relative block"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><input className={`${INPUT_CLASS} pl-9`} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></span></label>
        <button type="submit" disabled={submitting} className={`${BUTTON_CLASS} w-full`}>{submitting ? 'Signing in…' : 'Sign in'}<ArrowRight className="h-4 w-4" /></button>
      </form>
      <p className="mt-4 text-sm text-[#9CA3AF]">Forgot your password? Ask the academy administrator to set a new one.</p>
    </section>
    <footer className="mt-4 inline-flex items-center gap-2 text-xs text-[#9CA3AF]"><GraduationCap className="h-4 w-4 text-brand-champagne"/>Kanavugal Academy · NEET · JEE · Classes 6–12</footer>
  </main>;
}

function PasswordActionPage({ mode, session, onDone }: { mode: 'accept' | 'reset'; session: Session | null; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    const validationError = validatePasswordPair(password, confirm);
    if (validationError) { setError(validationError); return; }
    if (!supabase || !session) { setError('This secure link is missing or expired. Request a new invitation or password reset.'); return; }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError('We could not save that password. The link may have expired; request a new one and try again.');
    else { setSaved(true); setMessage(mode === 'accept' ? 'Your invitation is accepted and your password is set.' : 'Your password has been updated.'); }
  };
  return <AppFrame><section className={`${PANEL_CLASS} mx-auto max-w-md`}>
    <p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">{mode === 'accept' ? 'Accept academy invitation' : 'Password reset'}</p>
    <h1 className="mt-3 text-2xl font-bold">{mode === 'accept' ? 'Create your password' : 'Choose a new password'}</h1>
    <p className="mt-2 text-sm text-[#9CA3AF]">{session ? `Signed in as ${session.user.email ?? 'your invited account'}.` : 'Open this page from the latest email link. Links are single-use and expire.'}</p>
    {error && <div className="mt-4"><Notice>{error}</Notice></div>}{message && <div className="mt-4"><Notice kind="success">{message}</Notice></div>}
    {!saved && <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
      <label className="block space-y-2 text-sm">New password<input className={INPUT_CLASS} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <label className="block space-y-2 text-sm">Confirm password<input className={INPUT_CLASS} type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>
      <button className={BUTTON_CLASS} disabled={busy || !session}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>}
    {saved && <button className={`${BUTTON_CLASS} mt-5`} onClick={onDone}>{mode === 'accept' ? 'Continue to your account' : 'Return to sign in'}</button>}
    {!session && <button className="mt-5 block text-sm text-[#DCC09A] underline" onClick={() => navigate('/login')}>Back to sign in</button>}
  </section></AppFrame>;
}

function ForgotPasswordPage({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError('');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/auth/reset-password` });
    setBusy(false);
    if (resetError) setError('We could not send a reset email right now. Check email delivery settings or try again later.');
    else setSent(true);
  };
  return <AppFrame><section className={`${PANEL_CLASS} mx-auto max-w-md`}><h1 className="text-2xl font-bold">Reset your password</h1><p className="mt-2 text-sm text-[#9CA3AF]">Enter the address on your invited academy account. If it can receive a reset, an email will arrive shortly.</p>
    {error && <div className="mt-4"><Notice>{error}</Notice></div>}{sent ? <div className="mt-4"><Notice kind="success">If this account is eligible, a password-reset link has been sent. Check your inbox and spam folder.</Notice></div> : <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4"><label className="block space-y-2 text-sm">Academy email<input className={INPUT_CLASS} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><button className={BUTTON_CLASS} disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form>}
    <button className="mt-5 block text-sm text-[#DCC09A] underline" onClick={onBack}>Back to sign in</button></section></AppFrame>;
}

function AdminConsole({ profile, onSignOut, onWorkspace }: { profile: LiveProfile; onSignOut: () => void; onWorkspace: (path?: string) => void }) {
  const [users, setUsers] = useState<LiveProfile[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [guardianLinks, setGuardianLinks] = useState<{ id: string; parent_id: string; student_id: string; relationship: string; is_active: boolean }[]>([]);
  const [publishedCourseCount, setPublishedCourseCount] = useState(0);
  const [guardianForm, setGuardianForm] = useState({ parent_id: '', student_id: '', relationship: 'Parent / Guardian' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ full_name: '', phone: '', role: Role.STUDENT as string, branch_id: '', class_level: '', academic_track: '', password: '', confirm_password: '' });
  const [selectedBatches, setSelectedBatches] = useState<Record<string, string>>({});
  const [changes, setChanges] = useState<Record<string, Partial<LiveProfile>>>({});
  const [createdCredentials, setCreatedCredentials] = useState<{ username: string; password: string } | null>(null);
  const [resetTargetId, setResetTargetId] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    const [userResult, branchResult, batchResult, enrollmentResult, guardianResult, courseResult] = await Promise.all([
      supabase.from('profiles').select('id,email,username,phone,full_name,role,status,branch_id,class_level,academic_track,created_at').order('created_at', { ascending: false }),
      supabase.from('branches').select('id,name,code').order('name'),
      supabase.from('batches').select('id,name,code,branch_id').order('name'),
      supabase.from('batch_enrollments').select('student_id,batch_id,is_active'),
      supabase.from('parent_student_links').select('id,parent_id,student_id,relationship,is_active'),
      supabase.from('courses').select('id,is_published'),
    ]);
    const failed = userResult.error ?? branchResult.error ?? batchResult.error ?? enrollmentResult.error ?? guardianResult.error ?? courseResult.error;
    if (failed) setError('Could not load academy access data. Confirm the admin account and database policies.');
    else {
      setUsers((userResult.data ?? []) as LiveProfile[]);
      setBranches((branchResult.data ?? []) as Branch[]);
      setBatches((batchResult.data ?? []) as Batch[]);
      setEnrollments((enrollmentResult.data ?? []) as Enrollment[]);
      setGuardianLinks(guardianResult.data ?? []);
      setPublishedCourseCount((courseResult.data ?? []).filter((course) => course.is_published).length);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    const validationError = validateLocalAccountDraft(form);
    if (validationError) { setError(validationError); return; }
    setBusy(true); setError(''); setSuccess(''); setCreatedCredentials(null);
    const { data, error: createError } = await supabase.functions.invoke('admin-create-local-account', {
      body: {
        action: 'create',
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        role: form.role,
        branch_id: form.branch_id || null,
        class_level: form.class_level.trim(),
        academic_track: form.academic_track.trim(),
        password: form.password,
      },
    });
    setBusy(false);
    if (createError || data?.error) {
      console.error('Local account creation failed.', createError ?? data?.error);
      setError(data?.message || 'The account could not be created. Check the details and try again.');
      return;
    }
    setCreatedCredentials({ username: data.username, password: form.password });
    setSuccess('Account is active. Give the person these sign-in details directly; no email is sent.');
    setForm({ full_name: '', phone: '', role: Role.STUDENT, branch_id: '', class_level: '', academic_track: '', password: '', confirm_password: '' });
    await refresh();
  };

  const resetAccountPassword = async (user: LiveProfile) => {
    if (!supabase) return;
    const validationError = validateAdminPasswordReset(resetPassword, confirmResetPassword);
    if (validationError) { setError(validationError); return; }
    setBusy(true); setError(''); setSuccess('');
    const { data, error: resetError } = await supabase.functions.invoke('admin-create-local-account', {
      body: { action: 'reset_password', user_id: user.id, password: resetPassword },
    });
    setBusy(false);
    if (resetError || data?.error) {
      console.error('Account password reset failed.', resetError ?? data?.error);
      setError(data?.message || 'The password could not be changed. Try again.');
      return;
    }
    setSuccess(`Password changed for ${user.username || user.full_name || 'the selected account'}. Give the new password to them directly.`);
    setResetTargetId(''); setResetPassword(''); setConfirmResetPassword('');
  };

  const updateAccess = async (user: LiveProfile) => {
    if (!supabase) return;
    const next = { ...user, ...changes[user.id] };
    if (next.role === Role.ADMIN && user.id !== profile.id) { setError('This screen cannot grant administrator access to another account.'); return; }
    setBusy(true); setError(''); setSuccess('');
    const { error: updateError } = await supabase.rpc('admin_set_user_access', {
      target_user_id: user.id,
      next_role: next.role,
      next_status: next.status,
      next_branch_id: next.branch_id || null,
      next_class_level: next.class_level || null,
      next_academic_track: next.academic_track || null,
    });
    setBusy(false);
    if (updateError) { setError('Access update failed. Only approved administrators can update roles and status.'); return; }
    setChanges((state) => { const copy = { ...state }; delete copy[user.id]; return copy; });
    setSuccess(`Access updated for ${user.username || user.email}.`); await refresh();
  };

  const enrollStudent = async (user: LiveProfile) => {
    if (!supabase) return;
    const batchId = selectedBatches[user.id];
    if (!batchId) { setError('Choose a batch before enrolling this student.'); return; }
    setBusy(true); setError(''); setSuccess('');
    const { error: enrollError } = await supabase.from('batch_enrollments').upsert(
      { student_id: user.id, batch_id: batchId, is_active: true },
      { onConflict: 'student_id,batch_id' },
    );
    setBusy(false);
    if (enrollError) { setError('Batch enrolment failed. Approve the account and check the selected batch.'); return; }
    setSuccess(`${user.full_name || user.username || user.email} is enrolled in ${batches.find((batch) => batch.id === batchId)?.name ?? 'the selected batch'}.`);
    await refresh();
  };

  const linkGuardian = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !guardianForm.parent_id || !guardianForm.student_id) return;
    setBusy(true); setError(''); setSuccess('');
    const { error: linkError } = await supabase.from('parent_student_links').upsert({
      parent_id: guardianForm.parent_id,
      student_id: guardianForm.student_id,
      relationship: guardianForm.relationship.trim() || 'Parent / Guardian',
      is_active: true,
      created_by: profile.id,
    }, { onConflict: 'parent_id,student_id' });
    setBusy(false);
    if (linkError) { setError('Guardian link could not be saved. Check that the selected accounts are different and verified.'); return; }
    setSuccess('Guardian relationship linked. The guardian can now see only this linked learner’s allowed records.');
    setGuardianForm({ ...guardianForm, student_id: '' });
    await refresh();
  };

  const students = useMemo(() => users.filter((user) => user.role === Role.STUDENT), [users]);
  const approvedTeachers = users.filter((user) => user.role === Role.TEACHER && user.status === 'APPROVED').length;
  const enrolledLearners = users.filter((user) => user.role === Role.STUDENT && user.status === 'APPROVED' && enrollments.some((item) => item.student_id === user.id && item.is_active)).length;
  const setupSteps = [
    { title: 'Add your branch and first batch', detail: 'Use the academy’s confirmed names, codes and academic year.', complete: branches.length > 0 && batches.length > 0, action: 'Open academy setup', run: () => onWorkspace('/setup') },
    { title: 'Create a teacher account', detail: 'Choose Teacher, set a password, and assign the correct branch or batch.', complete: approvedTeachers > 0, action: 'Create teacher', run: () => { setForm((current) => ({ ...current, role: Role.TEACHER })); document.getElementById('admin-create-person')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
    { title: 'Create and place a learner', detail: 'Choose Student, then approve and enrol the learner in the right batch.', complete: enrolledLearners > 0, action: 'Create learner', run: () => { setForm((current) => ({ ...current, role: Role.STUDENT })); document.getElementById('admin-create-person')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
    { title: 'Publish the first course', detail: 'Add approved course material in Course studio; you can keep drafts unpublished.', complete: publishedCourseCount > 0, action: 'Open Course studio', run: () => onWorkspace('/content') },
  ];
  const completedSetupSteps = setupSteps.filter((step) => step.complete).length;
  return <AppFrame>
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">Academy administration</p><h1 className="mt-2 text-3xl font-bold">Accounts & class placement</h1><p className="mt-2 text-sm text-[#9CA3AF]">Signed in as {profile.email}. Admin access is enforced again by Supabase RLS and RPC permissions.</p></div><div className="flex gap-2"><button className="rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={() => onWorkspace()}>Workspace</button><button className="rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={onSignOut}>Sign out</button></div></header>
    {error && <div className="mb-4"><Notice>{error}</Notice></div>}{success && <div className="mb-4"><Notice kind="success">{success}</Notice></div>}
    <section className={`${PANEL_CLASS} mb-6`} aria-labelledby="setup-checklist-title"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">Guided setup</p><h2 id="setup-checklist-title" className="mt-1 text-xl font-semibold">Set up your academy one step at a time</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-[#A7ADBB]">{loading ? 'Checking your current setup…' : `${completedSetupSteps} of ${setupSteps.length} starter steps complete.`} Add only details confirmed by the academy. You can leave any step for later—this checklist does not create sample accounts or records.</p></div><span className="rounded-full border border-[#3A3E4B] px-3 py-1 text-xs text-[#DCC09A]">Real data only when verified</span></div>
      <ol className="mt-5 grid gap-3 xl:grid-cols-2">{setupSteps.map((step, index) => <li key={step.title} className="flex flex-col justify-between gap-3 rounded-lg border border-[#2A2E39] bg-[#0D1016] p-4 sm:flex-row sm:items-center"><div className="flex items-start gap-3"><span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${step.complete ? 'bg-emerald-900 text-emerald-200' : 'border border-[#414655] text-[#9CA3AF]'}`}>{step.complete ? '✓' : index + 1}</span><div><h3 className="font-medium">{step.title}</h3><p className="mt-1 text-sm leading-5 text-[#9CA3AF]">{step.detail}</p><p className={`mt-2 text-xs ${step.complete ? 'text-emerald-300' : 'text-[#DCC09A]'}`}>{step.complete ? 'Complete' : 'Not started'}</p></div></div>{!step.complete && <button className="shrink-0 rounded-md border border-[#3A3E4B] px-3 py-2 text-sm hover:border-[#DCC09A]" onClick={step.run}>{step.action}</button>}</li>)}</ol>
      <p className="mt-4 text-xs leading-5 text-[#7F8797]">Need an example? Use a clearly labelled test environment. Do not put invented people, classes or academy content into the live workspace.</p>
    </section>
    <div className="grid gap-6 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.4fr)]">
      <section id="admin-create-person" className={PANEL_CLASS}><h2 className="text-xl font-semibold">Create an account</h2><p className="mt-1 text-sm text-[#9CA3AF]">No email or invitation is needed. Choose a role and password; the account is ready to sign in right away.</p>
        <form onSubmit={(event) => void createAccount(event)} className="mt-5 space-y-3">
          <label className="block space-y-1 text-sm">Person’s full name<input className={INPUT_CLASS} required maxLength={120} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })}/></label>
          <label className="block space-y-1 text-sm">Role<select className={INPUT_CLASS} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{ASSIGNABLE_ROLES.map((role) => <option key={role} value={role}>{role === Role.STUDENT ? 'Student' : role === Role.TEACHER ? 'Teacher' : 'Parent / guardian'}</option>)}</select></label>
          <label className="block space-y-1 text-sm">Phone number <span className="text-xs text-[#8E95A4]">(optional; contact only)</span><input className={INPUT_CLASS} type="tel" maxLength={32} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })}/></label>
          <label className="block space-y-1 text-sm">Branch<select className={INPUT_CLASS} value={form.branch_id} onChange={(event) => setForm({ ...form, branch_id: event.target.value })}><option value="">No branch assigned yet</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}</select></label>
          {form.role === Role.STUDENT && <p className="text-xs leading-5 text-[#8E95A4]">Branch assignment does not enrol the student in a batch. After creating the account, select a batch beside their account and click Enrol.</p>}
          {form.role === Role.STUDENT && <><label className="block space-y-1 text-sm">Class<input className={INPUT_CLASS} maxLength={40} placeholder="e.g. Class 12" value={form.class_level} onChange={(event) => setForm({ ...form, class_level: event.target.value })}/></label><label className="block space-y-1 text-sm">Study track<input className={INPUT_CLASS} maxLength={80} placeholder="e.g. NEET / JEE" value={form.academic_track} onChange={(event) => setForm({ ...form, academic_track: event.target.value })}/></label></>}
          <label className="block space-y-1 text-sm">Set password<input className={INPUT_CLASS} type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/></label>
          <label className="block space-y-1 text-sm">Confirm password<input className={INPUT_CLASS} type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={form.confirm_password} onChange={(event) => setForm({ ...form, confirm_password: event.target.value })}/></label>
          <p className="text-xs leading-5 text-[#8E95A4]">The password is saved securely by Supabase, not in the profile. Give it directly to the person. If it is forgotten, you can set a new one below.</p>
          <button className={`${BUTTON_CLASS} w-full`} disabled={busy}>{busy ? 'Creating account…' : 'Create active account'}<ArrowRight className="h-4 w-4"/></button>
        </form>
        {createdCredentials && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/30 p-4 text-sm text-emerald-100"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Account created — write down these details</h3><p className="mt-1 text-xs text-emerald-200/80">This username is shown only here. Share it and the password directly with the person.</p></div><button className="text-xs underline" onClick={() => setCreatedCredentials(null)}>Close</button></div><p className="mt-3"><span className="font-semibold">Username:</span> <code className="rounded bg-black/30 px-2 py-1">{createdCredentials.username}</code></p><p className="mt-2"><span className="font-semibold">Password:</span> <code className="rounded bg-black/30 px-2 py-1">{createdCredentials.password}</code></p><button className="mt-3 rounded-md border border-emerald-700 px-3 py-2 text-xs" onClick={() => void navigator.clipboard.writeText(`${createdCredentials.username}\t${createdCredentials.password}`)}>Copy login details</button></div>}
      </section>
      <section className={PANEL_CLASS}><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Accounts ({users.length})</h2><p className="mt-1 text-sm text-[#9CA3AF]">Accounts created here are active. Administrator access is managed separately in Supabase.</p></div><button className="rounded-md border border-[#3A3E4B] px-3 py-2 text-sm" onClick={() => void refresh()} disabled={loading}>Refresh</button></div>
        {loading ? <p className="mt-5 text-sm text-[#9CA3AF]">Loading accounts…</p> : users.length === 0 ? <p className="mt-5 text-sm text-[#9CA3AF]">No accounts have been created yet.</p> : <div className="mt-5 space-y-4">{users.map((user) => {
          const draft = { ...user, ...changes[user.id] };
          const userBatches = enrollments.filter((item) => item.student_id === user.id && item.is_active).map((item) => batches.find((batch) => batch.id === item.batch_id)?.name ?? 'Assigned batch');
          return <article key={user.id} className="rounded-lg border border-[#2A2E39] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{user.full_name || 'Name not set'}</h3><p className="text-sm text-[#9CA3AF]">Login: {user.username || user.email}</p>{user.phone && <p className="text-xs text-[#8E95A4]">Phone: {user.phone}</p>}</div><span className="rounded-full border border-[#3A3E4B] px-2 py-1 text-xs">{user.status === 'APPROVED' ? 'Active' : user.status === 'SUSPENDED' ? 'Suspended' : 'Pending'}</span></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-[#9CA3AF]">Role<select className={INPUT_CLASS} value={draft.role} disabled={user.id === profile.id} onChange={(event) => setChanges({ ...changes, [user.id]: { ...changes[user.id], role: event.target.value } })}>{ASSIGNABLE_ROLES.map((role) => <option key={role} value={role}>{role === Role.STUDENT ? 'Student' : role === Role.TEACHER ? 'Teacher' : 'Parent / guardian'}</option>)}{user.role === Role.ADMIN && <option value={Role.ADMIN}>Admin (owner)</option>}</select></label>
              <label className="space-y-1 text-xs text-[#9CA3AF]">Account status<select className={INPUT_CLASS} value={draft.status} onChange={(event) => setChanges({ ...changes, [user.id]: { ...changes[user.id], status: event.target.value } })}><option value="APPROVED">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option></select></label>
              <label className="space-y-1 text-xs text-[#9CA3AF]">Branch<select className={INPUT_CLASS} value={draft.branch_id ?? ''} onChange={(event) => setChanges({ ...changes, [user.id]: { ...changes[user.id], branch_id: event.target.value } })}><option value="">No branch</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
              <label className="space-y-1 text-xs text-[#9CA3AF]">Class<input className={INPUT_CLASS} value={draft.class_level ?? ''} onChange={(event) => setChanges({ ...changes, [user.id]: { ...changes[user.id], class_level: event.target.value } })}/></label>
              <label className="space-y-1 text-xs text-[#9CA3AF]">Academic track<input className={INPUT_CLASS} value={draft.academic_track ?? ''} onChange={(event) => setChanges({ ...changes, [user.id]: { ...changes[user.id], academic_track: event.target.value } })}/></label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2"><button className="rounded-md border border-[#DCC09A] px-3 py-2 text-sm text-[#DCC09A] disabled:opacity-50" disabled={busy || user.id === profile.id} onClick={() => void updateAccess(user)}>Save access</button>
              {user.role === Role.STUDENT && <><select aria-label={`Batch for ${user.username || user.full_name}`} className={`${INPUT_CLASS} max-w-xs`} value={selectedBatches[user.id] ?? ''} onChange={(event) => setSelectedBatches({ ...selectedBatches, [user.id]: event.target.value })}><option value="">Choose batch to enrol…</option>{batches.filter((batch) => !draft.branch_id || batch.branch_id === draft.branch_id).map((batch) => <option key={batch.id} value={batch.id}>{batch.name} ({batch.code})</option>)}</select><button className="rounded-md border border-[#3A3E4B] px-3 py-2 text-sm disabled:opacity-50" disabled={busy || draft.status !== 'APPROVED'} onClick={() => void enrollStudent(user)}>Enrol</button></>}
              {user.role !== Role.ADMIN && <button className="rounded-md border border-[#3A3E4B] px-3 py-2 text-sm" onClick={() => { setResetTargetId(resetTargetId === user.id ? '' : user.id); setResetPassword(''); setConfirmResetPassword(''); }}>Set new password</button>}</div>
            {resetTargetId === user.id && <div className="mt-3 grid gap-3 rounded-md border border-[#2A2E39] p-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-[#9CA3AF]">New password<input className={INPUT_CLASS} type="password" minLength={8} maxLength={72} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)}/></label><label className="space-y-1 text-xs text-[#9CA3AF]">Confirm new password<input className={INPUT_CLASS} type="password" minLength={8} maxLength={72} value={confirmResetPassword} onChange={(event) => setConfirmResetPassword(event.target.value)}/></label><button className="rounded-md border border-[#DCC09A] px-3 py-2 text-sm text-[#DCC09A] sm:col-span-2" disabled={busy} onClick={() => void resetAccountPassword(user)}>Save new password</button></div>}
            {userBatches.length > 0 && <p className="mt-2 text-xs text-[#9CA3AF]">Active batch enrolments: {userBatches.join(', ')}</p>}
          </article>;
        })}</div>}
      </section>
    </div>
    <section className={`${PANEL_CLASS} mt-6`}><h2 className="text-xl font-semibold">Guardian links</h2><p className="mt-1 text-sm text-[#9CA3AF]">Only create a link after verifying the guardian and student relationship.</p>
      <form onSubmit={(event) => void linkGuardian(event)} className="mt-4 grid gap-3 sm:grid-cols-3"><select className={INPUT_CLASS} required value={guardianForm.parent_id} onChange={(event) => setGuardianForm({ ...guardianForm, parent_id: event.target.value })}><option value="">Choose guardian account</option>{users.filter((user) => user.role === Role.PARENT && user.status === 'APPROVED').map((user) => <option key={user.id} value={user.id}>{user.full_name || user.username || user.email}</option>)}</select><select className={INPUT_CLASS} required value={guardianForm.student_id} onChange={(event) => setGuardianForm({ ...guardianForm, student_id: event.target.value })}><option value="">Choose student account</option>{students.filter((user) => user.status === 'APPROVED').map((user) => <option key={user.id} value={user.id}>{user.full_name || user.username || user.email}</option>)}</select><button className={BUTTON_CLASS} disabled={busy}>Save verified link</button></form>
      {guardianLinks.length > 0 && <div className="mt-4 space-y-2">{guardianLinks.map((link) => <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#2A2E39] p-3 text-sm"><span>{users.find((user) => user.id === link.parent_id)?.full_name || 'Guardian'} → {users.find((user) => user.id === link.student_id)?.full_name || 'Student'} <span className="ml-2 text-xs text-[#9299A8]">{link.relationship} · {link.is_active ? 'active' : 'inactive'}</span></span>{link.is_active && <button className="text-xs text-red-300 underline" disabled={busy} onClick={async () => { if (!supabase) return; setBusy(true); const { error: unlinkError } = await supabase.from('parent_student_links').update({ is_active: false }).eq('id', link.id); setBusy(false); if (unlinkError) setError('Guardian link could not be revoked.'); else { setSuccess('Guardian access revoked.'); await refresh(); } }}>Revoke</button>}</div>)}</div>}
    </section>
    <p className="mt-5 text-xs leading-5 text-[#838897]">Initial owner bootstrap is restricted to the confirmed owner identity. This console cannot promote additional administrators. Enrolment records are protected by database policies; LMS modules are being released in phases.</p>
  </AppFrame>;
}
