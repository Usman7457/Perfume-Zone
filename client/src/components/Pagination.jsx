import { useEffect, useMemo, useState } from 'react';

/**
 * Reusable client-side pagination helper for dashboard tables.
 * Resets to page 1 whenever resetKey changes and clamps if total shrinks.
 */
export function useTablePagination(items = [], pageSize = 12, resetKey = '') {
  const [page, setPage] = useState(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const pageItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex]
  );

  return {
    page: safePage,
    setPage,
    pageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    pageItems
  };
}

/**
 * Compact, responsive pagination bar with range summary and page numbers.
 */
export default function Pagination({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  itemLabel = 'items',
  scrollTargetRef = null
}) {
  if (!totalItems || totalPages <= 1) return null;

  const goTo = (nextPage) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    if (clamped === page) return;
    onPageChange(clamped);
    if (scrollTargetRef?.current) {
      scrollTargetRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Build compact page number list with ellipses for long catalogs
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push('...');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (page < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }

  return (
    <div className="admin-pagination" role="navigation" aria-label={`${itemLabel} pagination`}>
      <span className="admin-pagination-info">
        Showing <strong>{startIndex + 1}–{endIndex}</strong> of <strong>{totalItems}</strong> {itemLabel}
      </span>

      <div className="admin-pagination-controls">
        <button
          type="button"
          className="admin-page-btn"
          disabled={page <= 1}
          onClick={() => goTo(page - 1)}
          aria-label="Previous page"
        >
          ← Prev
        </button>

        {pages.map((p, idx) =>
          p === '...' ? (
            <span key={`dots-${idx}`} className="admin-page-dots" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className={`admin-page-btn ${p === page ? 'active' : ''}`}
              aria-current={p === page ? 'page' : undefined}
              onClick={() => goTo(p)}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          className="admin-page-btn"
          disabled={page >= totalPages}
          onClick={() => goTo(page + 1)}
          aria-label="Next page"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
