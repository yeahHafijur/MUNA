import { useRef, useState } from "react";
import { Link, useSearchParams, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Package, Download, X } from "lucide-react";
import { toast } from "react-toastify";
import {
  VendorError,
  VendorEmpty,
  VendorPagination,
} from "../../components/vendor/VendorPrimitives";
import {
  fetchVendorJSON,
  vendorPageNumber,
  vendorFilters,
  invalidateVendorWorkspace,
  money,
} from "../../utils/vendorWorkspace";
import { optimizeImage } from "../../utils/imageUtils";

export default function VendorImport() {
  const { shop } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const busy = useRef(false);
  const page = vendorPageNumber(params.get("page"));
  const search = (params.get("q") || "").slice(0, 100);
  const category = params.get("category") || "";
  const query = new URLSearchParams({
    status: "approved",
    paginated: "true",
    page,
    limit: 24,
  });
  if (search) query.set("search", search);
  if (category) query.set("category", category);
  const godown = useQuery({
    queryKey: ["vendor-godown", shop._id, query.toString()],
    queryFn: ({ signal }) =>
      fetchVendorJSON("/api/master-products?" + query, { signal }),
  });
  const update = (changes) => setParams(vendorFilters(params, changes));
  const toggle = (id) => {
    if (!selected.has(id) && selected.size >= 100) {
      toast.info("Import up to 100 items at once");
      return;
    }
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const selectPage = () =>
    setSelected((previous) => {
      const next = new Set(previous);
      for (const product of godown.data?.products || []) {
        if (next.size >= 100) break;
        next.add(product._id);
      }
      return next;
    });
  const importItems = async () => {
    if (busy.current || !selected.size) return;
    busy.current = true;
    setSaving(true);
    setResult(null);
    try {
      const data = await fetchVendorJSON("/api/products/import-multiple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masterProductIds: [...selected] }),
      });
      await invalidateVendorWorkspace(client, "catalog");
      setSelected(new Set());
      setResult(data);
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return (
    <>
      <div className="vendor-section-heading">
        <h2>Master Godown</h2>
        <Link to="/vendor/catalog" className="vendor-button">
          Shop catalogue
        </Link>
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
              aria-label="Search Godown"
              name="q"
              maxLength={100}
              defaultValue={search}
              placeholder="Item name"
            />
          </div>
        </label>
        <label className="vendor-field">
          Category
          <select
            aria-label="Godown category"
            value={category}
            onChange={(event) => update({ category: event.target.value })}
          >
            <option value="">All categories</option>
            {godown.data?.categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="vendor-button">
          <Search size={16} />
          Search
        </button>
        <button
          type="button"
          className="vendor-button"
          disabled={!godown.data?.products.length || saving}
          onClick={selectPage}
        >
          Select page
        </button>
      </form>
      {result && (
        <div className="vendor-notice" role="status">
          {result.message}.{" "}
          <Link to="/vendor/catalog?status=out_of_stock" className="underline">
            Out-of-stock catalogue
          </Link>
        </div>
      )}
      {godown.isPending ? (
        <div className="vendor-state" role="status">
          Loading Godown...
        </div>
      ) : godown.isError ? (
        <VendorError error={godown.error} onRetry={() => godown.refetch()} />
      ) : (
        <>
          {!godown.data.products.length && (
            <VendorEmpty title="No approved items match these filters">
              {page > 1 && (
                <button
                  className="vendor-button"
                  onClick={() => update({ page: 1 })}
                >
                  First page
                </button>
              )}
            </VendorEmpty>
          )}
          <div className="vendor-product-grid">
            {godown.data.products.map((product) => (
              <article key={product._id} className="vendor-product">
                <div className="vendor-product-image">
                  {product.image ? (
                    <img
                      alt={product.name}
                      loading="lazy"
                      src={optimizeImage(product.image, 320)}
                    />
                  ) : (
                    <Package size={32} color="#a1aaa3" />
                  )}
                </div>
                <div className="vendor-product-body">
                  <h3>{product.name}</h3>
                  <p>
                    {product.quantity || "Single item"} · {product.category}
                  </p>
                  <strong>{money(product.price)}</strong>
                  {product.price <= 0 && (
                    <span className="vendor-status">Imports out of stock</span>
                  )}
                  <div className="vendor-product-actions">
                    <label className="vendor-import-checkbox">
                      <input
                        type="checkbox"
                        aria-label={
                          "Select " +
                          product.name +
                          " " +
                          (product.quantity || "")
                        }
                        checked={selected.has(product._id)}
                        disabled={saving}
                        onChange={() => toggle(product._id)}
                      />
                      Select item
                    </label>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <VendorPagination
            pagination={godown.data.pagination}
            busy={godown.isFetching}
            onPage={(page) => update({ page })}
          />
        </>
      )}
      <div className="vendor-import-selection">
        <div className="flex items-center gap-3">
          <strong>{selected.size} / 100 selected</strong>
          {selected.size > 0 && (
            <button
              className="vendor-icon"
              title="Clear selection"
              aria-label="Clear selection"
              disabled={saving}
              onClick={() => setSelected(new Set())}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          className="vendor-button primary"
          disabled={!selected.size || saving}
          onClick={importItems}
        >
          <Download size={16} />
          {saving ? "Importing..." : "Import selected"}
        </button>
      </div>
    </>
  );
}
