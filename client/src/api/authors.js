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

export async function deleteAuthor(id) {
  await request(authorPath(id), { method: 'DELETE' });
}