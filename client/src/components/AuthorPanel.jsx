import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

function AuthorPanel({ authors, onCreate, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    // "born" is optional, so it is only sent when the field is filled in.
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

  async function handleDelete(author) {
    if (!window.confirm(`Delete author "${author.name}"?`)) return;

    setBusyId(author.id);
    setError(null);
    try {
      await onDelete(author);
    } catch (err) {
      // For example the 409 when the author still has books.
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

      <ErrorMessage error={error} />

      <ul className="author-list">
        {authors.map((author) => (
          <li key={author.id}>
            <span>
              {author.name}
              {author.born ? ` (${author.born})` : ''}
            </span>
            <button type="button" disabled={busyId === author.id} onClick={() => handleDelete(author)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default AuthorPanel;