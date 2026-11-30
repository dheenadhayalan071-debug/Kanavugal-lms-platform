// @ts-nocheck
// The service-role key stays inside this function; browser clients never receive it.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PROJECT_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const PUBLIC_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const APP_ORIGINS = new Set([
  'https://kanavugal-lms-platform-wine.vercel.app',
  'https://kanavugal-lms-plat-git-3e56f9-dheenadhayalan071-debugs-projects.vercel.app',
  'http://localhost:3000',
]);
const LOGIN_DOMAIN = 'accounts.kanavugal.invalid';
const USERNAME_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROLE_PREFIX = { STUDENT: 'STU', TEACHER: 'TCH', PARENT: 'PAR' } as const;

function json(body: unknown, status = 200, origin = '') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
      'vary': 'Origin',
    },
  });
}
function newUsername(role: keyof typeof ROLE_PREFIX) {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const suffix = [...bytes].map((byte) => USERNAME_ALPHABET[byte % USERNAME_ALPHABET.length]).join('');
  return `${ROLE_PREFIX[role]}-${suffix}`;
}
function validPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 72;
}

Deno.serve(async (request: Request) => {
  const requestedOrigin = request.headers.get('origin') ?? '';
  const origin = APP_ORIGINS.has(requestedOrigin) ? requestedOrigin : '';
  if (request.method === 'OPTIONS') return new Response('ok', { headers: {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'vary': 'Origin',
  } });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin);
  if (!origin) return json({ error: 'origin_not_allowed', message: 'This website is not allowed to manage accounts.' }, 403);
  if (!PROJECT_URL || !SERVICE_ROLE_KEY || !PUBLIC_KEY) return json({ error: 'server_not_configured', message: 'Account service is not configured.' }, 503, origin);

  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return json({ error: 'unauthorized' }, 401, origin);
  const callerClient = createClient(PROJECT_URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user: caller }, error: authError } = await callerClient.auth.getUser(token);
  if (authError || !caller || caller.email_confirmed_at == null) return json({ error: 'unauthorized' }, 401, origin);
  const { data: callerProfile, error: profileError } = await callerClient
    .from('profiles').select('role,status').eq('id', caller.id).maybeSingle();
  if (profileError || callerProfile?.role !== 'ADMIN' || callerProfile?.status !== 'APPROVED') {
    return json({ error: 'forbidden', message: 'Approved administrator access is required.' }, 403, origin);
  }

  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400, origin); }
  const service = createClient(PROJECT_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const action = input.action;

  if (action === 'reset_password') {
    const userId = typeof input.user_id === 'string' ? input.user_id : '';
    const password = input.password;
    if (!userId || !validPassword(password)) return json({ error: 'invalid_password', message: 'Enter a password between 8 and 72 characters.' }, 400, origin);
    const { data: target, error: targetError } = await service.from('profiles').select('role,username').eq('id', userId).maybeSingle();
    if (targetError || !target || target.role === 'ADMIN') return json({ error: 'account_not_resettable', message: 'Only an existing student, teacher or parent account can be reset here.' }, 400, origin);
    const { error: updateError } = await service.auth.admin.updateUserById(userId, { password });
    if (updateError) {
      console.error('Local account password reset failed', updateError.message);
      return json({ error: 'password_reset_failed', message: 'The password could not be changed. Try again.' }, 500, origin);
    }
    const { error: auditError } = await service.from('audit_events').insert({
      actor_id: caller.id, action: 'profile.password_reset', entity_type: 'profile', entity_id: userId,
      details: { username: target.username },
    });
    if (auditError) console.error('Password reset audit record failed', auditError.message);
    return json({ ok: true }, 200, origin);
  }

  if (action !== 'create') return json({ error: 'invalid_action' }, 400, origin);
  const role = typeof input.role === 'string' ? input.role : '';
  if (!Object.prototype.hasOwnProperty.call(ROLE_PREFIX, role)) return json({ error: 'invalid_role', message: 'Choose Student, Teacher or Parent.' }, 400, origin);
  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const password = input.password;
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const branchId = typeof input.branch_id === 'string' && input.branch_id ? input.branch_id : null;
  const classLevel = typeof input.class_level === 'string' ? input.class_level.trim() : '';
  const academicTrack = typeof input.academic_track === 'string' ? input.academic_track.trim() : '';
  if (!fullName || fullName.length > 120) return json({ error: 'invalid_name', message: 'Enter a name of 1–120 characters.' }, 400, origin);
  if (!validPassword(password)) return json({ error: 'invalid_password', message: 'Enter a password between 8 and 72 characters.' }, 400, origin);
  if (phone.length > 32 || classLevel.length > 40 || academicTrack.length > 80) return json({ error: 'invalid_profile_details', message: 'Check the phone, class and academic track lengths.' }, 400, origin);

  // No email is sent. Supabase Auth gets a reserved, non-deliverable identity so
  // the person can sign in with their generated username and password.
  let created: { user: { id: string } } | null = null;
  let username = '';
  let lastCreateError: { message: string } | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    username = newUsername(role as keyof typeof ROLE_PREFIX);
    const result = await service.auth.admin.createUser({
      email: `${username.toLowerCase()}@${LOGIN_DOMAIN}`,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (result.data.user) { created = { user: result.data.user }; break; }
    lastCreateError = result.error;
    const message = result.error?.message.toLowerCase() ?? '';
    if (!message.includes('already') && !message.includes('duplicate')) break;
  }
  if (!created) {
    console.error('Local account creation failed', lastCreateError?.message);
    return json({ error: 'account_creation_failed', message: 'The account could not be created. Check the details and try again.' }, 400, origin);
  }

  const { error: profileUpdateError } = await service.from('profiles').update({
    username,
    full_name: fullName,
    phone: phone || null,
    role,
    status: 'APPROVED',
    branch_id: branchId,
    class_level: classLevel || null,
    academic_track: academicTrack || null,
  }).eq('id', created.user.id);
  if (profileUpdateError) {
    console.error('Local account profile setup failed', profileUpdateError.message);
    await service.auth.admin.deleteUser(created.user.id);
    return json({ error: 'profile_setup_failed', message: 'Account setup did not finish. No usable account was kept; try again.' }, 500, origin);
  }

  const { error: auditError } = await service.from('audit_events').insert({
    actor_id: caller.id,
    action: 'profile.created_local_account',
    entity_type: 'profile',
    entity_id: created.user.id,
    details: { username, role, branch_id: branchId },
  });
  if (auditError) console.error('Local account audit record failed', auditError.message);
  return json({ ok: true, username, user_id: created.user.id }, 200, origin);
});
