// Production replacement for the synthetic browser-demo fixture bundle.
// These empty lists keep client builds from shipping demo identities or records.
import type {
  AnnouncementItem,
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
  User,
} from '../types/prisma';

export const SEED_BRANCHES: Branch[] = [];
export const SEED_BATCHES: Batch[] = [];
export const SEED_USERS: User[] = [];
export const SEED_COURSES: Course[] = [];
export const SEED_MODULES: Module[] = [];
export const SEED_QUESTIONS: QuestionItem[] = [];
export const SEED_EXAMS: Exam[] = [];
export const SEED_SUBMISSIONS: ExamSubmission[] = [];
export const SEED_LIVE_CLASSES: LiveClassSession[] = [];
export const SEED_FEE_RECORDS: OfflineFeeRecord[] = [];
export const SEED_ANNOUNCEMENTS: AnnouncementItem[] = [];
export const SEED_ENROLLMENTS: Enrollment[] = [];
export const SEED_PROGRESS: Progress[] = [];

export const TECH_STACK_MARQUEE_ITEMS = [
  'CLASSES 6–10 FOUNDATION',
  'CLASSES 11–12 BOARD EXCELLENCE',
  'NEET UG MEDICAL PREP',
  'JEE MAIN & ADVANCED',
  'SBO COLONY CAMPUS',
  'ANAIYUR ACADEMIC CENTRE',
  'TIMED CBT EXAM ENGINE',
  'SUBJECT & CHAPTER ANALYTICS',
  'PARENT MULTI-CHILD PORTAL',
  'PRIVATE COURSE MATERIALS',
  'ROW-LEVEL DATA ACCESS',
];
