import { useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Pencil,
  Trash2,
  Plus,
  Tags,
  Search,
  Warehouse,
  Package,
} from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../../components/ui/Modal";
import VendorProductEditor from "../../components/vendor/VendorProductEditor";
import VendorCategories from "../../components/vendor/VendorCategories";
import {
  VendorEmpty,
  VendorError,
  VendorPagination,
} from "../../components/vendor/VendorPrimitives";
import {
  fetchVendorJSON,
  vendorFilters,
  vendorPageNumber,
  invalidateVendorWorkspace,
  categoryName,
  money,
} from "../../utils/vendorWorkspace";
import { optimizeImage } from "../../utils/imageUtils";

export default function VendorMenu() {
  const { shop } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const [editor, setEditor] = useState(null);
  const [showCategories, setShowCategories] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const page = vendorPageNumber(params.get("page"));
  const search = (params.get("q") || "").slice(0, 100);
  const status = params.get("status") || "all";
  const categoryId = params.get("categoryId") || "";
  const query = new URLSearchParams({
    paginated: "true",
    page,
    limit: 24,
    status,
  });
  if (search) query.set("search", search);
  if (categoryId) query.set("categoryId", categoryId);
  const catalog = useQuery({
    queryKey: ["vendor-catalog", shop._id, query.toString()],
    queryFn: ({ signal }) =>
      fetchVendorJSON("/api/products/vendor/catalog?" + query, { signal }),
    refetchOnWindowFocus: true,
  });
  const categories = catalog.data?.categories || [];
  const update = (changes) => setParams(vendorFilters(params, changes));
  const refresh = () => invalidateVendorWorkspace(client, "catalog");
  const toggleStock = async (product) => {
    if (lock.current) return;
    lock.current = true;
    setBusyId(product._id);
    try {
      await fetchVendorJSON("/api/products/" + product._id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inStock: !product.inStock }),
      });
      await refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      lock.current = false;
      setBusyId(null);
    }
  };
  const remove = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusyId(deleting._id);
    setError("");
    try {
      await fetchVendorJSON("/api/products/" + deleting._id, {
        method: "DELETE",
      });
      await refresh();
      setDeleting(null);
      toast.success("Item deleted");
    } catch (error) {
      setError(error.message);
    } finally {
      lock.current = false;
      setBusyId(null);
    }
  };
  return (
    <>
      <div className="vendor-section-heading">
        <h2 className="vendor-section-title">
          Products{" "}
          <span className="vendor-status">
            {catalog.data?.pagination.total ?? "-"}
          </span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            className="vendor-button"
            disabled={!catalog.data}
            onClick={() => setShowCategories(true)}
          >
            <Tags size={16} />
            Categories
          </button>
          <Link className="vendor-button" to="/vendor/import">
            <Warehouse size={16} />
            Godown import
          </Link>
          <button
            className="vendor-button primary"
            disabled={!catalog.data}
            onClick={() => setEditor({})}
          >
            <Plus size={16} />
            Add item
          </button>
        </div>
      </div>
      <form
        className="vendor-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          update({ q: new FormData(event.currentTarget).get("q") });
        }}
      >
        <label className="vendor-search" key={search}>
          Search
          <div>
            <Search size={17} />
            <input
              aria-label="Search catalogue"
              name="q"
              defaultValue={search}
              maxLength={100}
              placeholder="Item name"
            />
          </div>
        </label>
        <label className="vendor-field">
          Status
          <select
            aria-label="Catalogue status"
            value={status}
            onChange={(event) => update({ status: event.target.value })}
          >
            {[
              ["all", "All items"],
              ["in_stock", "In stock"],
              ["out_of_stock", "Out of stock"],
              ["pending", "Awaiting approval"],
              ["rejected", "Rejected"],
              ["hidden", "Hidden by platform"],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="vendor-field">
          Category
          <select
            aria-label="Catalogue category"
            value={categoryId}
            onChange={(event) => update({ categoryId: event.target.value })}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category._id} value={category._id}>
                {category.name} ({category.count})
              </option>
            ))}
          </select>
        </label>
        <button className="vendor-button" type="submit">
          <Search size={16} />
          Search
        </button>
        {(search || status !== "all" || categoryId) && (
          <button
            className="vendor-button"
            type="button"
            onClick={() => setParams({})}
          >
            Clear filters
          </button>
        )}
      </form>
      {catalog.isPending ? (
        <div className="vendor-state" role="status">
          Loading catalogue...
        </div>
      ) : catalog.isError ? (
        <VendorError error={catalog.error} onRetry={() => catalog.refetch()} />
      ) : (
        <>
          {!catalog.data.products.length && (
            <VendorEmpty
              title={
                page > 1
                  ? "No items on this page"
                  : "No items match these filters"
              }
            >
              {page > 1 ? (
                <button
                  className="vendor-button"
                  onClick={() => update({ page: 1 })}
                >
                  First page
                </button>
              ) : (
                <Link className="vendor-button" to="/vendor/import">
                  Godown import
                </Link>
              )}
            </VendorEmpty>
          )}
          <div className="vendor-product-grid">
            {catalog.data.products.map((product) => (
              <article className="vendor-product" key={product._id}>
                <div className="vendor-product-image">
                  {product.image ? (
                    <img
                      src={optimizeImage(product.image, 320)}
                      alt={product.name}
                      loading="lazy"
                    />
                  ) : (
                    <Package size={32} color="#a1aaa3" />
                  )}
                </div>
                <div className="vendor-product-body">
                  <h3>{product.name}</h3>
                  <p>
                    {product.quantity || "Single item"} ·{" "}
                    {categoryName(product.category, categories)}
                  </p>
                  <div className="vendor-product-badges">
                    {product.approvalStatus !== "approved" && (
                      <span
                        className={"vendor-status " + product.approvalStatus}
                      >
                        {product.approvalStatus === "pending"
                          ? "Awaiting approval"
                          : "Rejected"}
                      </span>
                    )}
                    {product.isHidden && (
                      <span className="vendor-status">Hidden by platform</span>
                    )}
                  </div>
                  <strong>{money(product.price)}</strong>
                  <label className="vendor-switch">
                    <input
                      type="checkbox"
                      aria-label={"In stock: " + product.name}
                      checked={product.inStock}
                      disabled={!!busyId}
                      onChange={() => toggleStock(product)}
                    />
                    {busyId === product._id
                      ? "Updating..."
                      : product.inStock
                        ? "In stock"
                        : "Out of stock"}
                  </label>
                  <div className="vendor-product-actions">
                    <span />
                    <div>
                      <button
                        className="vendor-icon"
                        title={"Edit " + product.name}
                        aria-label={"Edit " + product.name}
                        disabled={!!busyId}
                        onClick={() => setEditor(product)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="vendor-icon"
                        title={"Delete " + product.name}
                        aria-label={"Delete " + product.name}
                        disabled={!!busyId}
                        onClick={() => {
                          setDeleting(product);
                          setError("");
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <VendorPagination
            pagination={catalog.data.pagination}
            busy={catalog.isFetching}
            onPage={(page) => update({ page })}
          />
        </>
      )}
      {editor && (
        <VendorProductEditor
          product={editor}
          categories={categories}
          onClose={() => setEditor(null)}
          onSaved={refresh}
        />
      )}
      {showCategories && (
        <VendorCategories
          categories={categories}
          onClose={() => setShowCategories(false)}
          onSaved={refresh}
        />
      )}
      <Modal
        isOpen={!!deleting}
        onClose={() => {
          if (!lock.current) setDeleting(null);
        }}
        title="Delete item?"
      >
        <div className="vendor-form">
          <p>{deleting?.name}</p>
          {error && (
            <p className="vendor-notice" role="alert">
              {error}
            </p>
          )}
          <div className="vendor-form-actions">
            <button
              className="vendor-button"
              disabled={!!busyId}
              onClick={() => setDeleting(null)}
            >
              Back
            </button>
            <button
              className="vendor-button danger"
              disabled={!!busyId}
              onClick={remove}
            >
              {busyId ? "Deleting..." : "Delete item"}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
