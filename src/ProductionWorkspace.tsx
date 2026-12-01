import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Download, FileText, GraduationCap, LayoutDashboard, LogOut, Megaphone, MoreHorizontal, Settings2, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { supabase } from './lib/supabase';
import { extractQuestionBankPdf } from './lib/examPdfImport';
import { parseQuestionBankText } from './lib/questionBankParser';
import { Role } from './types/prisma';

type UserProfile = { id: string; email: string; username?: string | null; phone?: string | null; full_name: string | null; role: string; status: string; branch_id?: string | null; class_level?: string | null; academic_track?: string | null };
type Course = { id: string; slug: string; title: string; description: string; subject: string; class_level: string; academic_track: string; instructor_id: string; is_published: boolean };
type ModuleRow = { id: string; course_id: string; title: string; description: string; position: number; content_type: string; duration_minutes: number; media_url: string | null; content: string; is_published: boolean };
type CourseMaterial = { id: string; module_id: string; file_name: string; storage_path: string; mime_type: string; file_size: number; created_at: string };
type Batch = { id: string; name: string; code: string; branch_id: string; lead_teacher_id: string | null };
type LiveClass = { id: string; batch_id: string; title: string; subject: string; starts_at: string; ends_at: string | null; meeting_url: string | null };
type Exam = { id: string; title: string; description: string; duration_minutes: number; scheduled_at: string | null; total_marks: number; is_published: boolean; results_released: boolean };
type AttendanceSession = { id: string; batch_id: string; session_date: string; topic: string };
type AttendanceRecord = { id?: string; session_id: string; student_id: string; status: string; note: string; marked_by?: string };

const panel = 'rounded-xl border border-[#252A36] bg-[#13161F] p-5';
const input = 'w-full rounded-md border border-[#303544] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#DCC09A] focus:outline-none';
const button = 'rounded-md bg-brand-champagne px-4 py-2 text-sm font-semibold text-[#0A0B0E] hover:bg-[#F1C48F] disabled:opacity-50';
const secondary = 'rounded-md border border-[#3A3E4B] px-4 py-2 text-sm hover:border-[#DCC09A]';
const db = supabase!;

function Banner({ children, success = false }: { children: React.ReactNode; success?: boolean }) {
  return <p role={success ? 'status' : 'alert'} className={`rounded-md border p-3 text-sm ${success ? 'border-emerald-800 bg-emerald-950/30 text-emerald-200' : 'border-red-800 bg-red-950/30 text-red-200'}`}>{children}</p>;
}
function Empty({ text }: { text: string }) { return <div className={`${panel} mt-4 text-sm text-[#A7ADBB]`}>{text}</div>; }
function PageHeading({ title, text }: { title: string; text: string }) { return <div className="mb-5"><h2 className="text-2xl font-bold">{title}</h2><p className="mt-1 text-sm text-[#9CA3AF]">{text}</p></div>; }
function formatFileSize(bytes: number) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.ceil(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }

