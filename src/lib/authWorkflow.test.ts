import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, validateInviteDraft, validatePasswordPair } from './authWorkflow';

test('normalizes email without changing its identity', () => {
  assert.equal(normalizeEmail('  Teacher@Academy.org  '), 'teacher@academy.org');
});

test('accepts a valid invited student profile', () => {
  assert.equal(validateInviteDraft({ email: 'student@example.org', full_name: 'Student One', role: 'STUDENT', class_level: '12', academic_track: 'NEET' }), null);
});

test('rejects malformed emails, empty/oversized names, and non-invitable admin role', () => {
  assert.match(validateInviteDraft({ email: 'no-at-sign', full_name: 'Person', role: 'STUDENT' }) ?? '', /email/i);
  assert.match(validateInviteDraft({ email: 'person@example.org', full_name: ' ', role: 'STUDENT' }) ?? '', /name/i);
  assert.match(validateInviteDraft({ email: 'person@example.org', full_name: 'Person', role: 'ADMIN' }) ?? '', /only student/i);
});

test('bounds optional academic placement fields', () => {
  assert.match(validateInviteDraft({ email: 'person@example.org', full_name: 'Person', role: 'STUDENT', class_level: 'x'.repeat(41) }) ?? '', /Class/i);
  assert.match(validateInviteDraft({ email: 'person@example.org', full_name: 'Person', role: 'STUDENT', academic_track: 'x'.repeat(81) }) ?? '', /track/i);
});

test('requires a matching password of at least eight characters', () => {
  assert.match(validatePasswordPair('short', 'short') ?? '', /8 characters/i);
  assert.match(validatePasswordPair('a-secure-password', 'different') ?? '', /do not match/i);
  assert.equal(validatePasswordPair('a-secure-password', 'a-secure-password'), null);
});
