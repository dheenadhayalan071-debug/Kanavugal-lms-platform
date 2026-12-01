export interface ParsedExamQuestion {
  question_type: 'MCQ_SINGLE' | 'DESCRIPTIVE';
  prompt: string;
  options: string[];
  correct_index: number;
  positive_marks: number;
  negative_marks: number;
}

const QUESTION_START = /^(?:question\s+(\d{1,3})\s*[:.)-]?|q\s*(\d{1,3})\s*[:.)-]|(\d{1,3})\s*[.)\]:-])\s*(.*)$/i;
const OPTION_START = /^\s*(?:\(([A-F])\)|([A-F])\s*[.)\]:])\s*(.*)$/i;
const INLINE_OPTION = /(?:^|\s)(?:\(([A-F])\)|([A-F])\s*[.)\]:])\s*/gi;
const INLINE_ANSWER = /\b(?:correct\s+answer|answer|ans|key|correct\s+option)\s*[:=.-]\s*\(?([A-F])\)?\b/i;

function cleanText(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function splitInlineOptions(value: string) {
  const matches = [...value.matchAll(INLINE_OPTION)];
  if (matches.length < 2 || matches[0].index === undefined) return { prompt: value, options: [] as { letter: string; text: string }[] };
  const options: { letter: string; text: string }[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const letter = (match[1] ?? match[2] ?? '').toUpperCase();
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? value.length) : value.length;
    const text = cleanText(value.slice(start, end));
    if (letter && text) options.push({ letter, text });
  }
  return { prompt: cleanText(value.slice(0, matches[0].index)), options };
}

/** Parses common numbered MCQ and descriptive-question layouts from extracted PDF text. */
export function parseQuestionBankText(rawText: string): ParsedExamQuestion[] {
  type SourceQuestion = { number: number; prompt: string; options: Map<string, string>; answer?: string };
  const questions: SourceQuestion[] = [];
  const answerKey = new Map<number, string>();
  const current: { value: SourceQuestion | null } = { value: null };
  let inAnswerKey = false;
  let fallbackNumber = 0;

  const beginQuestion = (number: number, prompt: string) => {
    const question: SourceQuestion = { number, prompt: '', options: new Map<string, string>() };
    current.value = question;
    questions.push(question);
    const answerMatch = prompt.match(INLINE_ANSWER);
    if (answerMatch) {
      question.answer = answerMatch[1].toUpperCase();
      prompt = prompt.replace(INLINE_ANSWER, ' ');
    }
    const inline = splitInlineOptions(prompt);
    question.prompt = cleanText(inline.prompt);
    for (const option of inline.options) question.options.set(option.letter, option.text);
  };

  for (const sourceLine of rawText.replace(/\f/g, '\n').split(/\r?\n/)) {
    const line = cleanText(sourceLine);
    if (!line) continue;
    if (/^(?:answer\s*key|answer\s*sheet|answers\s*key)\b/i.test(line)) {
      inAnswerKey = true;
      continue;
    }
    if (inAnswerKey) {
      const pairs = [...line.matchAll(/(?:^|\s)(\d{1,3})\s*[.):=-]?\s*([A-F])\b/gi)];
      for (const pair of pairs) answerKey.set(Number(pair[1]), pair[2].toUpperCase());
      continue;
    }

    const inlineAnswer = line.match(INLINE_ANSWER);
    const answerOnly = line.match(/^(\d{1,3})\s*[.):=-]\s*([A-F])\s*$/i);
    if (answerOnly && current.value && current.value.options.size > 0) {
      answerKey.set(Number(answerOnly[1]), answerOnly[2].toUpperCase());
      continue;
    }
    if (inlineAnswer && current.value) {
      current.value.answer = inlineAnswer[1].toUpperCase();
      const answerText = cleanText(line.replace(INLINE_ANSWER, ' '));
      if (answerText && answerText !== current.value.prompt) current.value.prompt = cleanText(`${current.value.prompt} ${answerText}`);
      continue;
    }

    const questionMatch = line.match(QUESTION_START);
    if (questionMatch) {
      fallbackNumber += 1;
      const number = Number(questionMatch[1] ?? questionMatch[2] ?? questionMatch[3] ?? fallbackNumber);
      beginQuestion(number, questionMatch[4] ?? '');
      continue;
    }

    const optionMatch = line.match(OPTION_START);
    if (optionMatch && current.value) {
      current.value.options.set((optionMatch[1] ?? optionMatch[2]).toUpperCase(), cleanText(optionMatch[3]));
      continue;
    }

    if (!current.value) continue;
    const inlineOptions = splitInlineOptions(line);
    if (inlineOptions.options.length) {
      if (inlineOptions.prompt) current.value.prompt = cleanText(`${current.value.prompt} ${inlineOptions.prompt}`);
      for (const option of inlineOptions.options) current.value.options.set(option.letter, option.text);
    } else if (current.value.options.size) {
      const lastLetter = [...current.value.options.keys()].at(-1);
      if (lastLetter) current.value.options.set(lastLetter, cleanText(`${current.value.options.get(lastLetter)} ${line}`));
    } else {
      current.value.prompt = cleanText(`${current.value.prompt} ${line}`);
    }
  }

  return questions.flatMap((question) => {
    const letters = [...question.options.keys()].sort();
    const options = letters.map((letter) => question.options.get(letter) ?? '').filter(Boolean);
    const answer = question.answer ?? answerKey.get(question.number);
    const answerLetter = answer ? letters.indexOf(answer) : -1;
    const isMcq = options.length >= 2;
    const prompt = cleanText(question.prompt);
    if (!prompt) return [];
    return [{
      question_type: isMcq ? 'MCQ_SINGLE' as const : 'DESCRIPTIVE' as const,
      prompt,
      options: isMcq ? options : [],
      correct_index: isMcq ? answerLetter : -1,
      positive_marks: 4,
      negative_marks: isMcq ? 1 : 0,
    }];
  });
}