export function ProductionWorkspace({ profile, path, onNavigate, onAdmin, onSignOut }: {
  profile: UserProfile;
  path: string;
  onNavigate: (path: string) => void;
  onAdmin: () => void;
  onSignOut: () => void;
}) {
  const items = useMemo(() => {
    const base = [
      { path: '/', label: 'Home', icon: LayoutDashboard },
      { path: '/learning', label: 'Learning', icon: BookOpen },
      { path: '/exams', label: 'Exams', icon: ClipboardCheck },
      { path: '/schedule', label: 'Schedule', icon: CalendarDays },
      { path: '/attendance', label: 'Attendance', icon: Users },
      { path: '/announcements', label: 'Notices', icon: Megaphone },
    ];
    if (profile.role === Role.ADMIN || profile.role === Role.TEACHER) base.splice(2, 0, { path: '/content', label: 'Course studio', icon: FileText });
    if (profile.role === Role.ADMIN) base.push({ path: '/setup', label: 'Academy setup', icon: Settings2 });
    return base;
  }, [profile.role]);
  const cleanPath = path.replace(/\/+$/, '') || '/';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const primaryItems = items.filter((item) => ['/', '/learning', '/exams'].includes(item.path));
  const moreItems = items.filter((item) => !primaryItems.some((primary) => primary.path === item.path));
  const isMoreActive = cleanPath === '/admin' || moreItems.some((item) => item.path === cleanPath);
  const navigateTo = (nextPath: string) => { setMobileMenuOpen(false); onNavigate(nextPath); };
  return <main className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6]">
    <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col lg:flex-row">
      <aside className="border-b border-[#232734] bg-[#10131A] p-4 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3"><div className="rounded-lg bg-[#24202A] p-2 text-[#DCC09A]"><GraduationCap className="h-5 w-5"/></div><div><p className="font-bold">Kanavugal</p><p className="text-xs text-[#9CA3AF]">Academy LMS</p></div></div>
        <div className="mt-5 rounded-lg border border-[#282D38] p-3"><p className="truncate text-sm font-semibold">{profile.full_name || profile.username || profile.email}</p><p className="mt-1 text-xs uppercase tracking-wider text-[#DCC09A]">{profile.role.toLowerCase()}</p></div>
        <nav aria-label="Main navigation" className="mt-5 hidden gap-2 lg:flex lg:flex-col">{items.map((item) => { const Icon = item.icon; const active = cleanPath === item.path; return <button key={item.path} onClick={() => navigateTo(item.path)} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm ${active ? 'bg-[#29252B] text-[#F1D4AE]' : 'text-[#A7ADBB] hover:bg-[#1C2029] hover:text-white'}`}><Icon className="h-4 w-4"/>{item.label}</button>; })}</nav>
        <div className="mt-4 flex flex-wrap gap-2 lg:mt-5 lg:flex-col">{profile.role === Role.ADMIN && <button className={secondary} onClick={onAdmin}><ShieldCheck className="mr-2 inline h-4 w-4"/>Manage accounts</button>}<button className={`${secondary} text-left`} onClick={onSignOut}><LogOut className="mr-2 inline h-4 w-4"/>Sign out</button></div>
      </aside>
      <section className="min-w-0 flex-1 p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8">
        {cleanPath === '/' && <Overview profile={profile} onNavigate={onNavigate} onAdmin={onAdmin}/>}
        {cleanPath === '/learning' && <LearningPage profile={profile}/>}
        {cleanPath === '/content' && (profile.role === Role.ADMIN || profile.role === Role.TEACHER) && <CourseStudio profile={profile}/>}
        {cleanPath === '/exams' && <ExamsPage profile={profile}/>}
        {cleanPath === '/schedule' && <SchedulePage profile={profile}/>}
        {cleanPath === '/attendance' && <AttendancePage profile={profile} onAdmin={onAdmin}/> }
        {cleanPath === '/announcements' && <AnnouncementsPage profile={profile}/>}
        {cleanPath === '/setup' && profile.role === Role.ADMIN && <AcademySetup profile={profile}/>}
        {!items.some((item) => item.path === cleanPath) && cleanPath !== '/' && cleanPath !== '/admin' && <Empty text="This section is not available for your account."/>}
      </section>
    </div>
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2A2E39] bg-[#10131A]/95 pb-[max(env(safe-area-inset-bottom),0.5rem)] shadow-[0_-12px_40px_rgba(0,0,0,0.35)] backdrop-blur lg:hidden">
      {mobileMenuOpen && <div className="mx-3 mb-2 max-h-[55vh] overflow-y-auto rounded-2xl border border-[#343A49] bg-[#171A23] p-3 shadow-2xl"><div className="mb-2 flex items-center justify-between px-2"><p className="text-xs font-semibold uppercase tracking-widest text-[#DCC09A]">All workspace sections</p><button aria-label="Close navigation menu" className="rounded-md p-2 text-[#A7ADBB]" onClick={() => setMobileMenuOpen(false)}><X className="h-4 w-4"/></button></div><div className="grid grid-cols-2 gap-2">{moreItems.map((item) => { const Icon = item.icon; const active = cleanPath === item.path; return <button key={item.path} onClick={() => navigateTo(item.path)} aria-current={active ? 'page' : undefined} className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm ${active ? 'border-[#DCC09A] bg-[#29252B] text-[#F1D4AE]' : 'border-[#2A2E39] text-[#CDD1D9]'}`}><Icon className="h-4 w-4 shrink-0"/>{item.label}</button>; })}{profile.role === Role.ADMIN && <button onClick={() => { setMobileMenuOpen(false); onAdmin(); }} className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm ${cleanPath === '/admin' ? 'border-[#DCC09A] bg-[#29252B] text-[#F1D4AE]' : 'border-[#2A2E39] text-[#CDD1D9]'}`}><ShieldCheck className="h-4 w-4 shrink-0"/>Manage accounts</button>}</div></div>}
      <nav aria-label="Quick navigation" className="mx-auto flex max-w-lg items-stretch justify-around px-2 pt-2">{primaryItems.map((item) => { const Icon = item.icon; const active = cleanPath === item.path; return <button key={item.path} onClick={() => navigateTo(item.path)} aria-current={active ? 'page' : undefined} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] ${active ? 'text-[#F1D4AE]' : 'text-[#9299A8]'}`}><Icon className={`h-5 w-5 ${active ? 'text-[#DCC09A]' : ''}`}/><span>{item.label}</span></button>; })}<button onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? 'Close all navigation' : 'Open all navigation'} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] ${isMoreActive || mobileMenuOpen ? 'text-[#F1D4AE]' : 'text-[#9299A8]'}`}>{mobileMenuOpen ? <X className="h-5 w-5"/> : <MoreHorizontal className="h-5 w-5"/>}<span>{mobileMenuOpen ? 'Close' : 'More'}</span></button></nav>
    </div>
  </main>;
}

function Overview({ profile, onNavigate, onAdmin }: { profile: UserProfile; onNavigate: (path: string) => void; onAdmin: () => void }) {
  const [data, setData] = useState<{
    courses: number; exams: number; classes: number; notices: number; publishedCourses: number; draftCourses: number;
    modules: number; completedModules: number; studentExams: number; completedExams: number;
    branches: number; batches: number; createdPeople: number; approvedTeachers: number; placedLearners: number; linkedChildren: number;
  } | null>(null);
  const [linkedLearners, setLinkedLearners] = useState<{ student_id: string; full_name: string; class_level: string | null; academic_track: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setLoadError('');
    const [courseResult, examResult, classResult, noticeResult] = await Promise.all([
      db.from('courses').select('id,is_published'),
      db.from('exams').select('id,is_published'),
      db.from('live_classes').select('id'),
      db.from('announcements').select('id'),
    ]);
    const coreError = courseResult.error ?? examResult.error ?? classResult.error ?? noticeResult.error;
    const courses = courseResult.data ?? [];
    const courseIds = courses.map((course) => course.id);
    const [moduleResult, progressResult, submissionResult] = await Promise.all([
      profile.role === Role.STUDENT && courseIds.length ? db.from('modules').select('id,course_id,is_published').in('course_id', courseIds) : Promise.resolve({ data: [], error: null }),
      profile.role === Role.STUDENT ? db.from('module_progress').select('module_id').eq('student_id', profile.id).eq('is_completed', true) : Promise.resolve({ data: [], error: null }),
      profile.role === Role.STUDENT ? db.from('exam_submissions').select('id,exam_id,status').eq('student_id', profile.id) : Promise.resolve({ data: [], error: null }),
    ]);
    const modules = (moduleResult.data ?? []).filter((module) => module.is_published);
    const completedModuleIds = new Set((progressResult.data ?? []).map((item) => item.module_id));
    const studentExams = (examResult.data ?? []).filter((exam) => exam.is_published);
    const completedExams = (submissionResult.data ?? []).filter((submission) => ['SUBMITTED', 'EVALUATED'].includes(submission.status)).length;
    let branches = 0; let batches = 0; let createdPeople = 0; let approvedTeachers = 0; let placedLearners = 0; let linkedChildren = 0;
    if (profile.role === Role.ADMIN) {
      const [branchResult, batchResult, profileResult, enrollmentResult] = await Promise.all([
        db.from('branches').select('id'), db.from('batches').select('id'),
        db.from('profiles').select('id,role,status').neq('role', Role.ADMIN),
        db.from('batch_enrollments').select('student_id').eq('is_active', true),
      ]);
      branches = branchResult.data?.length ?? 0; batches = batchResult.data?.length ?? 0;
      createdPeople = profileResult.data?.length ?? 0;
      approvedTeachers = (profileResult.data ?? []).filter((person) => person.role === Role.TEACHER && person.status === 'APPROVED').length;
      const placedIds = new Set((enrollmentResult.data ?? []).map((row) => row.student_id));
      placedLearners = (profileResult.data ?? []).filter((person) => person.role === Role.STUDENT && person.status === 'APPROVED' && placedIds.has(person.id)).length;
    } else if (profile.role === Role.PARENT) {
      const { data: linkedRows, error: linkedError } = await db.rpc('list_guardian_children');
      if (linkedError) {
        setLinkedLearners([]);
        setLoadError('Linked student details could not be loaded. Ask the academy to verify the guardian link, then refresh.');
      } else {
        const learners = (linkedRows ?? []) as { student_id: string; full_name: string; class_level: string | null; academic_track: string | null }[];
        setLinkedLearners(learners);
        linkedChildren = learners.length;
      }
    }
    if (coreError || moduleResult.error || progressResult.error || submissionResult.error) setLoadError('Some dashboard metrics could not be refreshed. Use Refresh to try again; available records are still protected by your role.');
    setData({
      courses: courses.length, exams: (examResult.data ?? []).length, classes: (classResult.data ?? []).length, notices: (noticeResult.data ?? []).length,
      publishedCourses: courses.filter((course) => course.is_published).length, draftCourses: courses.filter((course) => !course.is_published).length,
      modules: modules.length, completedModules: modules.filter((module) => completedModuleIds.has(module.id)).length,
      studentExams: studentExams.length, completedExams, branches, batches, createdPeople, approvedTeachers, placedLearners, linkedChildren,
    });
    setLoading(false);
  }, [profile.id, profile.role]);
  useEffect(() => { void refresh(); }, [refresh]);
  const greeting = profile.full_name?.split(' ')[0] || 'there';
  const quick = [
    { label: profile.role === Role.STUDENT ? 'My courses' : 'Courses', count: data?.courses ?? 0, path: profile.role === Role.ADMIN || profile.role === Role.TEACHER ? '/content' : '/learning', icon: BookOpen },
    { label: profile.role === Role.STUDENT ? 'Assigned exams' : 'Exams', count: data?.exams ?? 0, path: '/exams', icon: ClipboardCheck },
    { label: 'Classes', count: data?.classes ?? 0, path: '/schedule', icon: CalendarDays },
    { label: 'Notices', count: data?.notices ?? 0, path: '/announcements', icon: Megaphone },
  ];
  const tasks = profile.role === Role.ADMIN ? [
    { title: 'Add a branch and first batch', detail: 'Enter only academy-confirmed branch and class details.', done: Boolean(data?.branches && data.batches), action: 'Open setup', path: '/setup' },
    { title: 'Create staff and learner accounts', detail: 'Use generated usernames and assign each account to the right branch or batch.', done: Boolean(data?.createdPeople), action: 'Manage accounts', path: '/admin' },
    { title: 'Place an approved learner in a batch', detail: 'A learner can access assigned work after approval and enrolment.', done: Boolean(data?.placedLearners), action: 'Review learners', path: '/admin' },
    { title: 'Publish the first course', detail: 'Prepare lessons, assign the batch, then release reviewed content.', done: Boolean(data?.publishedCourses), action: 'Open course studio', path: '/content' },
  ] : profile.role === Role.TEACHER ? [
    { title: 'Prepare a course and lesson', detail: 'Save a draft first, then review lesson content and attachments.', done: Boolean(data?.courses), action: 'Open course studio', path: '/content' },
    { title: 'Publish reviewed learning material', detail: 'Release course and lessons only when the content is ready for learners.', done: Boolean(data?.publishedCourses), action: 'Review courses', path: '/content' },
    { title: 'Schedule a class', detail: 'Choose an assigned batch and publish the class time for its members.', done: Boolean(data?.classes), action: 'Open schedule', path: '/schedule' },
    { title: 'Prepare or review an assessment', detail: 'Publish an exam when its questions and schedule are ready.', done: Boolean(data?.exams), action: 'Open exams', path: '/exams' },
  ] : profile.role === Role.PARENT ? [
    { title: 'Check linked learner access', detail: data?.linkedChildren ? `${data.linkedChildren} learner link${data.linkedChildren === 1 ? '' : 's'} active.` : 'Ask the academy to verify and link your learner account.', done: Boolean(data?.linkedChildren), action: 'View learning', path: '/learning' },
    { title: 'Review the class schedule', detail: 'See classes visible to linked learners.', done: Boolean(data?.classes), action: 'Open schedule', path: '/schedule' },
    { title: 'Check academy notices', detail: 'Stay up to date with notices shared for your linked accounts.', done: Boolean(data?.notices), action: 'Open notices', path: '/announcements' },
  ] : [
    { title: 'Continue your lessons', detail: data?.modules ? `${data.completedModules} of ${data.modules} published lessons complete.` : 'Your assigned lessons appear here after the academy places you in a course.', done: Boolean(data?.modules && data.completedModules >= data.modules), action: 'Open learning', path: '/learning' },
    { title: 'Complete an assigned exam', detail: data?.studentExams ? `${data.completedExams} of ${data.studentExams} assigned exams submitted.` : 'New exams will appear here when assigned to your batch.', done: Boolean(data?.studentExams && data.completedExams >= data.studentExams), action: 'Review exams', path: '/exams' },
    { title: 'Check your next class', detail: 'Review class times and join details shared by the academy.', done: Boolean(data?.classes), action: 'Open schedule', path: '/schedule' },
    { title: 'Read academy notices', detail: 'Check for updates shared with your class or branch.', done: Boolean(data?.notices), action: 'Open notices', path: '/announcements' },
  ];
  const doneCount = tasks.filter((task) => task.done).length;
  const progressPercent = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const metricProgress = profile.role === Role.STUDENT && data?.modules ? Math.round((data.completedModules / data.modules) * 100) : 0;
  return <>
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-mono uppercase tracking-widest text-[#DCC09A]">Your dashboard</p><h1 className="mt-2 text-3xl font-bold">Hello, {greeting}</h1><p className="mt-2 text-sm text-[#A7ADBB]">A live view of your academy work. Select a task to go straight to the right section.</p></div><button className={`${secondary} inline-flex items-center gap-2`} onClick={() => void refresh()} disabled={loading}><span className={loading ? 'animate-spin' : ''}>↻</span>{loading ? 'Refreshing…' : 'Refresh'}</button></div>
    {profile.status !== 'APPROVED' && <div className="mb-5"><Banner>Access is waiting for administrator approval. Your workspace is read-only until your account is approved.</Banner></div>}
    {loadError && <div className="mb-5"><Banner>{loadError}</Banner></div>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{quick.map((card) => { const Icon = card.icon; return <button key={card.label} onClick={() => onNavigate(card.path)} className={`${panel} text-left transition hover:-translate-y-0.5 hover:border-[#DCC09A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#DCC09A]`}><div className="flex items-center justify-between"><Icon className="h-5 w-5 text-[#DCC09A]"/><span className="text-2xl font-bold">{loading ? '—' : card.count}</span></div><p className="mt-3 text-sm text-[#A7ADBB]">{card.label}</p><span className="mt-2 inline-flex items-center gap-1 text-xs text-[#DCC09A]">Open section <ArrowRight className="h-3 w-3"/></span></button>; })}</div>
    {profile.role === Role.PARENT && <section className={`${panel} mt-5`} aria-labelledby="linked-learners-heading"><div><p className="text-xs font-mono uppercase tracking-widest text-[#DCC09A]">Parent access</p><h2 id="linked-learners-heading" className="mt-1 text-xl font-semibold">Linked student details</h2><p className="mt-1 text-sm text-[#9CA3AF]">Only learners linked to your verified guardian account are shown here.</p></div>{loading ? <p className="mt-4 text-sm text-[#9CA3AF]">Loading linked student details…</p> : linkedLearners.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{linkedLearners.map((learner) => <article key={learner.student_id} className="rounded-lg border border-[#2A2E39] bg-[#0D1016] p-4"><h3 className="font-semibold">{learner.full_name || 'Student name not available'}</h3><dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm"><dt className="text-[#8F97A6]">Class</dt><dd>{learner.class_level || 'Not assigned'}</dd><dt className="text-[#8F97A6]">Study track</dt><dd>{learner.academic_track || 'Not assigned'}</dd></dl></article>)}</div> : <div className="mt-4 rounded-md border border-[#3A3E4B] bg-[#0D1016] p-3 text-sm text-[#A7ADBB]">No learner is linked to this guardian account yet. Ask the academy administrator to verify the relationship and create the guardian link.</div>}</section>}
    <div className="mt-5 grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
      <section className={panel} aria-labelledby="action-plan-title"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-mono uppercase tracking-widest text-[#DCC09A]">Action plan</p><h2 id="action-plan-title" className="mt-1 text-xl font-semibold">Your next steps</h2><p className="mt-1 text-sm text-[#9CA3AF]">These tasks update from your real academy records—not sample data.</p></div><span className="rounded-full border border-[#343A49] px-3 py-1 text-xs text-[#C8CDD6]">{loading ? 'Checking…' : `${doneCount} / ${tasks.length} done`}</span></div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#272C37]" role="progressbar" aria-label="Dashboard action plan completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loading ? 0 : progressPercent}><div className="h-full rounded-full bg-gradient-to-r from-[#CBA878] to-[#F0D5AC] transition-all duration-500" style={{ width: `${loading ? 0 : progressPercent}%` }}/></div>
        <ol className="mt-4 space-y-2">{tasks.map((task, index) => <li key={task.title} className={`flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${task.done ? 'border-emerald-900/70 bg-emerald-950/15' : 'border-[#2A2E39] bg-[#0D1016]'}`}><div className="flex items-start gap-3"><span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${task.done ? 'bg-emerald-900 text-emerald-200' : 'border border-[#484E5E] text-[#A7ADBB]'}`}>{task.done ? <CheckCircle2 className="h-4 w-4"/> : index + 1}</span><div><h3 className="text-sm font-medium">{task.title}</h3><p className="mt-1 text-xs leading-5 text-[#9CA3AF]">{task.detail}</p></div></div><button onClick={() => task.path === '/admin' ? onAdmin() : onNavigate(task.path)} className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-md border border-[#3A3E4B] px-3 py-2 text-xs hover:border-[#DCC09A] sm:self-auto">{task.done ? 'Review' : task.action}<ArrowRight className="h-3 w-3"/></button></li>)}</ol>
      </section>
      <div className="space-y-4">
        <section className={panel}><h2 className="text-lg font-semibold">{profile.role === Role.STUDENT ? 'Learning progress' : profile.role === Role.ADMIN ? 'Academy activity' : profile.role === Role.TEACHER ? 'Teaching activity' : 'Learner overview'}</h2>
          {profile.role === Role.STUDENT ? <><div className="mt-4 flex items-end justify-between gap-3"><div><p className="text-3xl font-bold">{loading ? '—' : `${metricProgress}%`}</p><p className="mt-1 text-xs text-[#9CA3AF]">published lessons complete</p></div><p className="text-right text-sm text-[#C8CDD6]">{loading ? '—' : `${data?.completedModules ?? 0} / ${data?.modules ?? 0}`}<span className="block text-xs text-[#858D9D]">lessons</span></p></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-[#272C37]" role="progressbar" aria-label="Published lesson completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loading ? 0 : metricProgress}><div className="h-full rounded-full bg-[#DCC09A] transition-all duration-500" style={{ width: `${loading ? 0 : metricProgress}%` }}/></div><div className="mt-4 rounded-lg bg-[#0D1016] p-3"><p className="text-xs uppercase tracking-wider text-[#8F97A6]">Assessments</p><p className="mt-1 font-semibold">{loading ? '—' : `${data?.completedExams ?? 0} of ${data?.studentExams ?? 0} submitted`}</p></div><button className={`${button} mt-4 w-full`} onClick={() => onNavigate('/learning')}>Continue learning <ArrowRight className="ml-2 inline h-4 w-4"/></button></> : profile.role === Role.ADMIN ? <div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Branches / batches</p><p className="mt-1 text-xl font-bold">{loading ? '—' : `${data?.branches ?? 0} / ${data?.batches ?? 0}`}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Approved teachers</p><p className="mt-1 text-xl font-bold">{loading ? '—' : data?.approvedTeachers ?? 0}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Learners placed</p><p className="mt-1 text-xl font-bold">{loading ? '—' : data?.placedLearners ?? 0}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Courses published</p><p className="mt-1 text-xl font-bold">{loading ? '—' : `${data?.publishedCourses ?? 0} / ${data?.courses ?? 0}`}</p></div><button className={`${button} col-span-2`} onClick={onAdmin}>Manage accounts <ArrowRight className="ml-2 inline h-4 w-4"/></button></div> : <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Courses</p><p className="mt-1 text-xl font-bold">{loading ? '—' : data?.courses ?? 0}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#8F97A6]">Upcoming / visible classes</p><p className="mt-1 text-xl font-bold">{loading ? '—' : data?.classes ?? 0}</p></div><button className={`${button} col-span-2`} onClick={() => onNavigate(profile.role === Role.PARENT ? '/learning' : '/exams')}>{profile.role === Role.PARENT ? 'View linked learning' : 'Open exams'} <ArrowRight className="ml-2 inline h-4 w-4"/></button></div>}
        </section>
        <section className={panel}><h2 className="font-semibold">Your access</h2><p className="mt-2 text-sm text-[#A7ADBB]">{profile.role} · {profile.status}{profile.branch_id ? ' · branch assigned' : ''}</p><p className="mt-2 text-xs leading-5 text-[#7F8797]">Dashboard totals include only records allowed by your role and academy access policies.</p></section>
      </div>
    </div>
  </>;
}

function LearningPage({ profile }: { profile: UserProfile }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selected, setSelected] = useState<Course | null>(null);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [materialsByModule, setMaterialsByModule] = useState<Record<string, CourseMaterial[]>>({});
  const [progress, setProgress] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const isStudent = profile.role === Role.STUDENT;
  const refreshModules = useCallback(async (course: Course) => {
    if (!supabase) return;
    setSelected(course);
    const { data, error: queryError } = await db.from('modules').select('id,course_id,title,description,position,content_type,duration_minutes,media_url,content,is_published').eq('course_id', course.id).order('position');
    if (queryError) { setError('Course material could not be loaded for this account.'); return; }
    const loadedModules = (data ?? []) as ModuleRow[];
    setModules(loadedModules);
    if (loadedModules.length) {
      const { data: materialRows, error: materialError } = await db.from('course_materials').select('id,module_id,file_name,storage_path,mime_type,file_size,created_at').in('module_id', loadedModules.map((module) => module.id)).order('created_at');
      if (materialError) setError('Private course attachments could not be loaded.');
      const grouped = (materialRows ?? []).reduce<Record<string, CourseMaterial[]>>((all, row) => { (all[row.module_id] ??= []).push(row as CourseMaterial); return all; }, {});
      setMaterialsByModule(grouped);
    } else setMaterialsByModule({});
    if (isStudent) {
      const { data: done } = await db.from('module_progress').select('module_id').eq('student_id', profile.id).eq('is_completed', true);
      setProgress(new Set((done ?? []).map((row) => row.module_id)));
    }
  }, [isStudent, profile.id]);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const load = async () => {
      setLoading(true); setError('');
      let ids: string[] = [];
      if (isStudent) {
        const [direct, enrollments] = await Promise.all([
          db.from('course_enrollments').select('course_id').eq('student_id', profile.id),
          db.from('batch_enrollments').select('batch_id').eq('student_id', profile.id).eq('is_active', true),
        ]);
        ids = (direct.data ?? []).map((row) => row.course_id);
        const batchIds = (enrollments.data ?? []).map((row) => row.batch_id);
        if (batchIds.length) {
          const { data: batchCourses } = await db.from('batch_courses').select('course_id').in('batch_id', batchIds);
          ids = [...ids, ...(batchCourses ?? []).map((row) => row.course_id)];
        }
        ids = [...new Set(ids)];
      } else if (profile.role === Role.TEACHER) {
        const { data } = await db.from('courses').select('id').eq('instructor_id', profile.id);
        ids = (data ?? []).map((row) => row.id);
      } else if (profile.role === Role.ADMIN) {
        const { data } = await db.from('courses').select('id');
        ids = (data ?? []).map((row) => row.id);
      } else {
        const { data: links } = await db.from('parent_student_links').select('student_id').eq('parent_id', profile.id).eq('is_active', true);
        const childIds = (links ?? []).map((row) => row.student_id);
        const { data: childBatches } = childIds.length ? await db.from('batch_enrollments').select('batch_id').in('student_id', childIds).eq('is_active', true) : { data: [] as { batch_id: string }[] };
        const childBatchIds = (childBatches ?? []).map((row) => row.batch_id);
        const { data: batchCourses } = childBatchIds.length ? await db.from('batch_courses').select('course_id').in('batch_id', childBatchIds) : { data: [] as { course_id: string }[] };
        ids = [...new Set((batchCourses ?? []).map((row) => row.course_id))];
      }
      if (!ids.length) { if (active) { setCourses([]); setSelected(null); setModules([]); setLoading(false); } return; }
      const { data, error: queryError } = await db.from('courses').select('id,slug,title,description,subject,class_level,academic_track,instructor_id,is_published').in('id', ids).order('title');
      if (active) {
        if (queryError) setError('Courses could not be loaded.');
        setCourses((data ?? []) as Course[]);
        if (data?.length) await refreshModules(data[0] as Course);
        setLoading(false);
      }
    };
    void load().catch((loadError) => { console.error(loadError); if (active) { setError('Course access could not be loaded.'); setLoading(false); } });
    return () => { active = false; };
  }, [isStudent, profile.id, profile.role, refreshModules]);
  const openPrivateMaterial = async (material: CourseMaterial) => {
    if (!supabase) return;
    setBusy(true); setError('');
    const { data, error: signedError } = await db.storage.from('lms-course-materials').createSignedUrl(material.storage_path, 300, { download: material.file_name });
    setBusy(false);
    if (signedError || !data?.signedUrl) { setError('This file is not available for your account. Ask the course staff to check its access.'); return; }
    window.location.assign(data.signedUrl);
  };
  const complete = async (module: ModuleRow) => {
    if (!supabase || !isStudent) return;
    setBusy(true); setError('');
    const { error: saveError } = await db.from('module_progress').upsert({ student_id: profile.id, module_id: module.id, is_completed: true, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'student_id,module_id' });
    setBusy(false);
    if (saveError) setError('Progress could not be saved. Confirm that you are enrolled in this course.');
    else setProgress((current) => new Set([...current, module.id]));
  };
  const publishedModules = modules.filter((module) => module.is_published);
  const completedInCourse = publishedModules.filter((module) => progress.has(module.id)).length;
  const courseProgress = publishedModules.length ? Math.round(completedInCourse / publishedModules.length * 100) : 0;
  return <><PageHeading title={isStudent ? 'My learning' : 'Course library'} text="Choose an enrolled or assigned course, then work through its published lessons."/>
    {error && <Banner>{error}</Banner>}{loading ? <Empty text="Loading course access…"/> : courses.length === 0 ? <Empty text={profile.role === Role.PARENT ? 'No courses are linked to a child account yet.' : 'No courses are assigned to this account yet. An administrator can enrol the student or staff member.'}/> : <div className="grid gap-5 xl:grid-cols-[280px_1fr]">
      <aside className={`${panel} h-fit`}><h3 className="font-semibold">Courses</h3><div className="mt-3 space-y-2">{courses.map((course) => <button key={course.id} onClick={() => void refreshModules(course)} className={`w-full rounded-md p-3 text-left ${selected?.id === course.id ? 'bg-[#29252B] text-[#F1D4AE]' : 'bg-[#0D1016] hover:bg-[#1C2029]'}`}><span className="block font-medium">{course.title}</span><span className="mt-1 block text-xs text-[#8E95A4]">{course.subject} · {course.class_level}</span></button>)}</div></aside>
      <section className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl font-semibold">{selected?.title ?? 'Lessons'}</h3><p className="mt-1 text-sm text-[#9CA3AF]">{selected?.description}</p></div>{isStudent && modules.length > 0 && <div className="min-w-36 rounded-lg border border-[#303544] bg-[#0D1016] px-3 py-2 text-right"><p className="text-lg font-bold text-[#F1D4AE]">{courseProgress}%</p><p className="text-[11px] text-[#9CA3AF]">course progress</p></div>}</div>{isStudent && modules.length > 0 && <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-[#9CA3AF]"><span>{completedInCourse} of {publishedModules.length} lessons complete</span><span>{courseProgress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#272C37]" role="progressbar" aria-label={`${selected?.title ?? 'Course'} completion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={courseProgress}><div className="h-full rounded-full bg-gradient-to-r from-[#CBA878] to-[#F0D5AC] transition-all duration-500" style={{ width: `${courseProgress}%` }}/></div></div>}{modules.length === 0 ? <Empty text="No published modules are available for this course."/> : <div className="mt-4 space-y-3">{modules.map((module) => <article key={module.id} className="rounded-lg border border-[#2B303B] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-[#DCC09A]">Lesson {module.position} · {module.content_type.replaceAll('_', ' ').toLowerCase()}</p><h4 className="mt-1 font-semibold">{module.title}</h4><p className="mt-1 text-sm text-[#9CA3AF]">{module.description}</p></div>{isStudent && <button className={progress.has(module.id) ? secondary : button} disabled={busy || progress.has(module.id)} onClick={() => void complete(module)}>{progress.has(module.id) ? '✓ Completed' : 'Mark complete'}</button>}</div>{module.content && <div className="mt-3 whitespace-pre-wrap rounded-md bg-[#0B0E13] p-3 text-sm leading-6 text-[#CDD1D9]">{module.content}</div>}{(materialsByModule[module.id] ?? []).length > 0 && <div className="mt-4 rounded-md border border-[#2A2E39] p-3"><p className="text-xs font-semibold uppercase tracking-wider text-[#DCC09A]">Course files</p><ul className="mt-2 space-y-2">{materialsByModule[module.id].map((material) => <li key={material.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{material.file_name} <span className="text-xs text-[#8E95A4]">· {material.mime_type} · {formatFileSize(Number(material.file_size))}</span></span><button className="inline-flex items-center gap-1 text-[#EBCB9D] underline" disabled={busy} onClick={() => void openPrivateMaterial(material)}><Download className="h-3.5 w-3.5"/>Download securely</button></li>)}</ul></div>}{module.media_url && <a className="mt-3 inline-block text-sm text-[#EBCB9D] underline" href={module.media_url} target="_blank" rel="noreferrer">Open course resource</a>}</article>)}</div>}</section>
    </div>}
  </>;
}

function CourseStudio({ profile }: { profile: UserProfile }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [materialsByModule, setMaterialsByModule] = useState<Record<string, CourseMaterial[]>>({});
  const [batches, setBatches] = useState<Batch[]>([]);
  const [courseBatchIds, setCourseBatchIds] = useState<Record<string, string[]>>({});
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [courseForm, setCourseForm] = useState({ title: '', subject: '', class_level: '', academic_track: '', description: '', instructor_id: profile.id });
  const [moduleForm, setModuleForm] = useState({ title: '', description: '', content: '', content_type: 'PDF_MATERIAL', duration_minutes: 15, media_url: '' });
  const [batchId, setBatchId] = useState('');
  const isAdmin = profile.role === Role.ADMIN;
  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [courseResult, batchResult, staffResult] = await Promise.all([
      isAdmin ? db.from('courses').select('id,slug,title,description,subject,class_level,academic_track,instructor_id,is_published').order('title') : db.from('courses').select('id,slug,title,description,subject,class_level,academic_track,instructor_id,is_published').eq('instructor_id', profile.id).order('title'),
      db.from('batches').select('id,name,code,branch_id,lead_teacher_id').order('name'),
      isAdmin ? db.from('profiles').select('id,email,username,phone,full_name,role,status').in('role', [Role.TEACHER, Role.ADMIN]).eq('status', 'APPROVED') : Promise.resolve({ data: [] as UserProfile[], error: null }),
    ]);
    const loadedCourses = (courseResult.data ?? []) as Course[];
    setCourses(loadedCourses); setBatches((batchResult.data ?? []) as Batch[]); setStaff((staffResult.data ?? []) as UserProfile[]);
    if (isAdmin && loadedCourses.length) {
      const { data: assignments, error: assignmentError } = await db.from('batch_courses').select('course_id,batch_id').in('course_id', loadedCourses.map((course) => course.id));
      if (assignmentError) setError('Course-to-batch assignments could not be checked.');
      else setCourseBatchIds((assignments ?? []).reduce<Record<string, string[]>>((all, row) => { (all[row.course_id] ??= []).push(row.batch_id); return all; }, {}));
    } else setCourseBatchIds({});
    setSelectedId((current) => current || loadedCourses[0]?.id || ''); setLoading(false);
    if (courseResult.error || batchResult.error || staffResult.error) setError('Some course studio data could not be loaded. Check academy access assignments.');
  }, [isAdmin, profile.id]);
  useEffect(() => { void refresh(); }, [refresh]);
  const loadCourseModules = useCallback(async (courseId: string) => {
    if (!supabase || !courseId) return;
    const { data: moduleRows, error: modulesError } = await db.from('modules').select('id,course_id,title,description,position,content_type,duration_minutes,media_url,content,is_published').eq('course_id', courseId).order('position');
    if (modulesError) { setError('Course lessons could not be loaded.'); return; }
    const loadedModules = (moduleRows ?? []) as ModuleRow[];
    setModules(loadedModules);
    if (!loadedModules.length) { setMaterialsByModule({}); return; }
    const { data: materialRows, error: materialsError } = await db.from('course_materials').select('id,module_id,file_name,storage_path,mime_type,file_size,created_at').in('module_id', loadedModules.map((module) => module.id)).order('created_at');
    if (materialsError) { setError('Course files could not be loaded.'); setMaterialsByModule({}); return; }
    setMaterialsByModule((materialRows ?? []).reduce<Record<string, CourseMaterial[]>>((all, row) => { (all[row.module_id] ??= []).push(row as CourseMaterial); return all; }, {}));
  }, []);
  useEffect(() => { if (selectedId) void loadCourseModules(selectedId); else { setModules([]); setMaterialsByModule({}); } }, [selectedId, loadCourseModules]);
  const createCourse = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError(''); setSuccess('');
    const title = courseForm.title.trim();
    const slug = `${title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;
    const { data, error: insertError } = await db.from('courses').insert({ ...courseForm, title, slug, instructor_id: isAdmin ? courseForm.instructor_id : profile.id, is_published: false }).select('id').single();
    setBusy(false);
    if (insertError) { setError('Course could not be created. Check required title, subject, class, track and instructor assignments.'); return; }
    setSuccess('Draft course created. Add lessons before publishing.'); setCourseForm({ title: '', subject: '', class_level: '', academic_track: '', description: '', instructor_id: profile.id }); await refresh(); if (data?.id) setSelectedId(data.id);
  };
  const createModule = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase || !selectedId) return;
    setBusy(true); setError(''); setSuccess('');
    const { count } = await db.from('modules').select('id', { count: 'exact', head: true }).eq('course_id', selectedId);
    const { error: insertError } = await db.from('modules').insert({ course_id: selectedId, title: moduleForm.title.trim(), description: moduleForm.description.trim(), content: moduleForm.content.trim(), duration_minutes: Number(moduleForm.duration_minutes), media_url: moduleForm.media_url.trim() || null, content_type: moduleForm.content_type, position: (count ?? 0) + 1, is_published: false });
    setBusy(false);
    if (insertError) { setError('Lesson could not be added.'); return; }
    setSuccess('Draft lesson added. Attach files and publish only after the lesson is reviewed.'); setModuleForm({ title: '', description: '', content: '', content_type: 'PDF_MATERIAL', duration_minutes: 15, media_url: '' }); await loadCourseModules(selectedId);
  };
  const toggleModulePublish = async (module: ModuleRow) => {
    if (!supabase) return;
    setBusy(true); setError(''); setSuccess('');
    const { error: updateError } = await db.from('modules').update({ is_published: !module.is_published }).eq('id', module.id);
    setBusy(false);
    if (updateError) setError('Lesson publication could not be changed.');
    else { setSuccess(module.is_published ? 'Lesson moved back to draft.' : 'Lesson published. Learners can see it when the course is published.'); await loadCourseModules(selectedId); }
  };
  const uploadMaterial = async (module: ModuleRow, file: File) => {
    if (!supabase || !selectedId) return;
    const allowedTypes = ['application/pdf', 'video/mp4', 'video/webm', 'image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) { setError('Choose a PDF, MP4/WebM video, JPEG or PNG image.'); return; }
    if (file.size < 1 || file.size > 50 * 1024 * 1024) { setError('Each file must be smaller than 50 MB.'); return; }
    setBusy(true); setError(''); setSuccess('');
    const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120) || 'course-material';
    const storagePath = `${selectedId}/${module.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await db.storage.from('lms-course-materials').upload(storagePath, file, { contentType: file.type, cacheControl: '300', upsert: false });
    if (uploadError) { setBusy(false); setError('Upload failed. Check the file type, size, network, and course access.'); return; }
    const { error: metadataError } = await db.from('course_materials').insert({ module_id: module.id, file_name: file.name.slice(0, 255), storage_path: storagePath, mime_type: file.type, file_size: file.size, uploaded_by: profile.id });
    if (metadataError) {
      await db.storage.from('lms-course-materials').remove([storagePath]);
      setBusy(false); setError('The file uploaded but its course record could not be saved; the temporary upload was removed.'); return;
    }
    setBusy(false); setSuccess(`Uploaded ${file.name}. It is stored privately with this lesson.`); await loadCourseModules(selectedId);
  };
  const openStudioMaterial = async (material: CourseMaterial) => {
    if (!supabase) return;
    setBusy(true); setError('');
    const { data, error: signedError } = await db.storage.from('lms-course-materials').createSignedUrl(material.storage_path, 300, { download: material.file_name });
    setBusy(false);
    if (signedError || !data?.signedUrl) { setError('This private file could not be opened.'); return; }
    window.location.assign(data.signedUrl);
  };
  const deleteMaterial = async (material: CourseMaterial) => {
    if (!supabase || !window.confirm(`Remove “${material.file_name}” from this lesson?`)) return;
    setBusy(true); setError(''); setSuccess('');
    const { error: removeError } = await db.storage.from('lms-course-materials').remove([material.storage_path]);
    if (removeError) { setBusy(false); setError('File could not be removed from private storage.'); return; }
    const { error: rowError } = await db.from('course_materials').delete().eq('id', material.id);
    setBusy(false);
    if (rowError) { setError('The file was removed, but its list entry could not be cleared. Refresh and retry.'); return; }
    setSuccess('Course file removed.'); await loadCourseModules(selectedId);
  };
  const togglePublish = async (course: Course) => {
    if (!supabase) return;
    if (!course.is_published) {
      if (!modules.some((module) => module.is_published)) { setError('Publish at least one reviewed lesson before releasing this course.'); return; }
      if (isAdmin && !(courseBatchIds[course.id]?.length)) { setError('Assign this course to at least one batch before releasing it to learners.'); return; }
    }
    setBusy(true); setError('');
    const { error: updateError } = await db.from('courses').update({ is_published: !course.is_published }).eq('id', course.id);
    setBusy(false);
    if (updateError) setError('Course publication could not be changed.'); else { setSuccess(course.is_published ? 'Course unpublished.' : 'Course published to assigned learners.'); await refresh(); }
  };
  const assignBatch = async () => {
    if (!supabase || !selectedId || !batchId) return;
    setBusy(true); setError('');
    const { error: assignError } = await db.from('batch_courses').upsert({ batch_id: batchId, course_id: selectedId }, { onConflict: 'batch_id,course_id' });
    setBusy(false);
    if (assignError) setError('Batch assignment failed.'); else {
      setCourseBatchIds((current) => ({ ...current, [selectedId]: [...new Set([...(current[selectedId] ?? []), batchId])] }));
      setSuccess('Course assigned to batch.');
    }
  };
  const selectedCourse = courses.find((course) => course.id === selectedId);
  const selectedHasBatch = Boolean(courseBatchIds[selectedId]?.length);
  const selectedHasPublishedLesson = modules.some((module) => module.is_published);
  const selectedReleaseReady = Boolean(selectedCourse?.is_published || (selectedHasPublishedLesson && (!isAdmin || selectedHasBatch)));
  return <><PageHeading title="Course studio" text="Prepare lessons, check release readiness, assign the right batch, and publish approved learning materials."/>
    {error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}
    <section className={`${panel} mb-5`} aria-label="Course release metrics"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#9299A8]">Course drafts</p><p className="mt-1 text-2xl font-bold">{courses.filter((course) => !course.is_published).length}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#9299A8]">Courses live</p><p className="mt-1 text-2xl font-bold">{courses.filter((course) => course.is_published).length}</p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#9299A8]">Lessons published</p><p className="mt-1 text-2xl font-bold">{modules.filter((module) => module.is_published).length}<span className="text-sm font-normal text-[#9299A8]"> / {modules.length} selected</span></p></div><div className="rounded-lg bg-[#0D1016] p-3"><p className="text-xs text-[#9299A8]">Selected course readiness</p><p className={`mt-1 text-sm font-semibold ${selectedReleaseReady ? 'text-emerald-300' : 'text-[#EBCB9D]'}`}>{selectedCourse?.is_published ? 'Live to learners' : selectedReleaseReady ? 'Ready to release' : 'Needs review'}</p></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2A2E39] p-3"><p className="text-sm text-[#A7ADBB]">{selectedCourse?.is_published ? 'Learners in assigned batches can access published lessons.' : !selectedHasPublishedLesson ? 'Publish at least one reviewed lesson to unlock course release.' : isAdmin && !selectedHasBatch ? 'Assign the course to a batch before releasing it.' : 'Release is ready. Confirm the course and lesson content before publishing.'}</p>{selectedCourse && <button className={button} disabled={busy || selectedCourse.is_published || !selectedReleaseReady} onClick={() => void togglePublish(selectedCourse)}>{selectedCourse.is_published ? 'Course is live' : 'Release to learners'} <ArrowRight className="ml-1 inline h-4 w-4"/></button>}</div></section>
    <div className="grid gap-5 xl:grid-cols-2"><section className={panel}><h3 className="text-lg font-semibold">Create a course</h3><form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void createCourse(event)}>
      <label className="space-y-1 text-sm">Course title<input className={input} required maxLength={140} value={courseForm.title} onChange={(event) => setCourseForm({ ...courseForm, title: event.target.value })}/></label>
      <label className="space-y-1 text-sm">Subject<input className={input} required maxLength={80} value={courseForm.subject} onChange={(event) => setCourseForm({ ...courseForm, subject: event.target.value })}/></label>
      <label className="space-y-1 text-sm">Class level<input className={input} required maxLength={40} value={courseForm.class_level} onChange={(event) => setCourseForm({ ...courseForm, class_level: event.target.value })}/></label>
      <label className="space-y-1 text-sm">Academic track<input className={input} required maxLength={80} value={courseForm.academic_track} onChange={(event) => setCourseForm({ ...courseForm, academic_track: event.target.value })}/></label>
      {isAdmin && <label className="space-y-1 text-sm sm:col-span-2">Instructor<select className={input} value={courseForm.instructor_id} onChange={(event) => setCourseForm({ ...courseForm, instructor_id: event.target.value })}>{staff.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name || teacher.username || teacher.email} ({teacher.role})</option>)}</select></label>}
      <label className="space-y-1 text-sm sm:col-span-2">Description<textarea className={input} rows={3} maxLength={1000} value={courseForm.description} onChange={(event) => setCourseForm({ ...courseForm, description: event.target.value })}/></label>
      <button className={`${button} sm:col-span-2`} disabled={busy || (isAdmin && staff.length === 0)}>Save course draft</button>
    </form></section>
    <section className={panel}><h3 className="text-lg font-semibold">Courses & lessons</h3>{loading ? <p className="mt-3 text-sm text-[#9CA3AF]">Loading…</p> : courses.length === 0 ? <p className="mt-3 text-sm text-[#9CA3AF]">No course drafts yet.</p> : <>
      <label className="mt-3 block space-y-1 text-sm">Select course<select className={input} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{courses.map((course) => <option key={course.id} value={course.id}>{course.title} · {course.is_published ? 'Published' : 'Draft'}</option>)}</select></label>
      {selectedCourse && <div className="mt-3 flex flex-wrap gap-2"><button className={secondary} disabled={busy || (!selectedCourse.is_published && !selectedReleaseReady)} onClick={() => void togglePublish(selectedCourse)}>{selectedCourse.is_published ? 'Unpublish' : selectedReleaseReady ? 'Publish course' : 'Complete release checklist'}</button>{isAdmin && <><select className={`${input} max-w-xs`} value={batchId} onChange={(event) => setBatchId(event.target.value)}><option value="">Choose a batch…</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} ({batch.code})</option>)}</select><button className={secondary} disabled={!batchId || busy} onClick={() => void assignBatch()}>Assign batch</button></>}</div>}
      <form className="mt-5 space-y-3 border-t border-[#2A2E39] pt-4" onSubmit={(event) => void createModule(event)}><h4 className="font-medium">Add lesson draft</h4><input className={input} required placeholder="Lesson title" value={moduleForm.title} onChange={(event) => setModuleForm({ ...moduleForm, title: event.target.value })}/><textarea className={input} rows={3} placeholder="Lesson notes or instructions (optional)" value={moduleForm.content} onChange={(event) => setModuleForm({ ...moduleForm, content: event.target.value })}/><label className="block space-y-1 text-sm">Lesson format<select className={input} value={moduleForm.content_type} onChange={(event) => setModuleForm({ ...moduleForm, content_type: event.target.value })}><option value="PDF_MATERIAL">Reading / course material</option><option value="VOD_LECTURE">Video lesson</option><option value="LIVE_CLASS">Live class reference</option></select></label><input className={input} type="url" placeholder="Trusted external video/resource URL (optional)" value={moduleForm.media_url} onChange={(event) => setModuleForm({ ...moduleForm, media_url: event.target.value })}/><div className="flex flex-wrap items-center gap-3"><label className="text-sm text-[#A7ADBB]">Duration (minutes)<input className={`${input} ml-2 w-24`} type="number" min={0} max={600} value={moduleForm.duration_minutes} onChange={(event) => setModuleForm({ ...moduleForm, duration_minutes: Number(event.target.value) })}/></label><button className={button} disabled={busy || !selectedId}>Add lesson</button></div></form>
      <div className="mt-5 border-t border-[#2A2E39] pt-4"><h4 className="font-medium">Lesson and file library</h4><p className="mt-1 text-xs leading-5 text-[#9299A8]">Files are private. Supported: PDF, MP4/WebM, JPEG and PNG; maximum 50 MB each. Learners get temporary access only when both the lesson and course are published.</p>{modules.length === 0 ? <p className="mt-3 text-sm text-[#9299A8]">Add a lesson draft to attach course files.</p> : <div className="mt-3 space-y-3">{modules.map((module) => <article key={module.id} className="rounded-lg border border-[#2A2E39] p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-wider text-[#DCC09A]">Lesson {module.position} · {module.content_type.replaceAll('_', ' ').toLowerCase()} · {module.is_published ? 'Published' : 'Draft'}</p><h5 className="mt-1 font-medium">{module.title}</h5>{module.description && <p className="mt-1 text-sm text-[#9CA3AF]">{module.description}</p>}</div><button type="button" className={secondary} disabled={busy} onClick={() => void toggleModulePublish(module)}>{module.is_published ? 'Move to draft' : 'Publish lesson'}</button></div><label className="mt-3 block text-sm text-[#B7BDCA]">Attach a course file<input className="mt-2 block w-full text-xs text-[#9CA3AF] file:mr-3 file:rounded file:border-0 file:bg-[#252A36] file:px-3 file:py-2 file:text-[#F3F4F6]" type="file" accept="application/pdf,video/mp4,video/webm,image/jpeg,image/png" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadMaterial(module, file); event.target.value = ''; }}/></label>{(materialsByModule[module.id] ?? []).length > 0 && <ul className="mt-3 space-y-2 border-t border-[#252A36] pt-3">{materialsByModule[module.id].map((material) => <li key={material.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="min-w-0 break-all">{material.file_name} <span className="text-xs text-[#8E95A4]">· {formatFileSize(Number(material.file_size))}</span></span><div className="flex gap-3"><button type="button" className="inline-flex items-center gap-1 text-xs text-[#EBCB9D] underline" disabled={busy} onClick={() => void openStudioMaterial(material)}><Download className="h-3.5 w-3.5"/>Download</button><button type="button" aria-label={`Remove ${material.file_name}`} className="inline-flex items-center gap-1 text-xs text-red-300 underline" disabled={busy} onClick={() => void deleteMaterial(material)}><Trash2 className="h-3.5 w-3.5"/>Remove</button></div></li>)}</ul>}</article>)}</div>}</div>
    </>}</section></div><p className="mt-4 text-xs text-[#808797]">Only approved content should be published. Unpublished lessons/files stay hidden from learners, and access is enforced by database and storage policies.</p>
  </>;
}

