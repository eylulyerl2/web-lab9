import { GENRES } from '../genres.js';

function Filters({ filters, authors, onChange }) {
  function update(name, value) {
    onChange({ ...filters, [name]: value });
  }

  return (
    <div className="filters">
      <label>
        Search
        <input
          type="search"
          value={filters.q}
          onChange={(event) => update('q', event.target.value)}
          placeholder="Title"
        />
      </label>

      <label>
        Genre
        <select value={filters.genre} onChange={(event) => update('genre', event.target.value)}>
          <option value="">All genres</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {genre}
            </option>
          ))}
        </select>
      </label>

      <label>
        Status
        <select value={filters.read} onChange={(event) => update('read', event.target.value)}>
          <option value="">All books</option>
          <option value="true">Read</option>
          <option value="false">Unread</option>
        </select>
      </label>

      <label>
        Author
        <select value={filters.author} onChange={(event) => update('author', event.target.value)}>
          <option value="">All authors</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Tag
        <input
          type="search"
          value={filters.tag}
          onChange={(event) => update('tag', event.target.value)}
          placeholder="e.g. classic"
        />
      </label>

      <label>
        Sort by
        <select value={filters.sort} onChange={(event) => update('sort', event.target.value)}>
          <option value="createdAt">Date added</option>
          <option value="title">Title</option>
          <option value="year">Year</option>
          <option value="rating">Rating</option>
        </select>
      </label>

      <label>
        Order
        <select value={filters.order} onChange={(event) => update('order', event.target.value)}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>
    </div>
  );
}

export default Filters;