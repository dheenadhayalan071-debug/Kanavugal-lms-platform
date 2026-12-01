import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AcademicProgramme,
  AnnouncementItem,
  ApprovalStatus,
  Batch,
  Branch,
  Course,
  Enrollment,
  Exam,
  ExamSubmission,
  LiveClassSession,
  Module,
  OfflineFeeRecord,
  Progress,
  QuestionItem,
  Role,
  User,
  VideoSourceType,
} from '../types/prisma';
import {
  SEED_ANNOUNCEMENTS,
  SEED_BATCHES,
  SEED_BRANCHES,
  SEED_COURSES,
  SEED_ENROLLMENTS,
  SEED_EXAMS,
  SEED_FEE_RECORDS,
  SEED_LIVE_CLASSES,
  SEED_MODULES,
  SEED_PROGRESS,
  SEED_QUESTIONS,
  SEED_SUBMISSIONS,
  SEED_USERS,
} from '../data/mockDatabase';
import { load, save, LMS_STORAGE_KEY, formatDateTime, formatDate } from '../lib/storage';
import { createSession, destroySession, readSession, DEMO_PASSWORD } from '../lib/auth';
import { isDemoMode, isLiveBackendConfigured, supabase } from '../lib/supabase';
import {
  approveStudentAccount,
  enrollUserInCourse,
  evaluateExamSubmission,
  setModuleCompletionState,
} from '../lib/lmsLogic';

export type MockRole = 'STUDENT' | 'TEACHER' | 'PARENT' | 'ADMIN';

interface LmsContextValue {
  currentPath: string;
  navigate: (path: string) => void;
  mockRole: MockRole;
  currentUser: User;
  users: User[];
  branches: Branch[];
  batches: Batch[];
  courses: Course[];
  modules: Module[];
  liveClasses: LiveClassSession[];
  questions: QuestionItem[];
  exams: Exam[];
  submissions: ExamSubmission[];
  feeRecords: OfflineFeeRecord[];
  announcements: AnnouncementItem[];
  enrollments: Enrollment[];
  progress: Progress[];
  isAuthenticated: boolean;
  authLoading: boolean;
  authMode: 'demo' | 'live' | 'unconfigured';
  signInWithEmail: (email: string, password: string, role: Role) => Promise<boolean>;
  registerStudentSelf: (payload: {
    name: string;
    email: string;
    phone: string;
    programme: AcademicProgramme;
    classGrade: string;
    branchId: string;
  }) => User;
  createAccountByAdmin: (payload: {
    name: string;
    email: string;
    role: Role;
    programme?: AcademicProgramme;
    branchId: string;
    batchId?: string;
  }) => void;
  rejectStudent: (studentId: string) => void;
  approveStudent: (
    studentId: string,
    branchId: string,
    batchId: string,
    teacherName: string
  ) => void;
  linkChildToParent: (parentId: string, studentId: string) => void;
  addBranch: (payload: {
    code: string;
    name: string;
    city: string;
    address: string;
  }) => void;
  addQuestionToBank: (question: Omit<QuestionItem, 'id'>) => void;
  createExamInStudio: (exam: Omit<Exam, 'id'>) => void;
  toggleExamResultRelease: (examId: string) => void;
  submitStudentExam: (
    examId: string,
    answers: Record<string, number | string>,
    markedForReview: string[],
    timeSpentSeconds: Record<string, number>
  ) => ExamSubmission;
  evaluateDescriptiveSubmission: (
    submissionId: string,
    descriptiveScore: number
  ) => void;
  scheduleLiveClass: (session: Omit<LiveClassSession, 'id'>) => void;
  uploadCourseModule: (payload: {
    courseId: string;
    title: string;
    videoSourceType: VideoSourceType;
    videoUrl: string;
    pdfTitle: string;
    content: string;
    durationMinutes: number;
  }) => void;
  recordOfflinePayment: (
    feeId: string,
    additionalAmount: number,
    mode: OfflineFeeRecord['paymentMode']
  ) => void;
  postAnnouncement: (
    payload: Omit<AnnouncementItem, 'id' | 'createdAt'>
  ) => void;
  signOut: () => void;
  toggleModuleComplete: (moduleId: string, forceState?: boolean) => void;
  enrollInCourse: (courseId: string) => void;
  resetDemoState: () => void;
}