function ExamsPage({ profile }: { profile: UserProfile }) {
  const isStaff = profile.role === Role.ADMIN || profile.role === Role.TEACHER;
  const [exams, setExams] = useState<Exam[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [attempt, setAttempt] = useState<{ exam: Exam; id: string; startedAt: string; questions: { id: string; prompt: string; question_type: string; options: { label: string; value: string }[] }[]; answers: Record<string, string> } | null>(null);
  const [form, setForm] = useState({ title: '', description: '', duration_minutes: 30, scheduled_at: '', subject: '', chapter: '', questions: [{ question_type: 'MCQ_SINGLE', prompt: '', options: ['', '', '', ''], correct_index: 0, positive_marks: 4, negative_marks: 1 }], batch_id: '' });
  const [importingPdf, setImportingPdf] = useState(false);
  const [importedPdfName, setImportedPdfName] = useState('');
  const [importSummary, setImportSummary] = useState('');
  const [gradingRows, setGradingRows] = useState<{ submission_id: string; exam_id: string; student_id: string; student_name: string; status: string; mcq_score: number; descriptive_score: number; total_score: number; max_score: number }[]>([]);
  const [gradeValues, setGradeValues] = useState<Record<string, string>>({});
  const [writtenAnswers, setWrittenAnswers] = useState<Record<string, { prompt: string; answer: unknown; positive_marks: number }[]>>({});
  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [examResult, batchResult] = await Promise.all([
      db.from('exams').select('id,title,description,duration_minutes,scheduled_at,total_marks,is_published,results_released').order('scheduled_at', { ascending: true }),
      db.from('batches').select('id,name,code,branch_id,lead_teacher_id').order('name'),
    ]);
    if (examResult.error) setError('Exam list could not be loaded for this role.');
    const loadedExams = (examResult.data ?? []) as Exam[];
    setExams(loadedExams); setBatches((batchResult.data ?? []) as Batch[]);
    if (isStaff && loadedExams.length) {
      const queues = await Promise.all(loadedExams.map((exam) => db.rpc('staff_list_exam_submissions', { target_exam_id: exam.id })));
      setGradingRows(queues.flatMap((queue) => queue.error ? [] : (queue.data ?? []) as typeof gradingRows).filter((row) => row.status === 'SUBMITTED'));
    } else setGradingRows([]);
    setLoading(false);
  }, [isStaff]);
  useEffect(() => { void refresh(); }, [refresh]);
  const importQuestionPdf = async (file: File) => {
    setError(''); setSuccess(''); setImportSummary(''); setImportedPdfName('');
    setImportingPdf(true);
    try {
      const extractedText = await extractQuestionBankPdf(file);
      const importedQuestions = parseQuestionBankText(extractedText);
      if (importedQuestions.length === 0) {
        throw new Error('No numbered questions were recognized. Use a searchable PDF with numbered questions and A–F options, or enter the questions manually.');
      }
      if (importedQuestions.length > 100) {
        throw new Error(`Found ${importedQuestions.length} questions. One CBT exam supports up to 100; split the question bank into smaller PDFs and import each exam separately.`);
      }
      const fileTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 160);
      const missingAnswers = importedQuestions.filter((question) => question.question_type === 'MCQ_SINGLE' && question.correct_index < 0).length;
      const descriptiveCount = importedQuestions.filter((question) => question.question_type === 'DESCRIPTIVE').length;
      setForm((current) => ({ ...current, title: current.title || fileTitle, questions: importedQuestions }));
      setImportedPdfName(file.name);
      setImportSummary(`${importedQuestions.length} questions extracted${missingAnswers ? `; ${missingAnswers} MCQs need a correct answer selected` : ''}${descriptiveCount ? `; ${descriptiveCount} descriptive questions` : ''}. Review every prompt, option, mark, and answer before saving.`);
    } catch (importError) {
      const message = importError instanceof Error ? importError.message : 'The PDF could not be read. Try another searchable PDF.';
      setError(message);
    } finally {
      setImportingPdf(false);
    }
  };
  const availableExamBatches = batches.filter((batch) => profile.role === Role.ADMIN || batch.lead_teacher_id === profile.id);
  const createExam = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (!supabase) { setError('Secure database connection is unavailable. Refresh the page or contact the administrator.'); return; }
    if (!form.title.trim()) { setError('Enter an exam title.'); return; }
    if (form.title.trim().length > 160) { setError('Exam title must be 160 characters or fewer.'); return; }
    if (!form.batch_id) { setError(profile.role === Role.TEACHER ? 'Choose one of your assigned batches. If the batch is missing, ask the administrator to assign you as its lead teacher.' : 'Select the batch that should receive this exam.'); return; }
    if (!Number.isInteger(Number(form.duration_minutes)) || Number(form.duration_minutes) < 1 || Number(form.duration_minutes) > 300) { setError('Exam duration must be between 1 and 300 minutes.'); return; }
    if (form.questions.length < 1 || form.questions.length > 100) { setError('An exam must contain between 1 and 100 questions.'); return; }
    const questionsInput = form.questions.map((question) => {
      const correctAnswer = question.options[question.correct_index]?.trim() ?? '';
      const options = question.options.map((value, index) => ({ label: String.fromCharCode(65 + index), value: value.trim() })).filter((option) => option.value);
      return { question_type: question.question_type, prompt: question.prompt.trim(), options: question.question_type === 'DESCRIPTIVE' ? [] : options, correct_answer: question.question_type === 'DESCRIPTIVE' ? null : correctAnswer, positive_marks: Number(question.positive_marks), negative_marks: question.question_type === 'DESCRIPTIVE' ? 0 : Number(question.negative_marks), subject: form.subject.trim(), chapter: form.chapter.trim() };
    });
    const invalidIndex = questionsInput.findIndex((question) => !question.prompt || !Number.isFinite(question.positive_marks) || question.positive_marks <= 0 || !Number.isFinite(question.negative_marks) || question.negative_marks < 0 || (question.question_type === 'MCQ_SINGLE' && (question.options.length < 2 || !question.correct_answer || !question.options.some((option) => option.value === question.correct_answer))));
    if (invalidIndex >= 0) { setError(`Question ${invalidIndex + 1} needs a prompt and positive marks; multiple-choice questions also need 2–6 options and a selected correct answer.`); return; }
    setBusy(true);
    try {
      const { error: createError } = await db.rpc('create_exam_bundle', {
        exam_title: form.title.trim(), exam_description: form.description.trim(), exam_duration_minutes: Number(form.duration_minutes),
        exam_scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        target_batch_id: form.batch_id, exam_questions_input: questionsInput,
      });
      if (createError) {
        console.error('Exam draft creation failed.', createError);
        const message = createError.message.toLowerCase();
        if (createError.code === '42501' && message.includes('own active batches')) setError('Your teacher account is not assigned as lead teacher for this batch. Ask an administrator to assign you in Academy setup.');
        else if (createError.code === '42501') setError('Only an approved administrator or teacher can create an exam. Check that your account is approved.');
        else if (message.includes('active batch not found')) setError('The selected batch is inactive or unavailable. Refresh and choose an active batch.');
        else if (message.includes('correct answer')) setError('A question’s selected correct answer must exactly match one of its non-empty options. Review the marked question and try again.');
        else if (message.includes('multiple-choice question')) setError('Each multiple-choice question needs between 2 and 6 non-empty options.');
        else setError(`Exam draft could not be saved: ${createError.message}`);
        return;
      }
      setSuccess('Exam draft, assignments, and private answer keys created together. Review it, then publish from the exam list.');
      setForm({ title: '', description: '', duration_minutes: 30, scheduled_at: '', subject: '', chapter: '', questions: [{ question_type: 'MCQ_SINGLE', prompt: '', options: ['', '', '', ''], correct_index: 0, positive_marks: 4, negative_marks: 1 }], batch_id: '' });
      setImportedPdfName(''); setImportSummary(''); await refresh();
    } catch (createError) {
      console.error('Unexpected exam draft creation error.', createError);
      setError('The exam draft could not be saved because the request failed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const setExamFlag = async (exam: Exam, field: 'is_published' | 'results_released', value: boolean) => {
    if (!supabase) return;
    setBusy(true); setError('');
    const { error: updateError } = await db.from('exams').update({ [field]: value }).eq('id', exam.id);
    setBusy(false);
    if (updateError) setError('Exam status could not be updated for this account.'); else { setSuccess(field === 'is_published' ? (value ? 'Exam published to its assigned batch.' : 'Exam unpublished.') : (value ? 'Results released to eligible learners and guardians.' : 'Results hidden again.')); await refresh(); }
  };
  const startAttempt = async (exam: Exam) => {
    if (!supabase) return;
    setBusy(true); setError('');
    const { data: current, error: attemptReadError } = await db.from('exam_submissions').select('id,status,started_at').eq('exam_id', exam.id).eq('student_id', profile.id).maybeSingle();
    if (attemptReadError) { setError('Could not check your current attempt.'); setBusy(false); return; }
    if (current?.status && current.status !== 'IN_PROGRESS') { setError('You have already submitted this exam.'); setBusy(false); return; }
    let submissionId = current?.id;
    let startedAt = current?.started_at ?? new Date().toISOString();
    if (!submissionId) {
      const { data: inserted, error: insertError } = await db.from('exam_submissions').insert({ exam_id: exam.id, student_id: profile.id }).select('id,started_at').single();
      if (insertError) { setError('This exam could not be started. It may not be assigned to your active batch.'); setBusy(false); return; }
      submissionId = inserted.id; startedAt = inserted.started_at;
    }
    const { data: links, error: linkError } = await db.from('exam_questions').select('question_id').eq('exam_id', exam.id).order('position');
    if (linkError || !links?.length) { setBusy(false); setError('This exam has no available questions yet.'); return; }
    const ids = links.map((link) => link.question_id);
    const [{ data: questionRows, error: questionError }, { data: previousAnswers }] = await Promise.all([
      db.from('questions').select('id,prompt,options,question_type').in('id', ids),
      db.from('submission_answers').select('question_id,answer').eq('submission_id', submissionId),
    ]);
    if (questionError || !questionRows?.length) { setBusy(false); setError('This exam has no available questions yet.'); return; }
    const byId = new Map(questionRows.map((question) => [question.id, question]));
    const orderedQuestions = ids.map((id) => byId.get(id)).filter(Boolean) as { id: string; prompt: string; question_type: string; options: { label: string; value: string }[] }[];
    const answers: Record<string, string> = {};
    for (const answer of previousAnswers ?? []) answers[answer.question_id] = typeof answer.answer === 'string' ? answer.answer : answer.answer == null ? '' : String(answer.answer);
    setAttempt({ exam, id: submissionId, startedAt, questions: orderedQuestions, answers });
    setBusy(false);
  };
  const saveAttempt = async (submit: boolean) => {
    if (!supabase || !attempt?.questions.length) return;
    setBusy(true); setError('');
    const rows = attempt.questions.map((question) => ({ submission_id: attempt.id, question_id: question.id, answer: attempt.answers[question.id]?.trim() || null, marked_for_review: false, time_spent_seconds: 0 }));
    const { error: answerError } = await db.from('submission_answers').upsert(rows, { onConflict: 'submission_id,question_id' });
    if (answerError) { setError('Answers could not be saved.'); setBusy(false); return; }
    if (!submit) { setBusy(false); setAttempt(null); setSuccess('Your answers are saved. Reopen the exam to continue before the time limit.'); return; }
    const { error: submitError } = await db.rpc('submit_exam_submission', { target_submission_id: attempt.id });
    setBusy(false);
    if (submitError) { setError('Submission failed. The exam may have timed out or already been submitted.'); return; }
    setSuccess('Your exam has been submitted. Marks stay hidden until the academy releases results.'); setAttempt(null); await refresh();
  };
  const readResult = async (exam: Exam) => {
    if (!supabase) return;
    const { data: submission } = await db.from('exam_submissions').select('id').eq('exam_id', exam.id).eq('student_id', profile.id).maybeSingle();
    if (!submission) { setError('No submitted attempt was found.'); return; }
    const { data, error: resultError } = await db.rpc('read_exam_result', { target_submission_id: submission.id });
    if (resultError) setError('Result is not available yet.'); else setSuccess(`Result: ${data[0]?.total_score ?? 0} / ${data[0]?.max_score ?? exam.total_marks} marks.`);
  };
  const loadWrittenAnswers = async (submissionId: string) => {
    if (!supabase) return;
    const { data, error: answerError } = await db.rpc('staff_read_submission_answers', { target_submission_id: submissionId });
    if (answerError) setError('Written responses could not be loaded for this assigned exam.');
    else setWrittenAnswers({ ...writtenAnswers, [submissionId]: data ?? [] });
  };
  const gradeSubmission = async (row: (typeof gradingRows)[number]) => {
    if (!supabase) return;
    const descriptive = Number(gradeValues[row.submission_id] ?? row.descriptive_score);
    if (!Number.isFinite(descriptive) || descriptive < 0 || row.mcq_score + descriptive > row.max_score) { setError('Descriptive marks must fit within the remaining exam total.'); return; }
    setBusy(true); setError('');
    const { error: gradeError } = await db.rpc('staff_grade_submission', { target_submission_id: row.submission_id, next_mcq_score: row.mcq_score, next_descriptive_score: descriptive });
    setBusy(false);
    if (gradeError) setError('Submission could not be graded. Confirm this exam is assigned to your batch and the score is within the maximum.'); else { setSuccess(`Grading saved for ${row.student_name}. Release results when the batch has been reviewed.`); await refresh(); }
  };
  return <><PageHeading title="Exams" text={isStaff ? 'Prepare assigned-batch assessments, publish them, and release results when reviewed.' : 'Only exams assigned to your active batch appear here. Objective marking is calculated on the server.'}/>
    {error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}
    {isStaff && <details className={`${panel} mb-5`}><summary className="cursor-pointer font-semibold">Build a CBT exam</summary><p className="mt-2 text-sm text-[#9CA3AF]">Import a searchable question-bank PDF or enter questions manually. Review the parsed content, set the batch and schedule, save a draft, then publish when it is ready to conduct.</p>
      <section className="mt-4 rounded-lg border border-[#3A3E4B] bg-[#0D1016] p-4" aria-labelledby="pdf-import-title"><div className="flex items-start gap-3"><div className="rounded-lg bg-[#29252B] p-2 text-[#DCC09A]"><FileText className="h-5 w-5"/></div><div><h3 id="pdf-import-title" className="font-semibold">Import a question bank PDF</h3><p className="mt-1 text-sm leading-5 text-[#9CA3AF]">We’ll extract numbered questions and A–F choices into the CBT editor. The original PDF is processed in this browser and is not uploaded or stored.</p></div></div><label className="mt-4 block text-sm font-medium">Choose a searchable PDF<input className="mt-2 block w-full text-xs text-[#9CA3AF] file:mr-3 file:rounded-md file:border-0 file:bg-[#29252B] file:px-3 file:py-2 file:font-medium file:text-[#F3F4F6]" type="file" accept="application/pdf,.pdf" disabled={importingPdf || busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importQuestionPdf(file); event.target.value = ''; }}/></label><p className="mt-2 text-xs leading-5 text-[#858D9D]">PDF only, maximum 25 MB and 300 pages. Scanned/image-only PDFs need OCR and are not supported yet. Import creates editable draft questions; it never publishes an exam automatically.</p>{importingPdf && <p role="status" className="mt-3 text-sm text-[#DCC09A]">Reading PDF and extracting questions…</p>}{importSummary && <div className="mt-3"><Banner success>{importedPdfName}: {importSummary}</Banner></div>}</section>
      {availableExamBatches.length === 0 && <div className="mt-4"><Banner>{profile.role === Role.TEACHER ? 'No active batch is assigned to you as lead teacher. Ask an administrator to assign you to a batch in Academy setup before creating an exam.' : 'There are no active batches available. Create a branch and batch in Academy setup first.'}</Banner></div>}
      <form noValidate onSubmit={(event) => void createExam(event)} className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2"><input className={input} required maxLength={160} placeholder="Exam title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}/><select className={input} required value={form.batch_id} onChange={(event) => setForm({ ...form, batch_id: event.target.value })}><option value="">Choose assigned batch…</option>{availableExamBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} ({batch.code})</option>)}</select>
      <input className={input} placeholder="Subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}/><input className={input} placeholder="Chapter (optional)" value={form.chapter} onChange={(event) => setForm({ ...form, chapter: event.target.value })}/><input className={input} type="number" min={1} max={300} required aria-label="Duration in minutes" value={form.duration_minutes} onChange={(event) => setForm({ ...form, duration_minutes: Number(event.target.value) })}/><input className={input} type="datetime-local" aria-label="Exam schedule" value={form.scheduled_at} onChange={(event) => setForm({ ...form, scheduled_at: event.target.value })}/></div>
      {form.questions.map((question, questionIndex) => <fieldset key={questionIndex} className="rounded-lg border border-[#2A2E39] p-4"><legend className="px-2 text-sm font-semibold">Question {questionIndex + 1}</legend><div className="grid gap-3 sm:grid-cols-2"><select className={input} value={question.question_type} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, index) => index === questionIndex ? { ...item, question_type: event.target.value } : item) })}><option value="MCQ_SINGLE">Multiple choice</option><option value="DESCRIPTIVE">Descriptive answer</option></select><label className="space-y-1 text-sm">Marks<input className={input} type="number" min={0.5} step={0.5} value={question.positive_marks} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, index) => index === questionIndex ? { ...item, positive_marks: Number(event.target.value) } : item) })}/></label><textarea className={`${input} sm:col-span-2`} required placeholder="Question prompt" value={question.prompt} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, index) => index === questionIndex ? { ...item, prompt: event.target.value } : item) })}/>
      {question.question_type === 'MCQ_SINGLE' && <>{question.options.map((option, index) => <input key={index} className={input} placeholder={`Option ${String.fromCharCode(65 + index)}`} value={option} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, questionIndex2) => questionIndex2 === questionIndex ? { ...item, options: item.options.map((value, optionIndex) => optionIndex === index ? event.target.value : value) } : item) })}/>)}<label className="space-y-1 text-sm">Correct option<select className={input} value={question.correct_index} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, index) => index === questionIndex ? { ...item, correct_index: Number(event.target.value) } : item) })}><option value={-1}>Select correct answer…</option>{question.options.map((option, index) => <option key={index} value={index} disabled={!option.trim()}>{String.fromCharCode(65 + index)}{option.trim() ? ` · ${option}` : ' · empty'}</option>)}</select></label><label className="space-y-1 text-sm">Wrong-answer penalty<input className={input} type="number" min={0} step={0.25} value={question.negative_marks} onChange={(event) => setForm({ ...form, questions: form.questions.map((item, index) => index === questionIndex ? { ...item, negative_marks: Number(event.target.value) } : item) })}/></label></>}
      </div>{form.questions.length > 1 && <button type="button" className="mt-3 text-xs text-red-300 underline" onClick={() => setForm({ ...form, questions: form.questions.filter((_, index) => index !== questionIndex) })}>Remove question</button>}</fieldset>)}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => setForm({ ...form, questions: [...form.questions, { question_type: 'MCQ_SINGLE', prompt: '', options: ['', '', '', ''], correct_index: 0, positive_marks: 4, negative_marks: 1 }] })}>Add question</button><button className={button} disabled={busy || importingPdf}>{busy ? 'Saving draft…' : 'Save exam draft'}</button></div>
      <textarea className={input} rows={2} placeholder="Instructions (optional)" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })}/>
    </form></details>}
    {loading ? <Empty text="Loading exams…"/> : exams.length === 0 ? <Empty text="No exams are assigned or available yet."/> : <div className="grid gap-3">{exams.map((exam) => <article key={exam.id} className={`${panel} flex flex-wrap items-center justify-between gap-4`}><div><h3 className="font-semibold">{exam.title}</h3><p className="mt-1 text-sm text-[#9CA3AF]">{exam.description || 'Assessment'} · {exam.duration_minutes} min · {exam.total_marks} marks</p><p className="mt-1 text-xs text-[#8A91A0]">{exam.scheduled_at ? new Date(exam.scheduled_at).toLocaleString() : 'Date to be announced'} · {exam.is_published ? 'Published' : 'Draft'}{exam.results_released ? ' · Results released' : ''}</p></div><div className="flex flex-wrap gap-2">{isStaff ? <><button className={secondary} disabled={busy || exam.is_published} onClick={() => void setExamFlag(exam, 'is_published', true)}>Publish</button><button className={secondary} disabled={busy || !exam.is_published} onClick={() => void setExamFlag(exam, 'results_released', !exam.results_released)}>{exam.results_released ? 'Hide results' : 'Release results'}</button></> : exam.is_published && <>{exam.results_released && <button className={secondary} onClick={() => void readResult(exam)}>View result</button>}<button className={button} disabled={busy} onClick={() => void startAttempt(exam)}>Start / resume</button></>}</div></article>)}</div>}
    {isStaff && <section className={`${panel} mt-5`}><h3 className="text-lg font-semibold">Descriptive grading queue</h3><p className="mt-1 text-sm text-[#9CA3AF]">Objective marks are locked by the database. Enter only the reviewed descriptive marks.</p>{gradingRows.length === 0 ? <p className="mt-3 text-sm text-[#9CA3AF]">No submitted descriptive answers are waiting for grading.</p> : <div className="mt-4 space-y-3">{gradingRows.map((row) => <div key={row.submission_id} className="rounded-md border border-[#2A2E39] p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{row.student_name}</p><p className="text-xs text-[#9299A8]">{exams.find((exam) => exam.id === row.exam_id)?.title} · objective {row.mcq_score}/{row.max_score}</p></div><div className="flex flex-wrap items-center gap-2"><button className={secondary} onClick={() => void loadWrittenAnswers(row.submission_id)}>View written answers</button><label className="text-xs text-[#9CA3AF]">Descriptive marks<input className={`${input} ml-2 w-28`} type="number" min={0} step={0.25} max={Math.max(0, Number(row.max_score) - Number(row.mcq_score))} value={gradeValues[row.submission_id] ?? String(row.descriptive_score)} onChange={(event) => setGradeValues({ ...gradeValues, [row.submission_id]: event.target.value })}/></label><button className={secondary} disabled={busy} onClick={() => void gradeSubmission(row)}>Save grade</button></div></div>{writtenAnswers[row.submission_id]?.length ? <div className="mt-3 space-y-3">{writtenAnswers[row.submission_id].map((answer, index) => <div key={index} className="rounded bg-[#11141B] p-3"><p className="text-sm font-medium">{answer.prompt} · {answer.positive_marks} marks</p><p className="mt-2 whitespace-pre-wrap text-sm text-[#C4C8D0]">{typeof answer.answer === 'string' ? answer.answer : JSON.stringify(answer.answer ?? 'No response')}</p></div>)}</div> : writtenAnswers[row.submission_id] ? <p className="mt-3 text-sm text-[#9CA3AF]">No descriptive questions in this exam.</p> : null}</div>)}</div>}</section>}
    {attempt && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4"><section className={`${panel} mx-auto my-8 w-full max-w-3xl`}><p className="text-xs uppercase tracking-widest text-[#DCC09A]">{attempt.exam.title}</p><p className="mt-1 text-xs text-[#9CA3AF]">Time limit: {attempt.exam.duration_minutes} minutes. The server enforces the deadline.</p><div className="mt-4 space-y-4">{attempt.questions.map((question, index) => <article key={question.id} className="rounded-lg border border-[#2A2E39] p-4"><p className="text-xs text-[#DCC09A]">Question {index + 1} · {question.question_type === 'DESCRIPTIVE' ? 'Written response' : 'Multiple choice'}</p><h3 className="mt-2 font-semibold">{question.prompt}</h3>{question.question_type === 'DESCRIPTIVE' ? <textarea className={`${input} mt-3`} rows={5} value={attempt.answers[question.id] ?? ''} onChange={(event) => setAttempt({ ...attempt, answers: { ...attempt.answers, [question.id]: event.target.value } })} placeholder="Write your response"/> : <div className="mt-3 space-y-2">{question.options?.map((option) => <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 ${attempt.answers[question.id] === option.value ? 'border-[#DCC09A] bg-[#29252B]' : 'border-[#2B303B]'}`}><input type="radio" name={`answer-${question.id}`} checked={attempt.answers[question.id] === option.value} onChange={() => setAttempt({ ...attempt, answers: { ...attempt.answers, [question.id]: option.value } })}/><span>{option.label}. {option.value}</span></label>)}</div>}</article>)}</div><div className="mt-5 flex justify-end gap-2"><button className={secondary} disabled={busy} onClick={() => void saveAttempt(false)}>Save and close</button><button className={button} disabled={busy} onClick={() => void saveAttempt(true)}>{busy ? 'Submitting…' : 'Submit exam'}</button></div></section></div>}
  </>;
}

function SchedulePage({ profile }: { profile: UserProfile }) {
  const isStaff = profile.role === Role.ADMIN || profile.role === Role.TEACHER;
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [form, setForm] = useState({ batch_id: '', title: '', subject: '', starts_at: '', ends_at: '', meeting_url: '' });
  const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    if (!supabase) return;
    const [classesResult, batchesResult] = await Promise.all([
      db.from('live_classes').select('id,batch_id,title,subject,starts_at,ends_at,meeting_url').order('starts_at'),
      db.from('batches').select('id,name,code,branch_id,lead_teacher_id').order('name'),
    ]);
    if (classesResult.error) setError('Schedule could not be loaded.'); setClasses((classesResult.data ?? []) as LiveClass[]); setBatches((batchesResult.data ?? []) as Batch[]);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const schedule = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError('');
    const { error: saveError } = await db.from('live_classes').insert({ batch_id: form.batch_id, teacher_id: profile.id, title: form.title.trim(), subject: form.subject.trim(), starts_at: new Date(form.starts_at).toISOString(), ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null, meeting_url: form.meeting_url.trim() || null });
    setBusy(false);
    if (saveError) setError('Class could not be scheduled. Teachers may schedule only their assigned batches.'); else { setSuccess('Class scheduled for the selected batch.'); setForm({ batch_id: '', title: '', subject: '', starts_at: '', ends_at: '', meeting_url: '' }); await refresh(); }
  };
  return <><PageHeading title="Class schedule" text="See authorized live classes. Meeting links appear only to permitted staff, enrolled learners, and linked guardians."/>{error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}
    {isStaff && <details className={`${panel} mb-5`}><summary className="cursor-pointer font-semibold">Schedule a live class</summary><form onSubmit={(event) => void schedule(event)} className="mt-4 grid gap-3 sm:grid-cols-2"><select className={input} required value={form.batch_id} onChange={(event) => setForm({ ...form, batch_id: event.target.value })}><option value="">Select assigned batch…</option>{batches.filter((batch) => profile.role === Role.ADMIN || batch.lead_teacher_id === profile.id).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select><input className={input} required placeholder="Class title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}/><input className={input} required placeholder="Subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}/><input className={input} type="datetime-local" required value={form.starts_at} onChange={(event) => setForm({ ...form, starts_at: event.target.value })}/><input className={input} type="datetime-local" value={form.ends_at} onChange={(event) => setForm({ ...form, ends_at: event.target.value })}/><input className={`${input} sm:col-span-2`} type="url" placeholder="Meeting URL (private to authorized class members)" value={form.meeting_url} onChange={(event) => setForm({ ...form, meeting_url: event.target.value })}/><button className={`${button} sm:col-span-2`} disabled={busy}>Save class</button></form></details>}
    {classes.length === 0 ? <Empty text="No authorized classes are scheduled."/> : <div className="grid gap-3">{classes.map((item) => <article key={item.id} className={panel}><p className="text-xs uppercase tracking-widest text-[#DCC09A]">{item.subject}</p><h3 className="mt-1 font-semibold">{item.title}</h3><p className="mt-2 text-sm text-[#9CA3AF]">{new Date(item.starts_at).toLocaleString()}{item.ends_at ? ` – ${new Date(item.ends_at).toLocaleTimeString()}` : ''}</p>{item.meeting_url && <a className="mt-3 inline-block text-sm text-[#EBCB9D] underline" href={item.meeting_url} target="_blank" rel="noreferrer">Join class</a>}</article>)}</div>}
  </>;
}

function AttendancePage({ profile, onAdmin }: { profile: UserProfile; onAdmin: () => void }) {
  const canMark = profile.role === Role.ADMIN || profile.role === Role.TEACHER;
  const [batches, setBatches] = useState<Batch[]>([]); const [batchId, setBatchId] = useState('');
  const [sessions, setSessions] = useState<AttendanceSession[]>([]); const [sessionId, setSessionId] = useState('');
  const [roster, setRoster] = useState<{ student_id: string; email: string; full_name: string }[]>([]);
  const [children, setChildren] = useState<{ student_id: string; full_name: string | null }[]>([]);
  const [records, setRecords] = useState<Record<string, AttendanceRecord>>({});
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [topic, setTopic] = useState('');
  const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const refreshSessions = useCallback(async (targetBatch: string) => {
    if (!supabase || !targetBatch) return;
    const { data, error: queryError } = await db.from('attendance_sessions').select('id,batch_id,session_date,topic').eq('batch_id', targetBatch).order('session_date', { ascending: false });
    if (queryError) setError('Attendance sessions are not available for this account.');
    setSessions((data ?? []) as AttendanceSession[]);
    setSessionId((current) => current || data?.[0]?.id || '');
  }, []);
  const refreshSessionRecords = useCallback(async (id: string, targetBatch: string) => {
    if (!supabase || !id) return;
    setError('');
    if (canMark) {
      const { data: students, error: rosterError } = await db.rpc('list_batch_students', { target_batch_id: targetBatch });
      if (rosterError) { setError('Only a batch administrator or assigned teacher can load a marking roster.'); return; }
      setRoster((students ?? []) as typeof roster);
    }
    const { data, error: recordError } = await db.from('attendance_records').select('id,session_id,student_id,status,note,marked_by').eq('session_id', id);
    if (recordError) { setError('Attendance records are not available.'); return; }
    const next: Record<string, AttendanceRecord> = {};
    for (const record of data ?? []) next[record.student_id] = record as AttendanceRecord;
    setRecords(next);
  }, [canMark]);
  useEffect(() => {
    if (!supabase) return;
    const loadBatches = async () => {
      let data: Batch[] = [];
      if (profile.role === Role.ADMIN) {
        const result = await db.from('batches').select('id,name,code,branch_id,lead_teacher_id').order('name'); data = (result.data ?? []) as Batch[];
      } else if (profile.role === Role.TEACHER) {
        const result = await db.from('batches').select('id,name,code,branch_id,lead_teacher_id').eq('lead_teacher_id', profile.id); data = (result.data ?? []) as Batch[];
      } else if (profile.role === Role.STUDENT) {
        const { data: enrollments } = await db.from('batch_enrollments').select('batch_id').eq('student_id', profile.id).eq('is_active', true);
        const ids = (enrollments ?? []).map((row) => row.batch_id);
        const result = ids.length ? await db.from('batches').select('id,name,code,branch_id,lead_teacher_id').in('id', ids) : { data: [] as Batch[] }; data = (result.data ?? []) as Batch[];
      } else {
        const { data: linkedChildren } = await db.rpc('list_guardian_children');
        setChildren((linkedChildren ?? []) as { student_id: string; full_name: string | null }[]);
        const { data: links } = await db.from('parent_student_links').select('student_id').eq('parent_id', profile.id).eq('is_active', true);
        const ids = (links ?? []).map((row) => row.student_id);
        const { data: enrollments } = ids.length ? await db.from('batch_enrollments').select('batch_id').in('student_id', ids).eq('is_active', true) : { data: [] as { batch_id: string }[] };
        const batchIds = (enrollments ?? []).map((row) => row.batch_id); const result = batchIds.length ? await db.from('batches').select('id,name,code,branch_id,lead_teacher_id').in('id', batchIds) : { data: [] as Batch[] }; data = (result.data ?? []) as Batch[];
      }
      setBatches(data); if (data[0]) { setBatchId(data[0].id); await refreshSessions(data[0].id); }
    };
    void loadBatches();
  }, [profile.id, profile.role, refreshSessions]);
  useEffect(() => { if (sessionId && batchId) void refreshSessionRecords(sessionId, batchId); }, [sessionId, batchId, refreshSessionRecords]);
  const createSession = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase || !batchId) return;
    setBusy(true); setError('');
    const { data, error: insertError } = await db.from('attendance_sessions').insert({ batch_id: batchId, created_by: profile.id, session_date: date, topic: topic.trim() }).select('id').single();
    setBusy(false);
    if (insertError) { setError('Session could not be created. Check that this is an assigned batch and there is no duplicate session.'); return; }
    setTopic(''); await refreshSessions(batchId); setSessionId(data.id); setSuccess('Attendance session created. Mark each active student below.');
  };
  const saveAttendance = async () => {
    if (!supabase || !sessionId || !canMark) return;
    const missing = roster.filter((student) => !records[student.student_id]?.status);
    if (missing.length) { setError(`Please mark all ${missing.length} remaining student(s) before saving.`); return; }
    setBusy(true); setError('');
    const rows = roster.map((student) => ({ session_id: sessionId, student_id: student.student_id, status: records[student.student_id].status, note: records[student.student_id].note || '', marked_by: profile.id }));
    const { error: saveError } = await db.from('attendance_records').upsert(rows, { onConflict: 'session_id,student_id' });
    setBusy(false);
    if (saveError) setError('Attendance could not be saved. Confirm roster membership and teacher assignment.'); else setSuccess('Attendance saved securely.');
  };
  return <><PageHeading title="Attendance" text={canMark ? 'Create a class session and mark each active learner.' : 'Attendance is visible only for your own active enrolments or linked children.'}/>{error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}
    {batches.length === 0 ? <Empty text="No batch is linked to this account yet."/> : <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
      <section className={panel}><label className="block space-y-1 text-sm">Batch<select className={input} value={batchId} onChange={(event) => { setBatchId(event.target.value); setSessionId(''); setSessions([]); void refreshSessions(event.target.value); }}><option value="">Choose batch</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
        {canMark && <form className="mt-5 space-y-3 border-t border-[#2A2E39] pt-4" onSubmit={(event) => void createSession(event)}><h3 className="font-semibold">New attendance session</h3><label className="block space-y-1 text-sm">Date<input className={input} type="date" required value={date} onChange={(event) => setDate(event.target.value)}/></label><label className="block space-y-1 text-sm">Topic<input className={input} placeholder="e.g. Biology · Cell structure" value={topic} onChange={(event) => setTopic(event.target.value)}/></label><button className={`${button} w-full`} disabled={busy}>Create session</button></form>}
        <div className="mt-5 border-t border-[#2A2E39] pt-4"><h3 className="font-semibold">Sessions</h3>{sessions.length === 0 ? <p className="mt-2 text-sm text-[#9CA3AF]">No attendance taken yet.</p> : <div className="mt-2 space-y-2">{sessions.map((session) => <button key={session.id} onClick={() => setSessionId(session.id)} className={`w-full rounded-md p-3 text-left text-sm ${session.id === sessionId ? 'bg-[#29252B] text-[#F1D4AE]' : 'bg-[#0D1016]'}`}><span className="block">{session.session_date}</span><span className="text-xs text-[#9299A8]">{session.topic || 'Class session'}</span></button>)}</div>}</div>
      </section>
      <section className={panel}><h3 className="font-semibold">{canMark ? 'Mark the roster' : 'Attendance history'}</h3>{!sessionId ? <p className="mt-3 text-sm text-[#9CA3AF]">Select or create a session. Students must also be actively enrolled in the selected batch; assigning a branch to the student account alone does not add them to the attendance roster.</p> : canMark ? roster.length === 0 ? <div className="mt-3 rounded-md border border-amber-800/70 bg-amber-950/20 p-3"><p className="text-sm text-amber-100">No active students are enrolled in this batch. In Manage accounts, choose this batch for each approved student and click Enrol.</p>{profile.role === Role.ADMIN && <button type="button" className="mt-3 rounded-md border border-[#DCC09A] px-3 py-2 text-sm text-[#DCC09A]" onClick={onAdmin}>Manage accounts and enrol students</button>}</div> : <><div className="mt-3 space-y-2">{roster.map((student) => <div key={student.student_id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#2A2E39] p-3"><span><strong className="block text-sm">{student.full_name || 'Student'}</strong><span className="text-xs text-[#9299A8]">Login: {student.email}</span></span><select className={`${input} max-w-40`} value={records[student.student_id]?.status ?? ''} onChange={(event) => setRecords({ ...records, [student.student_id]: { session_id: sessionId, student_id: student.student_id, status: event.target.value, note: records[student.student_id]?.note ?? '' } })}><option value="">Mark attendance</option>{['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'].map((status) => <option key={status} value={status}>{status}</option>)}</select></div>)}</div><button className={`${button} mt-4`} disabled={busy} onClick={() => void saveAttendance()}>{busy ? 'Saving…' : 'Save attendance'}</button></> : Object.values(records).length ? <div className="mt-3 space-y-2">{Object.values(records).map((record) => <div key={record.id} className="flex justify-between rounded-md border border-[#2A2E39] p-3 text-sm"><span>{profile.role === Role.PARENT ? `${children.find((child) => child.student_id === record.student_id)?.full_name || 'Linked learner'} · ` : ''}{record.status}</span><span className="text-[#9CA3AF]">{record.note || 'Recorded'}</span></div>)}</div> : <p className="mt-3 text-sm text-[#9CA3AF]">No records for this session.</p>}</section>
    </div>}
  </>;
}

function AnnouncementsPage({ profile }: { profile: UserProfile }) {
  const staff = profile.role === Role.ADMIN || profile.role === Role.TEACHER;
  const [rows, setRows] = useState<{ id: string; title: string; message: string; published_at: string | null; created_at: string }[]>([]);
  const [form, setForm] = useState({ title: '', message: '', published: true }); const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => { if (!supabase) return; const { data, error: queryError } = await db.from('announcements').select('id,title,message,published_at,created_at').order('published_at', { ascending: false }); if (queryError) setError('Announcements could not be loaded.'); setRows(data ?? []); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const post = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase) return; setBusy(true); setError(''); const { error: insertError } = await db.from('announcements').insert({ author_id: profile.id, title: form.title.trim(), message: form.message.trim(), branch_id: profile.role === Role.TEACHER ? profile.branch_id : null, role_audience: null, published_at: form.published ? new Date().toISOString() : null }); setBusy(false); if (insertError) setError('Only an administrator or a teacher assigned to this branch can post a notice.'); else { setSuccess('Notice saved.'); setForm({ title: '', message: '', published: true }); await refresh(); } };
  return <><PageHeading title="Notices" text="Academy messages are filtered by published status, branch, and role in the database."/>{error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}{staff && <details className={`${panel} mb-5`}><summary className="cursor-pointer font-semibold">Write an announcement</summary><form onSubmit={(event) => void post(event)} className="mt-4 space-y-3"><input className={input} required maxLength={160} placeholder="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}/><textarea className={input} required rows={4} maxLength={4000} placeholder="Message" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })}/>Publish now</label><button className={button} disabled={busy}>Save notice</button></form></details>}{rows.length === 0 ? <Empty text="No published notices for this account."/> : <div className="space-y-3">{rows.map((row) => <article className={panel} key={row.id}><p className="text-xs text-[#DCC09A]">{row.published_at ? new Date(row.published_at).toLocaleString() : 'Draft'}</p><h3 className="mt-1 text-lg font-semibold">{row.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#B5BAC5]">{row.message}</p></article>)}</div>}</>;
}

function AcademySetup({ profile }: { profile: UserProfile }) {
  const [branches, setBranches] = useState<{ id: string; code: string; name: string; city: string; address: string; is_active: boolean }[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]); const [teachers, setTeachers] = useState<UserProfile[]>([]);
  const [branchForm, setBranchForm] = useState({ code: '', name: '', city: '', address: '' });
  const [batchForm, setBatchForm] = useState({ code: '', name: '', branch_id: '', academic_track: '', class_level: '', academic_year: '', lead_teacher_id: '' });
  const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => { if (!supabase) return; const [b, ba, t] = await Promise.all([db.from('branches').select('id,code,name,city,address,is_active').order('name'), db.from('batches').select('id,name,code,branch_id,lead_teacher_id').order('name'), db.from('profiles').select('id,email,username,phone,full_name,role,status').eq('role', Role.TEACHER).eq('status', 'APPROVED')]); setBranches((b.data ?? []) as typeof branches); setBatches((ba.data ?? []) as Batch[]); setTeachers((t.data ?? []) as UserProfile[]); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const createBranch = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError('');
    const { error: saveError } = await db.from('branches').insert({ code: branchForm.code.trim().toUpperCase(), name: branchForm.name.trim(), city: branchForm.city.trim(), address: branchForm.address.trim() });
    setBusy(false);
    if (saveError) {
      console.error('Branch creation failed.', saveError);
      setError(saveError.code === '23505'
        ? 'That branch code is already in use. Choose a different code.'
        : saveError.code === '23514'
          ? 'Use 2–24 letters, numbers, hyphens, or underscores for the branch code.'
          : saveError.code === '42501'
            ? 'Branch creation requires an approved administrator account. Sign in as the academy administrator and try again.'
            : 'Branch could not be created. Check the required details and try again.');
    } else {
      setSuccess('Branch added.'); setBranchForm({ code: '', name: '', city: '', address: '' }); await refresh();
    }
  };
  const createBatch = async (event: React.FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError('');
    const { error: saveError } = await db.from('batches').insert({ ...batchForm, code: batchForm.code.trim().toUpperCase(), name: batchForm.name.trim(), lead_teacher_id: batchForm.lead_teacher_id || null, schedule_summary: '' });
    setBusy(false);
    if (saveError) {
      console.error('Batch creation failed.', saveError);
      setError(saveError.code === '23505'
        ? 'That batch code is already in use. Choose a different code.'
        : saveError.code === '23503'
          ? 'The selected branch or teacher is no longer available. Refresh the page and try again.'
          : saveError.code === '42501'
            ? 'Only an approved administrator can create batches. Sign in as the academy administrator and try again.'
            : 'Batch could not be created. Check the required details and try again.');
    } else {
      setSuccess('Batch created. Assign students and courses from Admin access and Course studio.');
      setBatchForm({ code: '', name: '', branch_id: '', academic_track: '', class_level: '', academic_year: '', lead_teacher_id: '' }); await refresh();
    }
  };
  return <><PageHeading title="Academy setup" text={`Manage the live branch and batch catalog. Changes are limited to the approved administrator (${profile.email}).`}/>{error && <div className="mb-4"><Banner>{error}</Banner></div>}{success && <div className="mb-4"><Banner success>{success}</Banner></div>}<div className="grid gap-5 xl:grid-cols-2"><section className={panel}><h3 className="font-semibold">Add branch</h3><form onSubmit={(event) => void createBranch(event)} className="mt-4 grid gap-3 sm:grid-cols-2"><input className={input} required minLength={2} maxLength={24} pattern="[A-Za-z0-9_-]{2,24}" title="Use 2–24 letters, numbers, hyphens, or underscores." placeholder="Short code (e.g. CHE-01)" value={branchForm.code} onChange={(event) => setBranchForm({ ...branchForm, code: event.target.value })}/><input className={input} required placeholder="Branch name" value={branchForm.name} onChange={(event) => setBranchForm({ ...branchForm, name: event.target.value })}/><input className={input} required placeholder="City" value={branchForm.city} onChange={(event) => setBranchForm({ ...branchForm, city: event.target.value })}/><input className={input} placeholder="Address" value={branchForm.address} onChange={(event) => setBranchForm({ ...branchForm, address: event.target.value })}/><button className={`${button} sm:col-span-2`} disabled={busy}>Add branch</button></form><ul className="mt-4 space-y-2 text-sm">{branches.map((branch) => <li key={branch.id} className="rounded-md bg-[#0D1016] p-3"><strong>{branch.name}</strong><span className="ml-2 text-xs text-[#9299A8]">{branch.code} · {branch.city}</span></li>)}</ul></section>
    <section className={panel}><h3 className="font-semibold">Create batch</h3><form onSubmit={(event) => void createBatch(event)} className="mt-4 grid gap-3 sm:grid-cols-2"><input className={input} required maxLength={24} placeholder="Batch code" value={batchForm.code} onChange={(event) => setBatchForm({ ...batchForm, code: event.target.value })}/><input className={input} required placeholder="Batch name" value={batchForm.name} onChange={(event) => setBatchForm({ ...batchForm, name: event.target.value })}/><select className={input} required value={batchForm.branch_id} onChange={(event) => setBatchForm({ ...batchForm, branch_id: event.target.value })}><option value="">Select branch</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><select className={input} value={batchForm.lead_teacher_id} onChange={(event) => setBatchForm({ ...batchForm, lead_teacher_id: event.target.value })}><option value="">Assign teacher later</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name || teacher.username || teacher.email}</option>)}</select><input className={input} required placeholder="Academic track" value={batchForm.academic_track} onChange={(event) => setBatchForm({ ...batchForm, academic_track: event.target.value })}/><input className={input} required placeholder="Class level" value={batchForm.class_level} onChange={(event) => setBatchForm({ ...batchForm, class_level: event.target.value })}/><input className={`${input} sm:col-span-2`} required placeholder="Academic year (e.g. 2026–27)" value={batchForm.academic_year} onChange={(event) => setBatchForm({ ...batchForm, academic_year: event.target.value })}/><button className={`${button} sm:col-span-2`} disabled={busy || branches.length === 0}>Create batch</button></form><ul className="mt-4 space-y-2 text-sm">{batches.map((batch) => <li key={batch.id} className="rounded-md bg-[#0D1016] p-3">{batch.name}<span className="ml-2 text-xs text-[#9299A8]">{batch.code}</span></li>)}</ul></section></div></>;
}
