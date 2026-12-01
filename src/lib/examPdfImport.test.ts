import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQuestionBankText } from './questionBankParser';

test('parses numbered MCQs and applies a trailing answer key', () => {
  const parsed = parseQuestionBankText(`
    1. Which planet is known as the Red Planet?
    A) Venus
    B) Earth
    C) Mars
    D) Jupiter

    2) What is 3 × 3?
    A. 6
    B. 9
    C. 12
    D. 18

    Answer Key
    1 - C
    2 - B
  `);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].question_type, 'MCQ_SINGLE');
  assert.equal(parsed[0].prompt, 'Which planet is known as the Red Planet?');
  assert.deepEqual(parsed[0].options, ['Venus', 'Earth', 'Mars', 'Jupiter']);
  assert.equal(parsed[0].correct_index, 2);
  assert.equal(parsed[1].correct_index, 1);
});

test('parses inline choices and an answer printed with the question', () => {
  const [question] = parseQuestionBankText('Question 7: Select the even number. (A) 3 (B) 4 (C) 5 Answer: B');
  assert.ok(question);
  assert.equal(question.prompt, 'Select the even number.');
  assert.deepEqual(question.options, ['3', '4', '5']);
  assert.equal(question.correct_index, 1);
});

test('keeps descriptive questions and flags MCQs without a key for review', () => {
  const parsed = parseQuestionBankText(`
    Q1. Explain the difference between mass and weight.
    Q2. Which quantity is measured in newtons?
    A. Mass
    B. Weight
    C. Density
    D. Volume
  `);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].question_type, 'DESCRIPTIVE');
  assert.equal(parsed[0].negative_marks, 0);
  assert.equal(parsed[1].question_type, 'MCQ_SINGLE');
  assert.equal(parsed[1].correct_index, -1);
});
