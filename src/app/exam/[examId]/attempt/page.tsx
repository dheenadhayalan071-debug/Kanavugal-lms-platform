import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Flag,
  ArrowRight,
  Send,
  AlertCircle,
  BellRing,
} from 'lucide-react';
import { useLms } from '../../../../context/LmsContext';
import { resolveCbtTimerExpiry } from '../../../../lib/lmsLogic';
import { CBT_DRAFT_KEY, formatDateTime } from '../../../../lib/storage';

export type NtaQuestionStatus =
  | 'NOT_VISITED'
  | 'NOT_ANSWERED'
  | 'ANSWERED'
  | 'MARKED_FOR_REVIEW';

export interface NtaExamQuestion {
  id: string;
  number: number;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  chapter: string;
  type: 'MCQ' | 'DESCRIPTIVE';
  positiveMarks: number;
  negativeMarks: number;
  prompt: string;
  options: {
    label: 'A' | 'B' | 'C' | 'D';
    text: string;
    isCorrect: boolean;
  }[];
}

interface CbtExamAttemptPageProps {
  examId?: string;
}

export const CbtExamAttemptPage: React.FC<CbtExamAttemptPageProps> = ({
  examId = 'exm_jee_mock_01',
}) => {
  const { navigate, currentUser, submitStudentExam, submissions, exams, questions } = useLms();

  const selectedExam = exams.find((item) => item.id === examId);
  const examCode = selectedExam?.title || (examId === 'exm_neet_timed_02' || examId === 'exm_neet_mock_02' ? 'NTA-NEET-PART-07' : 'NTA-JEE-MOCK-04');
  const draftKey = `${CBT_DRAFT_KEY}:${currentUser.id}:${examId}`;
  const initialDraft = useMemo(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (!draft.expiresAt || draft.expiresAt <= Date.now()) { localStorage.removeItem(draftKey); return null; }
      return draft;
    } catch { return null; }
  }, [draftKey]);
  const existingSubmission = submissions.find((s) => s.examId === examId && s.studentId === currentUser.id);
  const attemptQuestions = useMemo<NtaExamQuestion[]>(() => {
    const exam = exams.find((item) => item.id === examId);
    const linked = exam ? questions.filter((question) => exam.questionIds.includes(question.id)) : [];
    if (!linked.length) return [];
    return linked.map((question, index) => ({
      id: question.id, number: index + 1, subject: question.subject, chapter: question.chapter, type: question.type,
      positiveMarks: question.positiveMarks, negativeMarks: question.negativeMarks, prompt: question.prompt,
      options: question.type === 'MCQ' ? question.options.slice(0, 4).map((text, optionIndex) => ({
        label: ['A', 'B', 'C', 'D'][optionIndex] as 'A' | 'B' | 'C' | 'D', text, isCorrect: question.correctOptionIndex === optionIndex,
      })) : [],
    }));
  }, [questions, exams, examId]);
  const EXAM_DURATION_SECONDS = Math.max(1, selectedExam?.durationMinutes ?? 180) * 60;

  const [questionStatuses, setQuestionStatuses] = useState<Record<string, NtaQuestionStatus>>(
    () => initialDraft?.questionStatuses ?? Object.fromEntries(attemptQuestions.map((q) => [q.id, existingSubmission?.answers[q.id] !== undefined ? 'ANSWERED' : 'NOT_VISITED'])) as Record<string, NtaQuestionStatus>
  );
  const [savedOptions, setSavedOptions] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>(
    () => initialDraft?.savedOptions ?? Object.fromEntries(Object.entries(existingSubmission?.answers ?? {}).filter(([id, value]) => attemptQuestions.some((q) => q.id === id && q.type === 'MCQ') && Number.isInteger(Number(value))).map(([id, value]) => [id, ['A', 'B', 'C', 'D'][Number(value)]])) as Record<string, 'A' | 'B' | 'C' | 'D'>
  );
  const [savedTextAnswers, setSavedTextAnswers] = useState<Record<string, string>>(() => initialDraft?.savedTextAnswers ?? Object.fromEntries(Object.entries(existingSubmission?.answers ?? {}).filter(([id, value]) => attemptQuestions.some((q) => q.id === id && q.type === 'DESCRIPTIVE') && typeof value === 'string')));
  const [draftText, setDraftText] = useState<string>(() => initialDraft?.draftText ?? '');
  const [currentIndex, setCurrentIndex] = useState<number>(() => Math.min(initialDraft?.currentIndex ?? 0, attemptQuestions.length - 1));
  const [draftOption, setDraftOption] = useState<'A' | 'B' | 'C' | 'D' | null>(() => initialDraft?.draftOption ?? null);
  const [deadline, setDeadline] = useState<number>(() => initialDraft?.expiresAt ?? Date.now() + EXAM_DURATION_SECONDS * 1000);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => Math.max(0, Math.ceil(((initialDraft?.expiresAt ?? Date.now() + EXAM_DURATION_SECONDS * 1000) - Date.now()) / 1000)));
  const [isSubmitted, setIsSubmitted] = useState<boolean>(Boolean(existingSubmission));
  const [isAutoSubmitted, setIsAutoSubmitted] = useState<boolean>(false);
  const [autoSubmitNotice, setAutoSubmitNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentQuestion = attemptQuestions[currentIndex];

  const commitAttempt = (autoSubmitted = false) => {
    if (isSubmitted) return;
    const activeId = attemptQuestions[currentIndex]?.id;
    const finalOptions = { ...savedOptions, ...(currentQuestion?.type === 'MCQ' && draftOption && activeId ? { [activeId]: draftOption } : {}) };
    const finalTexts = { ...savedTextAnswers, ...(currentQuestion?.type === 'DESCRIPTIVE' && draftText.trim() && activeId ? { [activeId]: draftText.trim() } : {}) };
    const answers: Record<string, number | string> = {};
    for (const [qid, label] of Object.entries(finalOptions)) answers[qid] = ['A', 'B', 'C', 'D'].indexOf(label);
    Object.assign(answers, finalTexts);
    const marked = attemptQuestions.filter((q) => questionStatuses[q.id] === 'MARKED_FOR_REVIEW').map((q) => q.id);
    const elapsed = Math.max(0, EXAM_DURATION_SECONDS - remainingSeconds);
    const perQuestion = Math.floor(elapsed / Math.max(1, Object.keys(answers).length));
    const times = Object.fromEntries(attemptQuestions.map((q) => [q.id, answers[q.id] !== undefined ? perQuestion : 0]));
    try {
      submitStudentExam(examId, answers, marked, times);
      setSavedOptions(finalOptions);
      setSavedTextAnswers(finalTexts);
      setQuestionStatuses((prev) => ({ ...prev, ...(activeId && draftOption ? { [activeId]: 'ANSWERED' as const } : {}) }));
      setIsAutoSubmitted(autoSubmitted);
      setIsSubmitted(true);
      setAutoSubmitNotice(autoSubmitted ? `Exam automatically submitted at ${formatDateTime()}.` : null);
      setSubmitError(null);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to submit the exam.');
    }
  };


  useEffect(() => {
    if (isSubmitted) return;
    const timer = setInterval(() => {
      setRemainingSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [isSubmitted, deadline]);

  useEffect(() => {
    if (isSubmitted) {
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      return;
    }
    try {
      localStorage.setItem(draftKey, JSON.stringify({ questionStatuses, savedOptions, savedTextAnswers, currentIndex, draftOption, draftText, expiresAt: deadline }));
    } catch { /* Private mode or quota exhaustion: timer and answers remain in memory. */ }
  }, [draftKey, questionStatuses, savedOptions, savedTextAnswers, currentIndex, draftOption, draftText, deadline, isSubmitted]);

  useEffect(() => {
    const expiryCheck = resolveCbtTimerExpiry(
      remainingSeconds,
      isSubmitted,
      examCode
    );

    if (expiryCheck.shouldAutoSubmit) commitAttempt(true);
  }, [remainingSeconds, isSubmitted]);

  const formatCountdown = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
      secs
    ).padStart(2, '0')}`;
  };

  const jumpToQuestion = (targetIdx: number) => {
    const targetQ = attemptQuestions[targetIdx];
    setCurrentIndex(targetIdx);
    setDraftOption(savedOptions[targetQ.id] || null);
    setDraftText(savedTextAnswers[targetQ.id] || '');
    setQuestionStatuses((prev) => {
      if (prev[targetQ.id] === 'NOT_VISITED') {
        return { ...prev, [targetQ.id]: 'NOT_ANSWERED' };
      }
      return prev;
    });
  };

  const handleSaveAndNext = () => {
    const qId = currentQuestion.id;
    if (currentQuestion.type === 'MCQ' && draftOption) {
      setSavedOptions((prev) => ({ ...prev, [qId]: draftOption }));
      setQuestionStatuses((prev) => ({ ...prev, [qId]: 'ANSWERED' }));
    } else if (currentQuestion.type === 'DESCRIPTIVE' && draftText.trim()) {
      setSavedTextAnswers((prev) => ({ ...prev, [qId]: draftText.trim() }));
      setQuestionStatuses((prev) => ({ ...prev, [qId]: 'ANSWERED' }));
    } else {
      setQuestionStatuses((prev) => ({ ...prev, [qId]: 'NOT_ANSWERED' }));
    }
    const nextIdx = (currentIndex + 1) % attemptQuestions.length;
    jumpToQuestion(nextIdx);
  };

  const handleClearResponse = () => {
    const qId = currentQuestion.id;
    setDraftOption(null);
    setDraftText('');
    setSavedTextAnswers((prev) => { const next = { ...prev }; delete next[qId]; return next; });
    setSavedOptions((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
    setQuestionStatuses((prev) => ({ ...prev, [qId]: 'NOT_ANSWERED' }));
  };

  const handleMarkForReviewAndNext = () => {
    const qId = currentQuestion.id;
    if (currentQuestion.type === 'MCQ' && draftOption) {
      setSavedOptions((prev) => ({ ...prev, [qId]: draftOption }));
    } else if (currentQuestion.type === 'DESCRIPTIVE' && draftText.trim()) {
      setSavedTextAnswers((prev) => ({ ...prev, [qId]: draftText.trim() }));
    }
    setQuestionStatuses((prev) => ({ ...prev, [qId]: 'MARKED_FOR_REVIEW' }));
    const nextIdx = (currentIndex + 1) % attemptQuestions.length;
    jumpToQuestion(nextIdx);
  };

  const handleManualSubmit = () => {
    if (window.confirm('Submit this exam now? You will not be able to change your answers afterwards.')) commitAttempt(false);
  };

  const paletteSummary = useMemo(() => {
    const counts = {
      ANSWERED: 0,
      NOT_ANSWERED: 0,
      MARKED_FOR_REVIEW: 0,
      NOT_VISITED: 0,
    };
    attemptQuestions.forEach((q) => {
      const st = questionStatuses[q.id] || 'NOT_VISITED';
      counts[st] += 1;
    });
    return counts;
  }, [questionStatuses]);

  const evaluationSummary = useMemo(() => {
    let score = 0;
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;

    attemptQuestions.forEach((q) => {
      const chosen = savedOptions[q.id];
      if (q.type === 'DESCRIPTIVE') {
        if (!savedTextAnswers[q.id]?.trim()) unattempted += 1;
        return;
      }
      if (!chosen) {
        unattempted += 1;
      } else {
        const opt = q.options.find((o) => o.label === chosen);
        if (opt?.isCorrect) {
          score += q.positiveMarks;
          correct += 1;
        } else {
          score -= q.negativeMarks;
          wrong += 1;
        }
      }
    });

    const maxScore = attemptQuestions.reduce((sum, question) => sum + question.positiveMarks, 0);
    const attempted = correct + wrong;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    if (isSubmitted && existingSubmission) return { score: existingSubmission.totalScore, maxScore: existingSubmission.maxScore, correct, wrong, unattempted, accuracy: existingSubmission.accuracyPct };
    return { score, maxScore, correct, wrong, unattempted, accuracy };
  }, [savedOptions, savedTextAnswers, isSubmitted, existingSubmission]);

  const getPaletteButtonClass = (qId: string, isCurrent: boolean) => {
    const status = questionStatuses[qId] || 'NOT_VISITED';
    const ringClass = isCurrent
      ? 'ring-2 ring-brand-champagne ring-offset-2 ring-offset-[#13161F]'
      : '';

    switch (status) {
      case 'ANSWERED':
        return `bg-emerald-600/20 text-emerald-400 border-emerald-500/60 hover:bg-emerald-600/30 ${ringClass}`;
      case 'NOT_ANSWERED':
        return `bg-red-600/20 text-red-400 border-red-500/60 hover:bg-red-600/30 ${ringClass}`;
      case 'MARKED_FOR_REVIEW':
        return `bg-purple-600/25 text-purple-300 border-brand-champagne hover:bg-purple-600/35 ${ringClass}`;
      case 'NOT_VISITED':
      default:
        return `bg-[#0A0B0E] text-[#9CA3AF] border-[#232734] hover:text-[#F3F4F6] ${ringClass}`;
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex flex-col overflow-x-hidden">
      {/* Floating Auto-Submission Notification Toast */}
      {autoSubmitNotice && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-50 max-w-md bg-[#13161F] border border-brand-champagne rounded-lg px-4 py-3.5 shadow-2xl flex items-start gap-3"
        >
          <BellRing className="w-4 h-4 text-brand-champagne shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-brand-champagne">
              Automatic CBT Submission Triggered
            </p>
            <p className="text-xs text-[#F3F4F6] leading-relaxed">
              {autoSubmitNotice}
            </p>
          </div>
        </div>
      )}

      {/* TOP HEADER: Exam Title, Student Roll Number & Monospace Countdown Timer */}
      <header className="sticky top-0 z-30 bg-[#11131A] border-b border-[#232734] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/dashboard/student')}
            className="px-3 py-1.5 rounded-md bg-[#0A0B0E] hover:bg-[#191D28] border border-[#232734] text-xs font-medium text-[#9CA3AF] hover:text-[#F3F4F6] inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-brand-champagne" />
            <span>← Back</span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9CA3AF]">
              <span className="font-mono text-brand-champagne font-semibold">
                {examCode}
              </span>
              <span>•</span>
              <span className="font-mono text-[#3B82F6]">
                {currentUser.email}
              </span>
              <span className="hidden md:inline">•</span>
              <span className="hidden md:inline">Candidate: {currentUser.name}</span>
            </div>
            <h1 className="text-sm sm:text-base font-semibold text-[#F3F4F6] truncate">
              All-Academy JEE Main Full Syllabus CBT Mock Test #04
            </h1>
          </div>
        </div>

        {/* Right Header Controls: Subject Section Tabs + Monospace Countdown Timer */}
        <div className="flex items-center gap-3">
          <div className="hidden xl:flex items-center gap-1.5 bg-[#0A0B0E] p-1 rounded-md border border-[#232734]">
            {(
              [
                { label: 'Physics', startIdx: 0 },
                { label: 'Chemistry', startIdx: 4 },
                { label: 'Mathematics', startIdx: 8 },
              ] as const
            ).map((sec) => {
              const isCurrentSubject = currentQuestion.subject === sec.label;
              return (
                <button
                  key={sec.label}
                  type="button"
                  onClick={() => jumpToQuestion(sec.startIdx)}
                  className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                    isCurrentSubject
                      ? 'bg-brand-champagne text-[#0A0B0E]'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>

          <div
            className={`px-4 py-2 rounded-md bg-[#0A0B0E] border flex items-center gap-2.5 ${
              remainingSeconds <= 10
                ? 'border-brand-champagne animate-pulse'
                : 'border-[#232734]'
            }`}
            aria-label="Exam Countdown Timer"
          >
            <Clock className="w-4 h-4 text-brand-champagne" />
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wider text-[#9CA3AF] block leading-none">
                Time Left
              </span>
              <span
                className={`font-mono text-sm sm:text-base font-semibold ${
                  remainingSeconds === 0 ? 'text-brand-champagne' : 'text-[#F3F4F6]'
                }`}
              >
                {formatCountdown(remainingSeconds)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {submitError && <p role="alert" className="mx-4 mt-3 text-sm text-red-400">{submitError}</p>}

      {/* MAIN 70% / 30% NTA CBT EXAM WORKSPACE */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-8 py-6 flex flex-col lg:flex-row gap-6">
        {/* LEFT COLUMN (70%): Active Question Display & NTA Action Bar */}
        <main className="w-full lg:w-[70%] bg-[#13161F] border border-[#232734] rounded-lg p-6 sm:p-8 flex flex-col justify-between space-y-6 min-w-0">
          {isSubmitted ? (
            /* Post-Submission NTA Performance Scorecard */
            <div className="my-auto space-y-6 py-4">
              {isAutoSubmitted && (
                <div
                  role="status"
                  className="bg-[#0A0B0E] border border-brand-champagne rounded-lg p-4 flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-brand-champagne shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-champagne">
                      Automatic Timer Expiry Submission (00:00:00)
                    </p>
                    <p className="text-xs text-[#F3F4F6] leading-relaxed">
                      The allotted examination time reached zero. Your saved MCQ responses and active draft selection were automatically locked and saved in this browser demo.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pb-5 border-b border-[#232734]">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-champagne">
                    <CheckCircle2 className="w-4 h-4" />
                    {isAutoSubmitted
                      ? 'Auto-Submitted CBT Record'
                      : 'Manual CBT Submission Recorded'}
                  </span>
                  <h2 className="text-2xl font-semibold text-[#F3F4F6]">
                    Instant CBT Telemetry & Score Breakdown
                  </h2>
                </div>
                <span className="font-mono text-xs px-3 py-1.5 rounded bg-[#0A0B0E] border border-[#232734] text-[#3B82F6]">
                  Roll: KA-SBO-26-0142
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-4">
                  <p className="text-xs text-[#9CA3AF]">Net Score (+4 / -1)</p>
                  <p className="font-mono text-2xl font-semibold text-brand-champagne mt-1">
                    {evaluationSummary.score} / {evaluationSummary.maxScore}
                  </p>
                </div>
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-4">
                  <p className="text-xs text-[#9CA3AF]">Accuracy</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F4F6] mt-1">
                    {evaluationSummary.accuracy}%
                  </p>
                </div>
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-4">
                  <p className="text-xs text-[#9CA3AF]">Correct Answers</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F4F6] mt-1">
                    {evaluationSummary.correct}
                  </p>
                </div>
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-4">
                  <p className="text-xs text-[#9CA3AF]">Incorrect / Unattempted</p>
                  <p className="font-mono text-lg font-semibold text-[#9CA3AF] mt-1.5">
                    {evaluationSummary.wrong} Wrong · {evaluationSummary.unattempted} Skipped
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#232734]">
                <button
                  type="button"
                  onClick={() => {
                    setSavedOptions({});
                    setSavedTextAnswers({});
                    setDraftText('');
                    setQuestionStatuses(Object.fromEntries(attemptQuestions.map((q) => [q.id, 'NOT_VISITED'])));
                    setCurrentIndex(0);
                    setDraftOption(null);
                    const nextDeadline = Date.now() + EXAM_DURATION_SECONDS * 1000;
                    setDeadline(nextDeadline);
                    setRemainingSeconds(EXAM_DURATION_SECONDS);
                    setIsSubmitted(false);
                    setIsAutoSubmitted(false);
                    setAutoSubmitNotice(null);
                  }}
                  className="px-4 py-2.5 rounded-md bg-[#0A0B0E] border border-[#232734] text-xs font-medium text-[#F3F4F6] hover:border-brand-champagne"
                >
                  Start a New Attempt
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard/student')}
                  className="px-5 py-2.5 rounded-md bg-brand-champagne hover:bg-[#F1C48F] text-[#0A0B0E] text-xs font-semibold"
                >
                  Return to Student Dashboard
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Active Question Header & Stem */}
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#232734]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold px-3 py-1 rounded-md bg-brand-champagne text-[#0A0B0E]">
                      Question {String(currentQuestion.number).padStart(2, '0')} of{' '}
                      {attemptQuestions.length}
                    </span>
                    <span className="text-xs font-medium text-[#F3F4F6] px-2.5 py-1 rounded bg-[#0A0B0E] border border-[#232734]">
                      {currentQuestion.subject}
                    </span>
                    <span className="text-xs text-[#9CA3AF]">
                      {currentQuestion.chapter}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="px-2.5 py-1 rounded bg-[#0A0B0E] text-[#F3F4F6] border border-[#232734]">
                      +{currentQuestion.positiveMarks} Correct
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#0A0B0E] text-brand-champagne border border-[#232734]">
                      -{currentQuestion.negativeMarks} Incorrect
                    </span>
                  </div>
                </div>

                {/* Question Prompt */}
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-5 sm:p-6">
                  <p className="text-base sm:text-lg text-[#F3F4F6] leading-relaxed font-normal">
                    {currentQuestion.prompt}
                  </p>
                </div>

                {currentQuestion.type === 'DESCRIPTIVE' ? (
                  <div className="space-y-2">
                    <label htmlFor={`answer-${currentQuestion.id}`} className="text-xs text-[#9CA3AF]">Your written response</label>
                    <textarea
                      id={`answer-${currentQuestion.id}`}
                      value={draftText}
                      onChange={(event) => setDraftText(event.target.value)}
                      rows={8}
                      maxLength={12000}
                      className="w-full rounded-lg border border-[#232734] bg-[#0A0B0E] p-4 text-sm text-[#F3F4F6]"
                      placeholder="Write your answer here. Descriptive responses are pending teacher review."
                    />
                  </div>
                ) : (
                  <div className="space-y-3" role="radiogroup" aria-label="Question Options">
                    {currentQuestion.options.map((opt) => {
                      const isSelected = draftOption === opt.label;
                      return (
                        <button key={opt.label} type="button" role="radio" aria-checked={isSelected} onClick={() => setDraftOption(opt.label)}
                          className={`w-full text-left p-4 rounded-lg border transition-colors flex items-center gap-4 ${isSelected ? 'bg-brand-champagne/15 border-brand-champagne text-[#F3F4F6]' : 'bg-[#0A0B0E] border-[#232734] text-[#9CA3AF] hover:text-[#F3F4F6] hover:border-[#374151]'}`}>
                          <span className={`w-8 h-8 rounded-md font-mono text-xs font-semibold flex items-center justify-center border shrink-0 transition-colors ${isSelected ? 'bg-brand-champagne text-[#0A0B0E] border-brand-champagne' : 'bg-[#13161F] text-[#9CA3AF] border-[#232734]'}`}>{opt.label}</span>
                          <span className="text-sm sm:text-base font-medium">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom NTA Action Buttons */}
              <div className="pt-5 border-t border-[#232734] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleMarkForReviewAndNext}
                    className="px-4 py-2.5 rounded-md bg-[#0A0B0E] hover:bg-[#191D28] text-[#F3F4F6] border border-brand-champagne/60 text-xs font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5 text-brand-champagne" />
                    <span>Mark for Review & Next</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearResponse}
                    className="px-4 py-2.5 rounded-md bg-[#0A0B0E] hover:bg-[#191D28] text-[#9CA3AF] hover:text-[#F3F4F6] border border-[#232734] text-xs font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear Response</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSaveAndNext}
                  className="px-6 py-2.5 rounded-md bg-brand-champagne hover:bg-[#F1C48F] text-[#0A0B0E] text-xs font-semibold inline-flex items-center gap-2 transition-colors shadow-lg"
                >
                  <span>Save & Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </main>

        {/* RIGHT COLUMN (30%): NTA-Style Question Palette & Final Submit Exam Button */}
        <aside className="w-full lg:w-[30%] bg-[#13161F] border border-[#232734] rounded-lg p-6 flex flex-col justify-between space-y-6 shrink-0">
          <div className="space-y-5">
            {/* Candidate Roll Card */}
            <div className="bg-[#0A0B0E] border border-[#232734] rounded-lg p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#F3F4F6]">{currentUser.name}</p>
                <p className="font-mono text-[11px] text-[#3B82F6] mt-0.5">
                  {currentUser.email}
                </p>
              </div>
              <span className="font-mono text-[11px] text-brand-champagne px-2.5 py-1 rounded bg-[#13161F] border border-[#232734]">
                {currentUser.cohort || currentUser.programme || 'Academy Candidate'}
              </span>
            </div>

            {/* NTA Status Color Legend */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                NTA Question Palette Legend
              </h2>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#0A0B0E] border border-[#232734] rounded-md p-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm bg-emerald-500/40 border border-emerald-500" />
                    <span className="text-[#F3F4F6]">Answered</span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-400">
                    {paletteSummary.ANSWERED}
                  </span>
                </div>

                <div className="bg-[#0A0B0E] border border-[#232734] rounded-md p-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm bg-red-500/40 border border-red-500" />
                    <span className="text-[#F3F4F6]">Not Answered</span>
                  </span>
                  <span className="font-mono font-semibold text-red-400">
                    {paletteSummary.NOT_ANSWERED}
                  </span>
                </div>

                <div className="bg-[#0A0B0E] border border-[#232734] rounded-md p-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm bg-[#13161F] border border-[#374151]" />
                    <span className="text-[#9CA3AF]">Not Visited</span>
                  </span>
                  <span className="font-mono font-semibold text-[#9CA3AF]">
                    {paletteSummary.NOT_VISITED}
                  </span>
                </div>

                <div className="bg-[#0A0B0E] border border-[#232734] rounded-md p-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm bg-purple-600/40 border border-brand-champagne" />
                    <span className="text-[#F3F4F6]">Marked Review</span>
                  </span>
                  <span className="font-mono font-semibold text-purple-300">
                    {paletteSummary.MARKED_FOR_REVIEW}
                  </span>
                </div>
              </div>
            </div>

            {/* Numbered Question Grid */}
            <div className="space-y-3 pt-2 border-t border-[#232734]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F3F4F6]">
                  Question Navigation Grid
                </span>
                <span className="font-mono text-[11px] text-[#9CA3AF]">
                  Q01 – Q{attemptQuestions.length}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                {attemptQuestions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      disabled={isSubmitted}
                      onClick={() => jumpToQuestion(idx)}
                      className={`h-11 rounded-md font-mono text-xs font-semibold border transition-all flex items-center justify-center disabled:opacity-60 ${getPaletteButtonClass(
                        q.id,
                        isCurrent
                      )}`}
                      aria-label={`Question ${q.number}, ${questionStatuses[q.id] || 'NOT_VISITED'}`}
                      aria-current={isCurrent ? 'step' : undefined}
                    >
                      {String(q.number).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Final Submit Exam Button at Bottom of Palette */}
          <div className="pt-5 border-t border-[#232734] space-y-3">
            <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
              <span>Total Attempted</span>
              <span className="font-mono text-[#F3F4F6]">
                {Object.keys(savedOptions).length + Object.keys(savedTextAnswers).length} / {attemptQuestions.length} Questions
              </span>
            </div>

            <button
              type="button"
              disabled={isSubmitted}
              onClick={handleManualSubmit}
              className="w-full py-3 rounded-md bg-brand-champagne hover:bg-[#F1C48F] disabled:opacity-50 text-[#0A0B0E] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-lg"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitted ? 'Examination Submitted' : 'Submit Exam'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CbtExamAttemptPage;
