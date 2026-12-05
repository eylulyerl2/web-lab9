import { request } from './request.js';

// Returns { token, user }. The password is only sent in the request body, never in a URL or a log.
export async function login(email, password) {
  const { data } = await request('/api/auth/login', { method: 'POST', body: { email, password } });
  return data;
}

// Returns the new user (without any hash). Registration does not log in: the caller logs in afterwards.
export async function register(email, password) {
  const { data } = await request('/api/auth/register', { method: 'POST', body: { email, password } });
  return data;
}

// The user the current token belongs to.
export async function getMe(signal) {
  const { data } = await request('/api/me', { signal });
  return data;
}