const API_URL = import.meta.env.VITE_API_URL;

// An error answered by the API. "details" holds one message per failing field (for a 400 validation error).
export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// The current token and the function to call when the API rejects it.
// AuthContext sets both; components never touch the token themselves.
let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Shared helper for every request to the API. Returns the parsed body and the response headers.
// When a token exists it is sent as "Authorization: Bearer <token>".
export async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  const options = { method, signal, headers };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  // Remember which token this request was sent with: only a 401 for a token we actually sent
  // means "your session is over". A 401 from the login form (no token) is just a wrong password.
  const sentToken = authToken;
  if (sentToken) {
    headers.Authorization = `Bearer ${sentToken}`;
  }

  const response = await fetch(`${API_URL}${path}`, options);

  if (response.status === 401 && sentToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  if (response.status === 204) {
    return { data: null, headers: response.headers };
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `Request failed with status ${response.status}`,
      response.status,
      Array.isArray(data?.details) ? data.details : []
    );
  }

  return { data, headers: response.headers };
}