/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense } from 'react';
import ProductionApp from './ProductionApp';
import { isLiveBackendConfigured } from './lib/supabase';
import { LmsProvider, useLms } from './context/LmsContext';
import { MockGlobalProvider } from './context/MockGlobalContext';
const RootRedirectPage = lazy(() => import('./app/page').then((module) => ({ default: module.RootRedirectPage })));
const LoginPage = lazy(() => import('./app/login/page').then((module) => ({ default: module.LoginPage })));
const DashboardLayout = lazy(() => import('./app/dashboard/layout').then((module) => ({ default: module.DashboardLayout })));
const DashboardPage = lazy(() => import('./app/dashboard/page').then((module) => ({ default: module.DashboardPage })));

// Student Isolated Route Pages
const StudentDashboardPage = lazy(() => import('./app/dashboard/student/page').then((module) => ({ default: module.StudentDashboardPage })));
const StudentCoursesPage = lazy(() => import('./app/dashboard/student/courses/page').then((module) => ({ default: module.StudentCoursesPage })));
const StudentExamsPage = lazy(() => import('./app/dashboard/student/exams/page').then((module) => ({ default: module.StudentExamsPage })));

// Teacher Isolated Route Pages
const TeacherDashboardPage = lazy(() => import('./app/dashboard/teacher/page').then((module) => ({ default: module.TeacherDashboardPage })));
const TeacherBatchPerformancePage = lazy(() => import('./app/dashboard/teacher/performance/page').then((module) => ({ default: module.TeacherBatchPerformancePage })));
const TeacherEvaluationsPage = lazy(() => import('./app/dashboard/teacher/evaluations/page').then((module) => ({ default: module.TeacherEvaluationsPage })));
const TeacherExamsPage = lazy(() => import('./app/dashboard/teacher/exams/page').then((module) => ({ default: module.TeacherExamsPage })));
const TeacherAttendancePage = lazy(() => import('./app/dashboard/teacher/attendance/page').then((module) => ({ default: module.TeacherAttendancePage })));
const TeacherContentPage = lazy(() => import('./app/dashboard/teacher/content/page').then((module) => ({ default: module.TeacherContentPage })));

// Admin Isolated Route Pages
const AdminDashboardPage = lazy(() => import('./app/dashboard/admin/page').then((module) => ({ default: module.AdminDashboardPage })));
const AdminUsersPage = lazy(() => import('./app/dashboard/admin/users/page').then((module) => ({ default: module.AdminUsersPage })));
const AdminBatchesPage = lazy(() => import('./app/dashboard/admin/batches/page').then((module) => ({ default: module.AdminBatchesPage })));
const AdminFinancePage = lazy(() => import('./app/dashboard/admin/finance/page').then((module) => ({ default: module.AdminFinancePage })));

// Parent Isolated Route Pages
const ParentOverviewPage = lazy(() => import('./app/dashboard/parent/overview/page').then((module) => ({ default: module.ParentOverviewPage })));
const ParentAttendancePage = lazy(() => import('./app/dashboard/parent/attendance/page').then((module) => ({ default: module.ParentAttendancePage })));
const ParentFeesPage = lazy(() => import('./app/dashboard/parent/fees/page').then((module) => ({ default: module.ParentFeesPage })));

// Classroom & CBT Exam Interfaces
const CourseOverviewPage = lazy(() => import('./app/course/[slug]/page').then((module) => ({ default: module.CourseOverviewPage })));
const ClassroomPage = lazy(() => import('./app/learn/[courseId]/[moduleId]/page').then((module) => ({ default: module.ClassroomPage })));
const CbtExamAttemptPage = lazy(() => import('./app/exam/[examId]/attempt/page').then((module) => ({ default: module.CbtExamAttemptPage })));
import { NotFoundPage } from './components/NotFound';
import { Role } from './types/prisma';

