import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Cropper from 'react-easy-crop';
import { Crop, ImagePlus, MapPin, Upload } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useMarketLocation } from '../hooks/useMarketLocation';
import { MarketSignIn } from '../components/market/MarketUI';
import Modal from '../components/ui/Modal';
import getCroppedImg from '../utils/cropImage';
import { fetchMarketJSON, invalidateMarket } from '../utils/marketplace';

export default function DailyMarketPost() {
    const { user } = useAuth();
    if (!user) return <MarketSignIn from="/daily-market/post" />;
    return <PostForm key={user._id} />;
}
function PostForm() {
    const { user, isCurrentAccount } = useAuth();
    const client = useQueryClient(),
        navigate = useNavigate(),
        descriptionId = useId();
    const {
        location,
        locating,
        locate,
        error: locationError,
    } = useMarketLocation();
    const [title, setTitle] = useState(''),
        [price, setPrice] = useState(''),
        [description, setDescription] = useState(''),
        [area, setArea] = useState('');
    const [duration, setDuration] = useState('24'),
        [photo, setPhoto] = useState(null),
        [preview, setPreview] = useState(''),
        [source, setSource] = useState('');
    const [crop, setCrop] = useState({ x: 0, y: 0 }),
        [zoom, setZoom] = useState(1),
        [pixels, setPixels] = useState(null),
        [cropping, setCropping] = useState(false);
    const [saving, setSaving] = useState(false),
        [error, setError] = useState('');
    const lock = useRef(false),
        retry = useRef(null);
    useEffect(
        () => () => {
            if (source) URL.revokeObjectURL(source);
        },
        [source],
    );
    useEffect(
        () => () => {
            if (preview) URL.revokeObjectURL(preview);
        },
        [preview],
    );
    const choosePhoto = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (
            !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
            file.size > 5 * 1024 * 1024
        ) {
            setError('Choose a JPG, PNG or WebP photo smaller than 5 MB');
            return;
        }
        setError('');
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setPixels(null);
        setSource(URL.createObjectURL(file));
        event.target.value = '';
    };
    const saveCrop = async () => {
        setCropping(true);
        try {
            const blob = await getCroppedImg(source, pixels, 0);
            if (blob.size > 5 * 1024 * 1024) throw new Error();
            const file = new File([blob], 'listing.jpg', {
                type: 'image/jpeg',
            });
            setPhoto(file);
            setPreview(URL.createObjectURL(file));
            setSource('');
        } catch {
            setError('Could not prepare this photo. Please choose another.');
        } finally {
            setCropping(false);
        }
    };
    const save = async (event) => {
        event.preventDefault();
        if (lock.current) return;
        if (!location || !photo) {
            setError('A listing photo and location are required');
            return;
        }
        const signature = JSON.stringify({
            title: title.trim(),
            price,
            description: description.trim(),
            area: area.trim(),
            location,
            duration,
            photo: [photo.name, photo.size, photo.lastModified],
        });
        if (retry.current?.signature !== signature)
            retry.current = { signature, id: crypto.randomUUID() };
        const body = new FormData();
        for (const [key, value] of Object.entries({
            title: title.trim(),
            price,
            description: description.trim(),
            area: area.trim(),
            durationHours: duration,
            longitude: location.lng,
            latitude: location.lat,
            clientRequestId: retry.current.id,
        }))
            body.set(key, String(value));
        body.set('image', photo);
        lock.current = true;
        setSaving(true);
        setError('');
        try {
            await fetchMarketJSON('/api/live-bazar', { method: 'POST', body });
            if (!isCurrentAccount(user._id)) return;
            await invalidateMarket(client);
            toast.success('Listing posted');
            navigate('/daily-market/mine', { replace: true });
        } catch (error) {
            setError(error.message);
        } finally {
            lock.current = false;
            setSaving(false);
        }
    };
    return (
        <>
            <div className="market-heading">
                <h2>Post a listing</h2>
            </div>
            <form className="market-form" onSubmit={save}>
                <div className="market-field">
                    Listing photo
                    <div className="market-photo">
                        {preview && (
                            <img src={preview} alt="Listing photo preview" />
                        )}
                        <label className="market-button">
                            <ImagePlus size={17} />
                            {photo ? 'Change photo' : 'Choose photo'}
                            <input
                                type="file"
                                className="sr-only"
                                aria-label="Listing photo"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={choosePhoto}
                            />
                        </label>
                    </div>
                </div>
                <label className="market-field">
                    Title
                    <input
                        required
                        maxLength={200}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                    />
                </label>
                <div className="market-form-row">
                    <label className="market-field">
                        Price (INR)
                        <input
                            type="number"
                            required
                            min=".01"
                            max="10000000"
                            step=".01"
                            value={price}
                            onChange={(event) => setPrice(event.target.value)}
                        />
                    </label>
                    <label className="market-field">
                        Listing duration
                        <select
                            value={duration}
                            onChange={(event) =>
                                setDuration(event.target.value)
                            }
                        >
                            {[6, 12, 24, 48, 72, 168].map((hours) => (
                                <option key={hours} value={hours}>
                                    {hours} hours
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <div className="market-field">
                    <label htmlFor={descriptionId}>Description</label>
                    <textarea
                        id={descriptionId}
                        maxLength={2000}
                        rows={4}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                    />
                </div>
                <label className="market-field">
                    Public pickup area
                    <input
                        maxLength={120}
                        value={area}
                        onChange={(event) => setArea(event.target.value)}
                        placeholder="Area or neighbourhood"
                    />
                </label>
                <div className="market-location">
                    <MapPin size={17} />
                    <span>
                        {location
                            ? `${location.label}: ${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}`
                            : 'No listing location selected'}
                    </span>
                    <button
                        type="button"
                        className="market-button"
                        disabled={locating || saving}
                        onClick={locate}
                    >
                        {locating ? 'Locating...' : 'Use current GPS'}
                    </button>
                </div>
                {(error || locationError) && (
                    <p className="market-note" role="alert">
                        {error || locationError}
                    </p>
                )}
                <div className="market-actions">
                    <Link className="market-button" to="/daily-market">
                        Cancel
                    </Link>
                    <button
                        className="market-button primary"
                        disabled={saving || locating}
                    >
                        <Upload size={17} />
                        {saving ? 'Posting...' : 'Post listing'}
                    </button>
                </div>
            </form>
            <Modal
                isOpen={!!source}
                title="Crop listing photo"
                onClose={() => {
                    if (!cropping) setSource('');
                }}
                maxWidth="max-w-lg"
            >
                <div className="market-form">
                    <div className="market-crop">
                        {source && (
                            <Cropper
                                image={source}
                                crop={crop}
                                zoom={zoom}
                                aspect={4 / 3}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(_, area) => setPixels(area)}
                            />
                        )}
                    </div>
                    <label className="market-field">
                        Zoom
                        <input
                            type="range"
                            min="1"
                            max="3"
                            step=".1"
                            value={zoom}
                            onChange={(event) =>
                                setZoom(Number(event.target.value))
                            }
                        />
                    </label>
                    <button
                        className="market-button primary"
                        disabled={!pixels || cropping}
                        onClick={saveCrop}
                    >
                        <Crop size={17} />
                        {cropping ? 'Preparing...' : 'Use photo'}
                    </button>
                </div>
            </Modal>
        </>
    );
}
