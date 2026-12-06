import { useState } from 'react';
import { useAuth } from '../useAuth.js';
import ErrorMessage from './ErrorMessage.jsx';

// "born" is optional: an empty field means "no year".
function toBorn(value) {
  return value === '' ? null : Number(value);
}

function AuthorPanel({ authors, onCreate, onUpdate, onDelete }) {
  const { user } = useAuth();
  // Only decides which buttons are shown. The server checks the role again on every request,
  // so changing the role in localStorage only shows the buttons; the request still gets a 403.
  const isAdmin = user?.role === 'admin';

  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    // "born" is only sent when the field is filled in.
    const author = born === '' ? { name } : { name, born: Number(born) };

    try {
      await onCreate(author);
      setName('');
      setBorn('');
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(author) {
    setError(null);
    setEditing({ id: author.id, name: author.name, born: author.born ? String(author.born) : '' });
  }

  async function handleSave(event, author) {
    event.preventDefault();
    setBusyId(author.id);
    setError(null);
    try {
      await onUpdate(author, { name: editing.name, born: toBorn(editing.born) });
      setEditing(null);
    } catch (err) {
      // For example the 403 for a non-admin, a 400 for an invalid year or a 409 for a duplicate name.
      setError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(author) {
    if (!window.confirm(`Delete author "${author.name}"?`)) return;

    setBusyId(author.id);
    setError(null);
    try {
      await onDelete(author);
    } catch (err) {
      // For example the 409 when the author still has books, or the 403 for a non-admin.
      setError(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="author-panel">
      <h2>Authors</h2>

      <form className="author-form" onSubmit={handleSubmit}>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} />
        </label>
        <label>
          Born (optional)
          <input type="number" value={born} onChange={(event) => setBorn(event.target.value)} />
        </label>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : 'Add author'}
        </button>
      </form>

      {!isAdmin && <p className="hint">Only an administrator can edit or delete authors.</p>}

      <ErrorMessage error={error} />

      <ul className="author-list">
        {authors.map((author) =>
          editing?.id === author.id ? (
            <li key={author.id}>
              <form className="author-edit" onSubmit={(event) => handleSave(event, author)}>
                <input
                  aria-label="Edit name"
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  required
                  maxLength={100}
                />
                <input
                  aria-label="Edit born year"
                  type="number"
                  value={editing.born}
                  onChange={(event) => setEditing({ ...editing, born: event.target.value })}
                />
                <button type="submit" disabled={busyId === author.id}>
                  Save
                </button>
                <button type="button" onClick={() => setEditing(null)} disabled={busyId === author.id}>
                  Cancel
                </button>
              </form>
            </li>
          ) : (
            <li key={author.id}>
              <span>
                {author.name}
                {author.born ? ` (${author.born})` : ''}
              </span>
              {isAdmin && (
                <span className="author-buttons">
                  <button type="button" disabled={busyId === author.id} onClick={() => startEdit(author)}>
                    Edit
                  </button>
                  <button type="button" disabled={busyId === author.id} onClick={() => handleDelete(author)}>
                    Delete
                  </button>
                </span>
              )}
            </li>
          )
        )}
      </ul>
    </section>
  );
}

export default AuthorPanel;