const AppRouter: React.FC = () => {
  const { currentPath, isAuthenticated, currentUser, courses, modules, exams, questions, authLoading, authMode, signOut } = useLms();

  const cleanPath = currentPath.split('?')[0].replace(/\/+$/, '') || '/';

  if (authLoading) {
    return <div className="min-h-screen bg-[#0A0B0E] text-[#9CA3AF] flex items-center justify-center font-mono text-xs">Checking secure session…</div>;
  }

  if (authMode === 'live' && isAuthenticated && currentUser.approvalStatus !== 'APPROVED') {
    return (
      <main className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex items-center justify-center p-6">
        <section className="max-w-lg rounded-xl border border-[#232734] bg-[#13161F] p-8 text-center">
          <h1 className="text-2xl font-bold">Account awaiting approval</h1>
          <p className="mt-3 text-sm leading-6 text-[#9CA3AF]">Your sign-in is verified, but an academy administrator must approve and assign your access before you can enter the LMS.</p>
          <button className="mt-6 rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={signOut}>Sign out</button>
        </section>
      </main>
    );
  }

  if (authMode === 'live' && isAuthenticated && cleanPath !== '/login') {
    return (
      <main className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex items-center justify-center p-6">
        <section className="max-w-xl rounded-xl border border-[#232734] bg-[#13161F] p-8">
          <p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">Secure account connected</p>
          <h1 className="mt-3 text-2xl font-bold">Welcome, {currentUser.name || currentUser.email}</h1>
          <p className="mt-3 text-sm leading-6 text-[#9CA3AF]">Your authenticated profile is live. LMS records are not yet wired to the new database, so demo courses, grades, fees, and student data are intentionally hidden rather than shown as real records.</p>
          <p className="mt-4 text-xs text-[#9CA3AF]">Next: finish the live data adapters and approved account provisioning before opening the workspace.</p>
          <button className="mt-6 rounded-md border border-[#3A3E4B] px-4 py-2 text-sm" onClick={signOut}>Sign out</button>
        </section>
      </main>
    );
  }

  // Root (/) directs signed-in users to their own workspace.
  if (cleanPath === '/') {
    return <RootRedirectPage />;
  }

  if (cleanPath === '/login') {
    return isAuthenticated
      ? <NotFoundPage title="Already signed in" message="Use the dashboard or sign out before changing accounts." />
      : <LoginPage />;
  }

  const isProtected = cleanPath.startsWith('/dashboard') || cleanPath.startsWith('/exam/') || cleanPath.startsWith('/learn/') || cleanPath.startsWith('/course/');
  if (isProtected && !isAuthenticated) return <LoginPage />;

  const expectedRole = cleanPath.match(/^\/dashboard\/(student|teacher|parent|admin)(?:\/|$)/)?.[1];
  if (expectedRole && currentUser.role !== expectedRole.toUpperCase()) {
    return <NotFoundPage title="Access denied" message="This workspace is not available to your account." />;
  }
  if ((cleanPath.startsWith('/exam/') || cleanPath.startsWith('/learn/') || cleanPath.startsWith('/course/')) && currentUser.role !== Role.STUDENT) {
    return <NotFoundPage title="Access denied" message="Only student accounts can access learning and exam pages." />;
  }

  // Nested Routing for Role Dashboards wrapped in unified role-adaptive DashboardLayout
  if (cleanPath.startsWith('/dashboard')) {
    let pageContent: React.ReactNode = <DashboardPage />;

    // 1. STUDENT ROUTES
    if (cleanPath.startsWith('/dashboard/student')) {
      if (cleanPath === '/dashboard/student/courses') {
        pageContent = <StudentCoursesPage />;
      } else if (cleanPath === '/dashboard/student/exams') {
        pageContent = <StudentExamsPage />;
      } else {
        pageContent = <StudentDashboardPage />;
      }
    }
    // 2. TEACHER ROUTES
    else if (cleanPath.startsWith('/dashboard/teacher')) {
      if (cleanPath === '/dashboard/teacher/performance') {
        pageContent = <TeacherBatchPerformancePage />;
      } else if (cleanPath === '/dashboard/teacher/evaluations') {
        pageContent = <TeacherEvaluationsPage />;
      } else if (cleanPath === '/dashboard/teacher/exams') {
        pageContent = <TeacherExamsPage />;
      } else if (cleanPath === '/dashboard/teacher/attendance') {
        pageContent = <TeacherAttendancePage />;
      } else if (cleanPath === '/dashboard/teacher/content') {
        pageContent = <TeacherContentPage />;
      } else {
        pageContent = <TeacherDashboardPage />;
      }
    }
    // 3. ADMIN ROUTES
    else if (cleanPath.startsWith('/dashboard/admin')) {
      if (cleanPath === '/dashboard/admin/users') {
        pageContent = <AdminUsersPage />;
      } else if (cleanPath === '/dashboard/admin/batches') {
        pageContent = <AdminBatchesPage />;
      } else if (cleanPath === '/dashboard/admin/finance') {
        pageContent = <AdminFinancePage />;
      } else {
        pageContent = <AdminDashboardPage />;
      }
    }
    // 4. PARENT ROUTES
    else if (cleanPath.startsWith('/dashboard/parent')) {
      if (cleanPath === '/dashboard/parent/attendance') {
        pageContent = <ParentAttendancePage />;
      } else if (cleanPath === '/dashboard/parent/fees') {
        pageContent = <ParentFeesPage />;
      } else {
        pageContent = <ParentOverviewPage />;
      }
    }

    const knownRoutes = new Set([
      '/dashboard', '/dashboard/student', '/dashboard/student/overview', '/dashboard/student/courses', '/dashboard/student/exams',
      '/dashboard/teacher', '/dashboard/teacher/overview', '/dashboard/teacher/performance', '/dashboard/teacher/evaluations', '/dashboard/teacher/exams', '/dashboard/teacher/attendance', '/dashboard/teacher/content',
      '/dashboard/admin', '/dashboard/admin/overview', '/dashboard/admin/users', '/dashboard/admin/batches', '/dashboard/admin/finance',
      '/dashboard/parent', '/dashboard/parent/overview', '/dashboard/parent/attendance', '/dashboard/parent/fees',
    ]);
    if (!knownRoutes.has(cleanPath)) return <NotFoundPage />;
    if (cleanPath === '/dashboard') return <RootRedirectPage />;
    return <DashboardLayout>{pageContent}</DashboardLayout>;
  }

  // CBT Exam Interface: /exam/[examId]/attempt (or /exam/[examId])
  if (cleanPath.startsWith('/exam/')) {
    const parts = cleanPath.replace('/exam/', '').split('/').filter(Boolean);
    if (parts.length > 2 || (parts.length === 2 && parts[1] !== 'attempt')) return <NotFoundPage />;
    const examId = parts[0];
    if (!examId) return <NotFoundPage />;
    const supportedId = exams.some((exam) => exam.id === examId) ? examId : (examId === 'exm_neet_mock_02' && exams.some((exam) => exam.id === 'exm_neet_timed_02') ? 'exm_neet_timed_02' : null);
    if (!supportedId) return <NotFoundPage title="Exam not found" />;
    const exam = exams.find((item) => item.id === supportedId);
    if (!exam || !exam.questionIds.some((questionId) => questions.some((question) => question.id === questionId && question.type === 'MCQ'))) return <NotFoundPage title="Exam is not ready" message="This exam has no multiple-choice questions available yet." />;
    return <CbtExamAttemptPage examId={supportedId} />;
  }

  // Classroom Interface: /learn/[courseId]/[moduleId]
  if (cleanPath.startsWith('/learn/')) {
    const segments = cleanPath.replace('/learn/', '').split('/').filter(Boolean);
    if (segments.length !== 2) return <NotFoundPage />;
    const validCourse = courses.find((course) => course.id === segments[0]);
    const legacyModules: Record<string, string[]> = {
      crs_phy_12_01: ['mod_vod_01', 'mod_pdf_01', 'mod_live_01', 'mod_phy_19', 'mod_phy_20', 'mod_phy_21'],
      crs_chem_12_02: ['mod_chem_15', 'mod_pdf_02', 'mod_live_02'],
    };
    const validModule = modules.some((module) => module.id === segments[1] && module.courseId === segments[0]) || Boolean(legacyModules[segments[0]]?.includes(segments[1]));
    if ((!validCourse && !legacyModules[segments[0]]) || !validModule) return <NotFoundPage title="Learning module not found" />;
    return <ClassroomPage courseId={segments[0]} moduleId={segments[1]} />;
  }

  if (cleanPath.startsWith('/course/')) {
    const slug = cleanPath.replace('/course/', '');
    if (!slug || slug.includes('/') || !courses.some((course) => course.slug === slug)) return <NotFoundPage title="Course not found" />;
    return <CourseOverviewPage slug={slug} />;
  }

  return <NotFoundPage />;
};

export default function App() {
  if (isLiveBackendConfigured) return <ProductionApp />;
  return (
    <LmsProvider>
      <MockGlobalProvider>
        <div className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex flex-col font-sans antialiased overflow-x-hidden">
          <div className="flex-1">
            <Suspense fallback={<div className="min-h-screen bg-[#0A0B0E] text-[#9CA3AF] flex items-center justify-center font-mono text-xs">Loading Kanavugal Academy…</div>}><AppRouter /></Suspense>
          </div>
        </div>
      </MockGlobalProvider>
    </LmsProvider>
  );
}
