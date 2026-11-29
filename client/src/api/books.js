import { request } from './request.js';

function bookPath(id) {
  return `/api/books/${encodeURIComponent(id)}`;
}

// Returns one page of books and the total number of matching books (from the X-Total-Count header).
export async function getBooks(params, signal) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== '' && value !== undefined && value !== null) {
      search.set(name, value);
    }
  }
  const query = search.toString();

  const { data, headers } = await request(`/api/books${query ? `?${query}` : ''}`, { signal });
  return { books: data, total: Number(headers.get('X-Total-Count') ?? data.length) };
}

export async function getStats(signal) {
  const { data } = await request('/api/stats', { signal });
  return data;
}

export async function createBook(book) {
  const { data } = await request('/api/books', { method: 'POST', body: book });
  return data;
}

export async function replaceBook(id, book) {
  const { data } = await request(bookPath(id), { method: 'PUT', body: book });
  return data;
}

export async function updateBook(id, changes) {
  const { data } = await request(bookPath(id), { method: 'PATCH', body: changes });
  return data;
}

export async function deleteBook(id) {
  await request(bookPath(id), { method: 'DELETE' });
}