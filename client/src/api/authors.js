import { request } from './request.js';

function authorPath(id) {
  return `/api/authors/${encodeURIComponent(id)}`;
}

export async function getAuthors(signal) {
  const { data } = await request('/api/authors', { signal });
  return data;
}

export async function createAuthor(author) {
  const { data } = await request('/api/authors', { method: 'POST', body: author });
  return data;
}

// Only an administrator may do this; anyone else gets the server's 403.
export async function updateAuthor(id, changes) {
  const { data } = await request(authorPath(id), { method: 'PATCH', body: changes });
  return data;
}

// Only an administrator may do this as well (403 otherwise, 409 while the author has books).
export async function deleteAuthor(id) {
  await request(authorPath(id), { method: 'DELETE' });
}