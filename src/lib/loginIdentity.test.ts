import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loginIdToAuthEmail, validateAdminPasswordReset, validateLocalAccountDraft } from './loginIdentity';

describe('local account login identities', () => {
  it('maps generated usernames to a non-deliverable auth identity and preserves legacy email logins', () => {
    assert.equal(loginIdToAuthEmail(' STU-AB23CD '), 'stu-ab23cd@accounts.kanavugal.invalid');
    assert.equal(loginIdToAuthEmail(' OWNER@EXAMPLE.COM '), 'owner@example.com');
  });

  it('validates local account name, supported roles, and matching permanent password', () => {
    const valid = { full_name: 'A Student', role: 'STUDENT', password: 'classroom-2026', confirm_password: 'classroom-2026' };
    assert.equal(validateLocalAccountDraft(valid), null);
    assert.match(validateLocalAccountDraft({ ...valid, role: 'ADMIN' }) ?? '', /Student, Teacher or Parent/);
    assert.match(validateLocalAccountDraft({ ...valid, confirm_password: 'different' }) ?? '', /do not match/);
    assert.match(validateLocalAccountDraft({ ...valid, password: 'short', confirm_password: 'short' }) ?? '', /8 and 72/);
  });

  it('validates admin-set password changes', () => {
    assert.equal(validateAdminPasswordReset('newpassword1', 'newpassword1'), null);
    assert.match(validateAdminPasswordReset('short', 'short') ?? '', /8 and 72/);
    assert.match(validateAdminPasswordReset('long-enough', 'not-the-same') ?? '', /do not match/);
  });
});
