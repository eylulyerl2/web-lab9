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

// Shared helper for every request to the API. Returns the parsed body and the response headers.
export async function request(path, { method = 'GET', body, signal } = {}) {
  const options = { method, signal };

  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_URL}${path}`, options);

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