const LmsContext = createContext<LmsContextValue | undefined>(undefined);

const EMPTY_USER: User = {
  id: '',
  email: '',
  name: '',
  role: Role.STUDENT,
  approvalStatus: ApprovalStatus.PENDING_APPROVAL,
};

function mapLiveProfile(profile: {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: string;
  status: string;
  branch_id: string | null;
  class_level: string | null;
}): User {
  const roles = Object.values(Role) as string[];
  const role = roles.includes(profile.role) ? profile.role as Role : Role.STUDENT;
  return {
    id: profile.id,
    email: profile.email,
    name: profile.full_name ?? '',
    phone: profile.phone ?? undefined,
    role,
    approvalStatus: profile.status === 'APPROVED'
      ? ApprovalStatus.APPROVED
      : profile.status === 'PENDING'
        ? ApprovalStatus.PENDING_APPROVAL
        : ApprovalStatus.REJECTED,
    branchId: profile.branch_id ?? undefined,
    classGrade: profile.class_level ?? undefined,
  };
}

export const LmsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/login';
    const full = (window.location.pathname || '/') + (window.location.search || '');
    return full;
  });

  const persisted = isDemoMode ? load<Record<string, unknown>>(LMS_STORAGE_KEY, {}) : {};
  const savedUsers = isDemoMode && Array.isArray(persisted.users) ? persisted.users as User[] : [];
  const savedSession = isDemoMode ? readSession() : null;
  const sessionUser = savedSession ? savedUsers.find((u) => u.id === savedSession.userId) : undefined;

  const [mockRole, setMockRole] = useState<MockRole>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p.startsWith('/dashboard/teacher')) return 'TEACHER';
      if (p.startsWith('/dashboard/admin')) return 'ADMIN';
      if (p.startsWith('/dashboard/parent')) return 'PARENT';
    }
    return 'STUDENT';
  });

  const persistedArray = <T,>(key: string, fallback: T[]): T[] => isDemoMode && Array.isArray(persisted[key]) ? persisted[key] as T[] : (isDemoMode ? fallback : []);
  const [users, setUsers] = useState<User[]>(savedUsers);
  const [currentUserId, setCurrentUserId] = useState<string>(sessionUser?.id ?? '');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(Boolean(sessionUser));
  const [authLoading, setAuthLoading] = useState<boolean>(isLiveBackendConfigured);
  const [branches, setBranches] = useState<Branch[]>(persistedArray('branches', SEED_BRANCHES));
  const [batches] = useState<Batch[]>(isDemoMode ? SEED_BATCHES : []);
  const [courses] = useState<Course[]>(isDemoMode ? SEED_COURSES : []);
  const [modules, setModules] = useState<Module[]>(persistedArray('modules', SEED_MODULES));
  const [liveClasses, setLiveClasses] = useState<LiveClassSession[]>(persistedArray('liveClasses', SEED_LIVE_CLASSES));
  const [questions, setQuestions] = useState<QuestionItem[]>(persistedArray('questions', SEED_QUESTIONS));
  const [exams, setExams] = useState<Exam[]>(persistedArray('exams', SEED_EXAMS));
  const [submissions, setSubmissions] = useState<ExamSubmission[]>(persistedArray('submissions', SEED_SUBMISSIONS));
  const [feeRecords, setFeeRecords] = useState<OfflineFeeRecord[]>(persistedArray('feeRecords', SEED_FEE_RECORDS));
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(persistedArray('announcements', SEED_ANNOUNCEMENTS));
  const [enrollments, setEnrollments] = useState<Enrollment[]>(persistedArray('enrollments', SEED_ENROLLMENTS));
  const [progress, setProgress] = useState<Progress[]>(persistedArray('progress', SEED_PROGRESS));

  const currentUser = users.find((u) => u.id === currentUserId) ?? (isDemoMode ? users[0] ?? EMPTY_USER : EMPTY_USER);

  useEffect(() => {
    if (!isDemoMode) return;
    save(LMS_STORAGE_KEY, {
      users, branches, modules, liveClasses, questions, exams, submissions,
      feeRecords, announcements, enrollments, progress,
    });
  }, [users, branches, modules, liveClasses, questions, exams, submissions,
      feeRecords, announcements, enrollments, progress]);

  const hydrateLiveProfile = async (userId: string): Promise<User | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('id,email,full_name,phone,role,status,branch_id,class_level')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const profile = mapLiveProfile(data);
    setUsers([profile]);
    setCurrentUserId(profile.id);
    setMockRole(profile.role);
    setIsAuthenticated(true);
    return profile;
  };

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    let active = true;
    const applySession = async (userId: string | null) => {
      if (!active) return;
      setAuthLoading(true);
      if (!userId) {
        setUsers([]);
        setCurrentUserId('');
        setIsAuthenticated(false);
        setAuthLoading(false);
        return;
      }
      try {
        const profile = await hydrateLiveProfile(userId);
        if (!active) return;
        if (!profile) {
          setUsers([]);
          setCurrentUserId('');
          setIsAuthenticated(false);
        }
      } catch (error) {
        console.error('Unable to load the authenticated LMS profile.', error);
        if (active) {
          setUsers([]);
          setCurrentUserId('');
          setIsAuthenticated(false);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return applySession(data.session?.user.id ?? null);
    }).catch((error) => {
      console.error('Unable to restore the Supabase session.', error);
      if (active) {
        setUsers([]);
        setCurrentUserId('');
        setIsAuthenticated(false);
        setAuthLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void Promise.resolve().then(() => applySession(session?.user.id ?? null));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const full = (window.location.pathname || '/') + (window.location.search || '');
      setCurrentPath(full);
      if (full.startsWith('/dashboard/teacher')) setMockRole('TEACHER');
      else if (full.startsWith('/dashboard/admin')) setMockRole('ADMIN');
      else if (full.startsWith('/dashboard/parent')) setMockRole('PARENT');
      else if (full.startsWith('/dashboard/student')) setMockRole('STUDENT');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (path: string) => {
    if (path.startsWith('#')) {
      const el = document.querySelector(path);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    if (path.startsWith('/dashboard/teacher')) setMockRole('TEACHER');
    else if (path.startsWith('/dashboard/admin')) setMockRole('ADMIN');
    else if (path.startsWith('/dashboard/parent')) setMockRole('PARENT');
    else if (path.startsWith('/dashboard/student')) setMockRole('STUDENT');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    role: Role = Role.STUDENT
  ): Promise<boolean> => {
    if (isDemoMode) {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found || password !== DEMO_PASSWORD || found.role !== role) return false;
      if (found.approvalStatus !== ApprovalStatus.APPROVED) return false;
      setCurrentUserId(found.id);
      setMockRole(found.role);
      setIsAuthenticated(true);
      createSession(found.id, found.email, found.role);
      navigate(`/dashboard/${found.role.toLowerCase()}`);
      return true;
    }

    if (!supabase) return false;
    try {
      setAuthLoading(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error || !data.user) return false;
      const profile = await hydrateLiveProfile(data.user.id);
      if (!profile) {
        await supabase.auth.signOut();
        return false;
      }
      navigate(`/dashboard/${profile.role.toLowerCase()}`);
      return true;
    } catch (error) {
      console.error('Supabase sign-in failed.', error);
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const registerStudentSelf = (payload: {
    name: string;
    email: string;
    phone: string;
    programme: AcademicProgramme;
    classGrade: string;
    branchId: string;
  }): User => {
    const newStudent: User = {
      id: `usr_pending_${Date.now()}`,
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      role: Role.STUDENT,
      approvalStatus: ApprovalStatus.PENDING_APPROVAL,
      programme: payload.programme,
      classGrade: payload.classGrade,
      branchId: payload.branchId,
      cohort: 'Pending Administrator Verification',
      school: 'Self-Registered Applicant',
    };
    setUsers((prev) => [newStudent, ...prev]);
    return newStudent;
  };

  const createAccountByAdmin = (payload: {
    name: string;
    email: string;
    role: Role;
    programme?: AcademicProgramme;
    branchId: string;
    batchId?: string;
  }) => {
    const newUser: User = {
      id: `usr_admin_created_${Date.now()}`,
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      role: payload.role,
      approvalStatus: ApprovalStatus.APPROVED,
      programme: payload.programme,
      branchId: payload.branchId,
      batchId: payload.batchId,
      assignedTeacherName: 'Dr. Ananya Velu',
      attendancePct: 100,
      childrenIds:
        payload.role === Role.PARENT ? ['usr_student_01'] : undefined,
      cohort: `Admin-Created · ${payload.role}`,
    };
    setUsers((prev) => [newUser, ...prev]);
    if (payload.role === Role.STUDENT) {
      const matchingCourse =
        courses.find((c) => c.programme === payload.programme) ?? courses[0];
      setEnrollments((prev) =>
        enrollUserInCourse(prev, newUser.id, matchingCourse.id)
      );
    }
  };

  const approveStudent = (
    studentId: string,
    branchId: string,
    batchId: string,
    teacherName: string
  ) => {
    setUsers((prev) =>
      approveStudentAccount(prev, studentId, branchId, batchId, teacherName)
    );
    const targetUser = users.find((u) => u.id === studentId);
    const matchingCourse =
      courses.find((c) => c.programme === targetUser?.programme) ?? courses[0];
    setEnrollments((prev) =>
      enrollUserInCourse(prev, studentId, matchingCourse.id)
    );
  };

  const rejectStudent = (studentId: string) => {
    setUsers((prev) => prev.map((user) => user.id === studentId ? { ...user, approvalStatus: ApprovalStatus.REJECTED } : user));
  };

  const linkChildToParent = (parentId: string, studentId: string) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== parentId) return u;
        const existing = u.childrenIds ?? [];
        if (existing.includes(studentId)) return u;
        return { ...u, childrenIds: [...existing, studentId] };
      })
    );
  };

  const addBranch = (payload: {
    code: string;
    name: string;
    city: string;
    address: string;
  }) => {
    const newBranch: Branch = {
      id: `br_${Date.now()}`,
      code: payload.code.toUpperCase(),
      name: payload.name,
      city: payload.city,
      address: payload.address,
      studentCount: 0,
      teacherCount: 1,
      isActive: true,
    };
    setBranches((prev) => [...prev, newBranch]);
  };

  const addQuestionToBank = (question: Omit<QuestionItem, 'id'>) => {
    const created: QuestionItem = {
      ...question,
      id: `q_${Date.now()}`,
    };
    setQuestions((prev) => [created, ...prev]);
  };

  const createExamInStudio = (exam: Omit<Exam, 'id'>) => {
    const created: Exam = {
      ...exam,
      id: `exm_${Date.now()}`,
    };
    setExams((prev) => [created, ...prev]);
  };

  const toggleExamResultRelease = (examId: string) => {
    setExams((prev) =>
      prev.map((ex) =>
        ex.id === examId
          ? { ...ex, resultsReleased: !ex.resultsReleased }
          : ex
      )
    );
  };

  const submitStudentExam = (
    examId: string,
    answers: Record<string, number | string>,
    markedForReview: string[],
    timeSpentSeconds: Record<string, number>
  ): ExamSubmission => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam) throw new Error('Exam not found.');
    const examQuestions = questions.filter((q) => exam.questionIds.includes(q.id));

    const evalResult = evaluateExamSubmission(
      examQuestions,
      answers,
      timeSpentSeconds,
      0
    );

    const newSubmission: ExamSubmission = {
      id: `sub_${Date.now()}`,
      examId: exam.id,
      studentId: currentUser.id,
      studentName: currentUser.name,
      answers,
      markedForReview,
      timeSpentSeconds,
      mcqScore: evalResult.mcqScore,
      descriptiveScore: evalResult.descriptiveScore,
      descriptiveEvaluated: !examQuestions.some((q) => q.type === 'DESCRIPTIVE'),
      totalScore: evalResult.totalScore,
      maxScore: evalResult.maxScore,
      accuracyPct: evalResult.accuracyPct,
      submittedAt: formatDateTime(),
    };

    setSubmissions((prev) => {
      const filtered = prev.filter(
        (s) => !(s.examId === exam.id && s.studentId === currentUser.id)
      );
      return [newSubmission, ...filtered];
    });

    return newSubmission;
  };

  const evaluateDescriptiveSubmission = (
    submissionId: string,
    descriptiveScore: number
  ) => {
    const target = submissions.find((s) => s.id === submissionId);
    if (!target || !Number.isFinite(descriptiveScore)) return;
    const maxDescriptive = questions.filter((q) => q.type === 'DESCRIPTIVE' && exams.find((e) => e.id === target.examId)?.questionIds.includes(q.id)).reduce((sum, q) => sum + q.positiveMarks, 0);
    const boundedScore = Math.max(0, Math.min(maxDescriptive, descriptiveScore));
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? {
              ...sub,
              descriptiveScore: boundedScore,
              descriptiveEvaluated: true,
              totalScore: sub.mcqScore + boundedScore,
            }
          : sub
      )
    );
  };

  const scheduleLiveClass = (session: Omit<LiveClassSession, 'id'>) => {
    setLiveClasses((prev) => [{ ...session, id: `live_${Date.now()}` }, ...prev]);
  };

  const uploadCourseModule = (payload: {
    courseId: string;
    title: string;
    videoSourceType: VideoSourceType;
    videoUrl: string;
    pdfTitle: string;
    content: string;
    durationMinutes: number;
  }) => {
    if (!courses.some((course) => course.id === payload.courseId)) throw new Error('Select a valid course.');
    let safeVideoUrl = '';
    if (payload.videoUrl.trim()) {
      let parsedUrl: URL;
      try { parsedUrl = new URL(payload.videoUrl.trim()); } catch { throw new Error('Enter a valid absolute media URL.'); }
      if (!['https:', 'http:'].includes(parsedUrl.protocol)) throw new Error('Media URL must use HTTP or HTTPS.');
      safeVideoUrl = parsedUrl.toString();
    }
    const safePdfTitle = payload.pdfTitle.trim().replace(/[\\/\0]/g, '').replace(/\.\./g, '').replace(/[^a-zA-Z0-9._ ()-]/g, '').slice(0, 120) || 'Lecture_Notes.pdf';
    const courseMods = modules.filter((m) => m.courseId === payload.courseId);
    const nextPos = courseMods.length + 1;
    const newMod: Module = {
      id: `mod_custom_${Date.now()}`,
      courseId: payload.courseId,
      title: `0${nextPos}. ${payload.title}`,
      position: nextPos,
      videoSourceType: payload.videoSourceType,
      videoUrl: safeVideoUrl,
      pdfTitle: safePdfTitle,
      pdfStoragePath: `demo-storage/uploads/${encodeURIComponent(safePdfTitle)}`,
      pdfSizeLabel: '2.5 MB · Uploaded PDF',
      content: payload.content,
      durationMinutes: payload.durationMinutes,
      codeSnippet: '// Teacher uploaded formula & derivation notes',
      keyTakeaways: [
        'Review lecture recording and complete the attached Supabase PDF worksheet.',
      ],
    };
    setModules((prev) => [...prev, newMod]);
  };

  const recordOfflinePayment = (
    feeId: string,
    additionalAmount: number,
    mode: OfflineFeeRecord['paymentMode']
  ) => {
    if (!Number.isFinite(additionalAmount) || additionalAmount <= 0) return;
    setFeeRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== feeId) return rec;
        const nextPaid = Math.min(
          rec.totalAnnualFee,
          rec.paidAmount + additionalAmount
        );
        return {
          ...rec,
          paidAmount: nextPaid,
          status:
            nextPaid >= rec.totalAnnualFee
              ? 'PAID_OFFLINE'
              : 'PARTIAL_OFFLINE',
          paymentMode: mode,
          lastPaymentDate: formatDate(),
        };
      })
    );
  };

  const postAnnouncement = (
    payload: Omit<AnnouncementItem, 'id' | 'createdAt'>
  ) => {
    const created: AnnouncementItem = {
      ...payload,
      id: `ann_${Date.now()}`,
      createdAt: formatDateTime(),
    };
    setAnnouncements((prev) => [created, ...prev]);
  };

  const signOut = () => {
    if (supabase) void supabase.auth.signOut();
    destroySession();
    setUsers(isDemoMode ? SEED_USERS : []);
    setCurrentUserId('');
    setIsAuthenticated(false);
    navigate('/login');
  };

  const toggleModuleComplete = (moduleId: string, forceState?: boolean) => {
    setProgress((prev) => {
      const currentRecord = prev.find(
        (p) => p.userId === currentUser.id && p.moduleId === moduleId
      );
      const nextCompleted =
        typeof forceState === 'boolean'
          ? forceState
          : !(currentRecord?.isCompleted ?? false);

      return setModuleCompletionState(
        prev,
        currentUser.id,
        moduleId,
        nextCompleted
      );
    });
  };

  const enrollInCourse = (courseId: string) => {
    setEnrollments((prev) =>
      enrollUserInCourse(prev, currentUser.id, courseId)
    );
  };

  const resetDemoState = () => {
    setUsers(SEED_USERS);
    setBranches(SEED_BRANCHES);
    setModules(SEED_MODULES);
    setQuestions(SEED_QUESTIONS);
    setExams(SEED_EXAMS);
    setSubmissions(SEED_SUBMISSIONS);
    setFeeRecords(SEED_FEE_RECORDS);
    setAnnouncements(SEED_ANNOUNCEMENTS);
    setEnrollments(SEED_ENROLLMENTS);
    setProgress(SEED_PROGRESS);
    setCurrentUserId('');
    setIsAuthenticated(false);
    destroySession();
    try {
      localStorage.removeItem(LMS_STORAGE_KEY);
    } catch { /* ignore */ }
  };

  return (
    <LmsContext.Provider
      value={{
        currentPath,
        navigate,
        mockRole,
        currentUser,
        users,
        branches,
        batches,
        courses,
        modules,
        liveClasses,
        questions,
        exams,
        submissions,
        feeRecords,
        announcements,
        enrollments,
        progress,
        isAuthenticated,
        authLoading,
        authMode: isDemoMode ? 'demo' : isLiveBackendConfigured ? 'live' : 'unconfigured',
        signInWithEmail,
        registerStudentSelf,
        createAccountByAdmin,
        approveStudent,
        rejectStudent,
        linkChildToParent,
        addBranch,
        addQuestionToBank,
        createExamInStudio,
        toggleExamResultRelease,
        submitStudentExam,
        evaluateDescriptiveSubmission,
        scheduleLiveClass,
        uploadCourseModule,
        recordOfflinePayment,
        postAnnouncement,
        signOut,
        toggleModuleComplete,
        enrollInCourse,
        resetDemoState,
      }}
    >
      {children}
    </LmsContext.Provider>
  );
};

export function useLms(): LmsContextValue {
  const ctx = useContext(LmsContext);
  if (!ctx) {
    throw new Error('useLms must be used within an LmsProvider');
  }
  return ctx;
}
