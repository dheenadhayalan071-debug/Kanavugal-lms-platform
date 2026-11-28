// @ts-nocheck
// Supabase Edge Function. The service-role key is read only inside the function runtime.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PROJECT_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const PUBLIC_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const APP_ORIGINS = new Set([
  'https://kanavugal-lms-platform-wine.vercel.app',
  'https://kanavugal-lms-plat-git-3e56f9-dheenadhayalan071-debugs-projects.vercel.app',
  'http://localhost:3000',
]);
const ALLOWED_ROLES = new Set(['STUDENT', 'TEACHER', 'PARENT']);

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
  if (!origin) return json({ error: 'origin_not_allowed', message: 'This website is not allowed to invite accounts.' }, 403);
  if (!PROJECT_URL || !SERVICE_ROLE_KEY || !PUBLIC_KEY) return json({ error: 'server_not_configured', message: 'Invitation service is not configured.' }, 503, origin);

  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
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
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const role = typeof input.role === 'string' ? input.role : '';
  const branchId = typeof input.branch_id === 'string' && input.branch_id ? input.branch_id : null;
  const classLevel = typeof input.class_level === 'string' ? input.class_level.trim() : '';
  const academicTrack = typeof input.academic_track === 'string' ? input.academic_track.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'invalid_email', message: 'Enter a valid email address.' }, 400, origin);
  if (!fullName || fullName.length > 120) return json({ error: 'invalid_name', message: 'Enter a name of 1–120 characters.' }, 400, origin);
  if (!ALLOWED_ROLES.has(role)) return json({ error: 'invalid_role', message: 'Only student, teacher, and parent invitations are available.' }, 400, origin);
  if (classLevel.length > 40 || academicTrack.length > 80) return json({ error: 'invalid_academic_details' }, 400, origin);

  const service = createClient(PROJECT_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const redirectTo = `${origin}/auth/accept`;
  const { data: invited, error: inviteError } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { full_name: fullName },
  });
  if (inviteError || !invited.user) {
    console.error('Supabase invite failed', inviteError?.message);
    return json({ error: 'invite_failed', message: 'The invitation could not be sent. Confirm the address and email-delivery settings.' }, 400, origin);
  }

  // Auth trigger creates a PENDING/STUDENT profile. Apply the administrator-selected
  // non-admin role and academy placement server-side; clients cannot set these values.
  const { error: updateError } = await service.from('profiles').update({
    email,
    full_name: fullName,
    role,
    status: 'PENDING',
    branch_id: branchId,
    class_level: classLevel || null,
    academic_track: academicTrack || null,
  }).eq('id', invited.user.id);
  if (updateError) {
    console.error('Invited profile provisioning failed', updateError.message);
    return json({ error: 'profile_provisioning_failed', message: 'The invite was created but its profile needs administrator follow-up.' }, 500, origin);
  }
  const { error: auditError } = await service.from('audit_events').insert({
    actor_id: caller.id,
    action: 'profile.invited',
    entity_type: 'profile',
    entity_id: invited.user.id,
    details: { email, role, branch_id: branchId },
  });
  if (auditError) console.error('Invite audit record failed', auditError.message);
  return json({ ok: true, user_id: invited.user.id }, 200, origin);
});
