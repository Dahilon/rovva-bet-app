const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// The Supabase SDK is a large dependency, so it loads on first use instead of with the app shell,
// and not at all when authentication is not configured.
let clientPromise = null;
export function getSupabase() {
  if (!supabaseConfigured) return Promise.resolve(null);
  clientPromise ||= import('@supabase/supabase-js').then(({ createClient }) => createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }));
  return clientPromise;
}

export async function signInWithProvider(provider) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

async function requireSupabase() {
  const client = await getSupabase();
  if (!client) throw new Error('Phone authentication is not configured for this app.');
  return client;
}

export async function signUpWithPhone(phone, password, fullName) {
  const client = await requireSupabase();
  const { data, error } = await client.auth.signUp({ phone, password, options: { channel: 'sms', data: { full_name: fullName } } });
  if (error) throw error;
  if (data.session && !data.user?.phone_confirmed_at) {
    await client.auth.signOut();
    throw new Error('Phone confirmation must be enabled in Supabase before signup can be used.');
  }
  return data;
}

export async function signInWithPhone(phone, password) {
  const client = await requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({ phone, password });
  if (error) throw error;
  return data.session;
}

export async function verifyPhoneCode(phone, token) {
  const client = await requireSupabase();
  const { data, error } = await client.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  return data.session;
}

export async function resendPhoneCode(phone) {
  const client = await requireSupabase();
  const { error } = await client.auth.resend({ phone, type: 'sms' });
  if (error) throw error;
}

export async function getAuthSession() {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signOut() {
  const supabase = await getSupabase();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}

export async function subscribeToAuthChanges(callback) {
  const supabase = await getSupabase();
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}
