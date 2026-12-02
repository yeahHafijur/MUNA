import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  PackageOpen,
} from "lucide-react";

export function VendorError({ error, onRetry }) {
  return (
    <div className="vendor-state" role="alert">
      <strong>{error?.message || "Could not load this section"}</strong>
      <button className="vendor-button" onClick={onRetry}>
        <RefreshCw size={16} />
        Retry
      </button>
    </div>
  );
}

export function VendorEmpty({ title = "Nothing here yet", children }) {
  return (
    <div className="vendor-state">
      <PackageOpen size={26} />
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function VendorPagination({ pagination, onPage, busy }) {
  if (!pagination || !pagination.total) return null;
  const { page, pages, limit, total } = pagination;
  return (
    <div className="vendor-pagination">
      <span>
        {Math.min((page - 1) * limit + 1, total)}-
        {Math.min(page * limit, total)} of {total}
      </span>
      <div>
        <button
          className="vendor-icon"
          title="Previous page"
          aria-label="Previous page"
          disabled={busy || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <span>
          Page {page} of {Math.max(1, pages)}
        </span>
        <button
          className="vendor-icon"
          title="Next page"
          aria-label="Next page"
          disabled={busy || page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
