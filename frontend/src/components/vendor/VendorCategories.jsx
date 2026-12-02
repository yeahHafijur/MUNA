import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Trash2,
  LockKeyhole,
} from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../ui/Modal";
import { fetchVendorJSON } from "../../utils/vendorWorkspace";

export default function VendorCategories({ categories, onClose, onSaved }) {
  const [editor, setEditor] = useState(null);
  const [name, setName] = useState("");
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(null);
  const lock = useRef(false);
  const custom = categories.filter((category) => !category.isGlobal);
  const edit = (category) => {
    setEditor(category);
    setName(category.name || "");
    setImage(null);
    setError("");
  };
  const mutate = async (action) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      await onSaved();
    } catch (error) {
      setError(error.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const save = (event) => {
    event.preventDefault();
    const body = new FormData();
    body.set("name", name.trim());
    if (image) body.set("image", image);
    mutate(async () => {
      await fetchVendorJSON(
        editor._id ? `/api/categories/${editor._id}` : "/api/categories",
        { method: editor._id ? "PUT" : "POST", body },
      );
      setEditor(null);
      toast.success("Category saved");
    });
  };
  const reorder = (index, delta) => {
    const ids = custom.map((category) => category._id);
    [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
    mutate(() =>
      fetchVendorJSON("/api/categories/reorder/bulk", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: ids }),
      }),
    );
  };
  const remove = () =>
    mutate(async () => {
      await fetchVendorJSON("/api/categories/" + deleting._id, {
        method: "DELETE",
      });
      setDeleting(null);
      toast.success("Category deleted");
    });
  return (
    <>
      <Modal
        isOpen
        onClose={() => {
          if (!lock.current) onClose();
        }}
        title={
          editor
            ? editor._id
              ? "Edit category"
              : "Add category"
            : "Categories"
        }
        maxWidth="max-w-lg"
      >
        {editor ? (
          <form className="vendor-form" onSubmit={save}>
            <label className="vendor-field">
              Category name
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="vendor-field">
              Photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setImage(event.target.files?.[0] || null)}
              />
            </label>
            {editor.image && !image && (
              <div className="vendor-gallery">
                <img src={editor.image} alt={editor.name} />
              </div>
            )}
            <div className="vendor-form-actions">
              <button
                type="button"
                className="vendor-button"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                Back
              </button>
              <button className="vendor-button primary" disabled={busy}>
                {busy ? "Saving..." : "Save category"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <button
              className="vendor-button primary"
              disabled={busy}
              onClick={() => edit({})}
            >
              <Plus size={16} />
              Add category
            </button>
            {categories.map((category) => {
              const index = custom.findIndex((c) => c._id === category._id);
              return (
                <div className="vendor-category-row" key={category._id}>
                  <span>
                    {category.name} <small>({category.count || 0})</small>
                  </span>
                  {category.isGlobal ? (
                    <span title="Platform category">
                      <LockKeyhole size={16} />
                    </span>
                  ) : (
                    <>
                      <button
                        className="vendor-icon"
                        title={"Move " + category.name + " up"}
                        aria-label={"Move " + category.name + " up"}
                        disabled={busy || index === 0}
                        onClick={() => reorder(index, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        className="vendor-icon"
                        title={"Move " + category.name + " down"}
                        aria-label={"Move " + category.name + " down"}
                        disabled={busy || index === custom.length - 1}
                        onClick={() => reorder(index, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        className="vendor-icon"
                        title={"Edit " + category.name}
                        aria-label={"Edit " + category.name}
                        disabled={busy}
                        onClick={() => edit(category)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="vendor-icon"
                        title={"Delete " + category.name}
                        aria-label={"Delete " + category.name}
                        disabled={busy}
                        onClick={() => {
                          setError("");
                          setDeleting(category);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
        {error && !deleting && (
          <p role="alert" className="vendor-notice">
            {error}
          </p>
        )}
      </Modal>
      <Modal
        isOpen={!!deleting}
        onClose={() => {
          if (!busy) setDeleting(null);
        }}
        title="Delete category?"
      >
        <div className="vendor-form">
          <p>{deleting?.name}</p>
          {error && (
            <p role="alert" className="vendor-notice">
              {error}
            </p>
          )}
          <div className="vendor-form-actions">
            <button
              className="vendor-button"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Back
            </button>
            <button
              className="vendor-button danger"
              disabled={busy}
              onClick={remove}
            >
              {busy ? "Deleting..." : "Delete category"}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
