import { useCallback, useEffect, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import { Save, Crop } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../ui/Modal";
import getCroppedImg from "../../utils/cropImage";
import { fetchVendorJSON } from "../../utils/vendorWorkspace";

const readPhoto = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read photo"));
    reader.readAsDataURL(file);
  });
function validatePhoto(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new Error("Use a JPG, PNG or WebP photo smaller than 5 MB");
}

export default function VendorProductEditor({
  product,
  categories,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    name: product?.name || "",
    quantity: product?.quantity || "",
    price: product?.price ?? "",
    category:
      typeof product?.category === "object"
        ? product.category?._id
        : product?.category || "",
    inStock: product?.inStock ?? true,
  });
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [gallery, setGallery] = useState([]);
  const [galleryPreviews, setGalleryPreviews] = useState([]);
  const [source, setSource] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);
  const [cropping, setCropping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const choosePhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      validatePhoto(file);
      const data = await readPhoto(file);
      if (mounted.current) {
        setSource(data);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setArea(null);
      }
    } catch (error) {
      toast.error(error.message);
    }
    event.target.value = "";
  };
  const chooseGallery = async (event) => {
    const files = Array.from(event.target.files || []);
    try {
      if (files.length > 4) throw new Error("Choose up to four gallery photos");
      files.forEach(validatePhoto);
      const previews = await Promise.all(files.map(readPhoto));
      if (mounted.current) {
        setGallery(files);
        setGalleryPreviews(previews);
      }
    } catch (error) {
      toast.error(error.message);
    }
  };
  const cropped = useCallback((_, pixels) => setArea(pixels), []);
  const saveCrop = async () => {
    setCropping(true);
    try {
      const blob = await getCroppedImg(source, area, 0);
      const file = new File([blob], "product.jpg", { type: "image/jpeg" });
      validatePhoto(file);
      const preview = await readPhoto(file);
      if (mounted.current) {
        setPhoto(file);
        setPreview(preview);
        setSource("");
      }
    } catch {
      toast.error("Could not crop this photo");
    } finally {
      if (mounted.current) setCropping(false);
    }
  };
  const save = async (event) => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    const body = new FormData();
    body.set("name", form.name.trim());
    body.set("quantity", form.quantity.trim());
    body.set("price", form.price);
    body.set("inStock", String(form.inStock));
    const known = categories.find((c) => c._id === form.category);
    body.set(
      known ? "categoryId" : "category",
      known ? known._id : form.category || "General",
    );
    if (photo) body.set("image", photo);
    gallery.forEach((file) => body.append("gallery", file));
    try {
      await fetchVendorJSON(
        product?._id ? `/api/products/${product._id}` : "/api/products",
        { method: product?._id ? "PUT" : "POST", body },
      );
      await onSaved();
      onClose();
      toast.success(product?._id ? "Item updated" : "Item added");
    } catch (error) {
      setError(error.message);
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  return (
    <>
      <Modal
        isOpen
        onClose={() => {
          if (!busy.current && !source) onClose();
        }}
        title={product?._id ? "Edit item" : "Add item"}
        maxWidth="max-w-lg"
      >
        <form className="vendor-form" onSubmit={save}>
          <label className="vendor-field">
            Item name
            <input
              required
              maxLength={200}
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
            />
          </label>
          <div className="vendor-form-row">
            <label className="vendor-field">
              Pack size / unit
              <input
                maxLength={80}
                value={form.quantity}
                onChange={(event) => set("quantity", event.target.value)}
                placeholder="e.g. 1 kg"
              />
            </label>
            <label className="vendor-field">
              Price (INR)
              <input
                type="number"
                required
                min="0"
                step=".01"
                value={form.price}
                onChange={(event) => set("price", event.target.value)}
              />
            </label>
          </div>
          <label className="vendor-field">
            Category
            <select
              value={form.category}
              onChange={(event) => set("category", event.target.value)}
            >
              <option value="">General</option>
              {form.category &&
                !categories.some((c) => c._id === form.category) && (
                  <option value={form.category}>{form.category}</option>
                )}
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="vendor-switch">
            <input
              type="checkbox"
              checked={form.inStock}
              onChange={(event) => set("inStock", event.target.checked)}
            />
            In stock
          </label>
          <label className="vendor-field">
            Main photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={choosePhoto}
            />
          </label>
          {(preview || product?.image) && (
            <div className="vendor-gallery">
              <img src={preview || product.image} alt="Main product preview" />
            </div>
          )}
          <label className="vendor-field">
            Gallery photos (up to 4)
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseGallery}
            />
          </label>
          <div className="vendor-gallery">
            {(galleryPreviews.length
              ? galleryPreviews
              : product?.gallery || []
            ).map((url, index) => (
              <img key={index} src={url} alt={"Gallery photo " + (index + 1)} />
            ))}
          </div>
          {error && (
            <p role="alert" className="vendor-notice">
              {error}
            </p>
          )}
          <div className="vendor-form-actions">
            <button
              type="button"
              className="vendor-button"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </button>
            <button className="vendor-button primary" disabled={saving}>
              <Save size={16} />
              {saving ? "Saving..." : "Save item"}
            </button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={!!source}
        onClose={() => {
          if (!cropping) setSource("");
        }}
        title="Crop photo"
        maxWidth="max-w-lg"
      >
        <div className="vendor-form">
          <div className="vendor-crop">
            {source && (
              <Cropper
                image={source}
                crop={crop}
                zoom={zoom}
                aspect={1}
                onCropChange={setCrop}
                onCropComplete={cropped}
                onZoomChange={setZoom}
              />
            )}
          </div>
          <label className="vendor-field">
            Zoom
            <input
              type="range"
              min="1"
              max="3"
              step=".1"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
          </label>
          <button
            className="vendor-button primary"
            disabled={cropping || !area}
            onClick={saveCrop}
          >
            <Crop size={16} />
            {cropping ? "Cropping..." : "Use photo"}
          </button>
        </div>
      </Modal>
    </>
  );
}
