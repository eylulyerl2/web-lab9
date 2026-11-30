function Pagination({ page, total, pageSize, disabled, onPageChange }) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {pageCount} ({total} {total === 1 ? 'book' : 'books'})
      </span>
      <button type="button" disabled={disabled || page >= pageCount} onClick={() => onPageChange(page + 1)}>
        Next
      </button>
    </nav>
  );
}

export default Pagination;