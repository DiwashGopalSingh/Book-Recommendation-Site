/**
 * Community Library Authentication System
 * Includes session helpers and account management.
 */

export interface UserPreferences {
  genres: string[];
  interests: string[];
  readingGoal?: string;
}

export interface UserProfile {
  email: string;
  name: string;
  avatar?: string;
  joinedDate?: string;
  preferences?: UserPreferences;
}

const profileKey = 'library_user';
const preferencesKey = (email: string) => 'library_preferences_' + email;

export function getCurrentUser(): UserProfile | null {
  return JSON.parse(localStorage.getItem(profileKey) || 'null');
}

function cacheProfile(user: UserProfile | null) {
  if (user) {
    localStorage.setItem(profileKey, JSON.stringify(user));
  } else {
    localStorage.removeItem(profileKey);
  }
  return user;
}

async function persistPreferences(email: string, preferences: UserPreferences, importOnly = false): Promise<UserPreferences> {
  const response = await fetch('/api/preferences', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, preferences, importOnly }),
  });
  if (!response.ok) throw new Error('Could not save your reading preferences. Please try again.');
  return (await response.json()).preferences;
}

async function restoreProfile(user: UserProfile | null) {
  try {
    if (user) {
      const key = preferencesKey(user.email);
      const legacy = localStorage.getItem(key);
      if (legacy && !user.preferences) user.preferences = await persistPreferences(user.email, JSON.parse(legacy), true);
      if (legacy && user.preferences) localStorage.removeItem(key);
    }
    cacheProfile(user);
  } catch { /* Keep legacy settings for retry if the import fails. */ }
  return user;
}

export async function loadCurrentUser() {
  const response = await fetch('/api/auth', { cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to verify session');
  const user: UserProfile | null = (await response.json()).user;
  return restoreProfile(user);
}

async function authenticate(action: string, email: string, password: string, name?: string):
  Promise<{success: boolean; user?: UserProfile; error?: string; recoveryCode?: string}> {
  let response: Response;
  try {
    response = await fetch('/api/auth', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, email: email.trim(), password, name }),
    });
  } catch {
    return { success: false, error: 'Could not reach the sign-in service. Please try again.' };
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.user) {
    return { success: false, error: data?.error || `The sign-in service returned an unexpected response (HTTP ${response.status}).` };
  }
  const user: UserProfile = data.user;
  await restoreProfile(user);
  try {
    localStorage.setItem('library_account_change', String(Date.now()));
  } catch {
    // The server session still works when browser storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user } }));
  return { success: true, user, recoveryCode: data.recoveryCode };
}

export const signInUser = (email: string, password: string) => authenticate('signin', email, password);
export const signUpUser = (name: string, email: string, password: string) => authenticate('signup', email, password, name);

export async function updateUserPreferences(profile: UserProfile, preferences: UserPreferences) {
  const saved = await persistPreferences(profile.email, preferences);
  const user = { ...profile, preferences: saved };
  try { cacheProfile(user); } catch { /* Account settings are already saved. */ }
  window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user } }));
  window.dispatchEvent(new CustomEvent('preferences-updated', { detail: { preferences: saved } }));
  return saved;
}

export async function logoutUser() {
  const response = await fetch('/api/auth', { method: 'DELETE' });
  if (!response.ok) throw new Error('Sign-out failed');
  cacheProfile(null);
  localStorage.setItem('library_account_change', String(Date.now()));
  window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: null } }));
}
