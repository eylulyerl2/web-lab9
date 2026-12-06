import { useEffect, useState } from 'react';
import { createBook, deleteBook, getBooks, getStats, replaceBook, updateBook } from '../api/books.js';
import { createAuthor, deleteAuthor, getAuthors, updateAuthor } from '../api/authors.js';
import Filters from '../components/Filters.jsx';
import BookList from '../components/BookList.jsx';
import BookForm from '../components/BookForm.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import AuthorPanel from '../components/AuthorPanel.jsx';
import Pagination from '../components/Pagination.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import UserBar from '../components/UserBar.jsx';

const INITIAL_FILTERS = { q: '', genre: '', read: '', author: '', tag: '', sort: 'createdAt', order: 'asc' };
const PAGE_SIZE = 5;

function BooksPage() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [list, setList] = useState({ key: null, error: null, books: [], total: 0 });
  const [stats, setStats] = useState({ data: null, error: null });
  const [authors, setAuthors] = useState({ data: [], error: null });
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingBook, setEditingBook] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Identifies the request that matches the current filters, page and refresh count.
  const requestKey = `${JSON.stringify(filters)}#${page}#${refreshKey}`;
  const loading = list.key !== requestKey;

  // Load the list whenever the filters or the page change, or after a successful change.
  useEffect(() => {
    const controller = new AbortController();

    getBooks({ ...filters, page, limit: PAGE_SIZE }, controller.signal)
      .then(({ books, total }) => {
        setList({ key: requestKey, error: null, books, total });
        // The page became empty (for example after deleting its last book): go back to the last page.
        if (books.length === 0 && total > 0 && page > 1) {
          setPage(Math.ceil(total / PAGE_SIZE));
        }
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setList({ key: requestKey, error: error.message, books: [], total: 0 });
      });

    // Cancel the old request so a slow, stale response can never overwrite a newer one.
    return () => controller.abort();
  }, [filters, page, refreshKey, requestKey]);

  // Load the statistics on start and after every successful change.
  useEffect(() => {
    const controller = new AbortController();

    getStats(controller.signal)
      .then((data) => setStats({ data, error: null }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setStats({ data: null, error: error.message });
      });

    return () => controller.abort();
  }, [refreshKey]);

  // Load the authors (for the selects) on start and after every successful change.
  useEffect(() => {
    const controller = new AbortController();

    getAuthors(controller.signal)
      .then((data) => setAuthors({ data, error: null }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setAuthors({ data: [], error: error.message });
      });

    return () => controller.abort();
  }, [refreshKey]);

  // New filters give a new result, so start again on the first page.
  function handleFiltersChange(nextFilters) {
    setFilters(nextFilters);
    setPage(1);
  }

  function refresh() {
    setRefreshKey((key) => key + 1);
  }

  async function handleCreate(book) {
    await createBook(book);
    refresh();
  }

  async function handleReplace(book) {
    await replaceBook(editingBook.id, book);
    setEditingBook(null);
    refresh();
  }

  async function handleCreateAuthor(author) {
    await createAuthor(author);
    refresh();
  }

    async function handleUpdateAuthor(author, changes) {
    await updateAuthor(author.id, changes);
    // Book cards show the author's name, so reload them too.
    refresh();
  }

  async function handleDeleteAuthor(author) {
    await deleteAuthor(author.id);
    // Do not keep filtering by an author who no longer exists.
    if (filters.author === author.id) {
      handleFiltersChange({ ...filters, author: '' });
    }
    refresh();
  }

  async function runAction(book, action) {
    setBusyId(book.id);
    setActionError(null);
    try {
      await action();
      refresh();
    } catch (error) {
      setActionError({ title: book.title, error });
    } finally {
      setBusyId(null);
    }
  }

  function handleToggleRead(book) {
    const changes = book.read ? { read: false, rating: null } : { read: true };
    runAction(book, () => updateBook(book.id, changes));
  }

  function handleRate(book, value) {
    const rating = value === '' ? null : Number(value);
    runAction(book, () => updateBook(book.id, { rating }));
  }

  function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}"?`)) return;
    runAction(book, async () => {
      await deleteBook(book.id);
      if (editingBook?.id === book.id) {
        setEditingBook(null);
      }
    });
  }

  return (
    <div className="app">
      <header className="page-header">
        <h1>Reading List</h1>
        <UserBar />
      </header>
      <StatsPanel stats={stats.data} error={stats.error} />

      <main className="layout">
        <section className="books">
          <Filters filters={filters} authors={authors.data} onChange={handleFiltersChange} />
          {authors.error && <p className="error">Could not load authors: {authors.error}</p>}
          {actionError && <ErrorMessage error={actionError.error} prefix={`"${actionError.title}": `} />}
          <BookList
            loading={loading}
            error={list.error}
            books={list.books}
            busyId={busyId}
            onToggleRead={handleToggleRead}
            onRate={handleRate}
            onEdit={setEditingBook}
            onDelete={handleDelete}
          />
          {!list.error && list.total > 0 && (
            <Pagination
              page={page}
              total={list.total}
              pageSize={PAGE_SIZE}
              disabled={loading}
              onPageChange={setPage}
            />
          )}
        </section>

        <aside className="sidebar">
          {editingBook ? (
            <BookForm
              key={editingBook.id}
              book={editingBook}
              authors={authors.data}
              onSubmit={handleReplace}
              onCancel={() => setEditingBook(null)}
            />
          ) : (
            <BookForm key="new" authors={authors.data} onSubmit={handleCreate} />
          )}
                    <AuthorPanel
            authors={authors.data}
            onCreate={handleCreateAuthor}
            onUpdate={handleUpdateAuthor}
            onDelete={handleDeleteAuthor}
          />
        </aside>
      </main>
    </div>
  );
}

export default BooksPage;