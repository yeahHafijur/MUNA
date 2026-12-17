import { useEffect, useId, useRef, useState } from 'react';
import { MapPin, Save } from 'lucide-react';
import Modal from '../ui/Modal';
import {
    accountGPS,
    addressCoordinates,
    fetchAccountJSON,
    newLocationId,
} from '../../utils/accountWorkspace';

export default function AddressEditor({
    address,
    version,
    onClose,
    onSaved,
    onReload,
}) {
    const addressFieldId = useId();
    const [name, setName] = useState(address?.name || 'Home');
    const [text, setText] = useState(address?.address || '');
    const [pin, setPin] = useState({
        lat: address?.lat ?? '',
        lng: address?.lng ?? '',
    });
    const [locationId] = useState(() => address?._id || newLocationId());
    const [saving, setSaving] = useState(false);
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState('');
    const [conflict, setConflict] = useState(false);
    const busy = useRef(false);
    const gps = useRef(null);
    useEffect(() => () => gps.current?.abort(), []);
    const chooseGPS = async () => {
        gps.current?.abort();
        const controller = new AbortController();
        gps.current = controller;
        setLocating(true);
        setError('');
        try {
            const coordinates = await accountGPS(controller.signal);
            setPin(coordinates);
        } catch (error) {
            if (error.name !== 'AbortError') setError(error.message);
        } finally {
            if (!controller.signal.aborted) setLocating(false);
        }
    };
    const save = async (event) => {
        event.preventDefault();
        const coordinates = addressCoordinates(pin.lat, pin.lng);
        if (!coordinates) {
            setError('Choose a location pin or enter valid map coordinates');
            return;
        }
        if (busy.current) return;
        busy.current = true;
        setSaving(true);
        setError('');
        setConflict(false);
        try {
            const data = await fetchAccountJSON(
                '/api/user/locations' + (address?._id ? '/' + address._id : ''),
                {
                    method: address?._id ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: name.trim(),
                        address: text.trim(),
                        ...coordinates,
                        ...(address?._id ? { version } : { locationId }),
                    }),
                },
            );
            onSaved(data);
            onClose();
        } catch (error) {
            setError(error.message);
            setConflict(error.status === 409);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    };
    const coordinates = addressCoordinates(pin.lat, pin.lng);
    return (
        <Modal
            isOpen
            title={address?._id ? 'Edit address' : 'Add address'}
            onClose={() => {
                if (!busy.current) onClose();
            }}
        >
            <form className="account-form" onSubmit={save}>
                <label className="account-field">
                    Address label
                    <input
                        required
                        maxLength={80}
                        autoComplete="off"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Home, Office"
                    />
                </label>
                <div className="account-field">
                    <label htmlFor={addressFieldId}>Full address</label>
                    <textarea
                        id={addressFieldId}
                        required
                        maxLength={1000}
                        rows={3}
                        autoComplete="street-address"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                    />
                </div>
                <div className="account-pin">
                    <span>
                        {coordinates
                            ? `Pin: ${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`
                            : 'No location pin selected'}
                    </span>
                    <button
                        type="button"
                        className="account-button"
                        disabled={saving || locating}
                        onClick={chooseGPS}
                    >
                        <MapPin size={16} />
                        {locating ? 'Locating...' : 'Use current GPS'}
                    </button>
                </div>
                <details className="account-coordinates">
                    <summary>Map coordinates</summary>
                    <div className="account-form-row">
                        <label className="account-field">
                            Latitude
                            <input
                                type="number"
                                step="any"
                                min="-90"
                                max="90"
                                value={pin.lat}
                                onChange={(event) =>
                                    setPin({ ...pin, lat: event.target.value })
                                }
                            />
                        </label>
                        <label className="account-field">
                            Longitude
                            <input
                                type="number"
                                step="any"
                                min="-180"
                                max="180"
                                value={pin.lng}
                                onChange={(event) =>
                                    setPin({ ...pin, lng: event.target.value })
                                }
                            />
                        </label>
                    </div>
                </details>
                {error && (
                    <p role="alert" className="account-notice">
                        {error}
                    </p>
                )}
                <div className="account-actions">
                    {conflict && (
                        <button
                            type="button"
                            className="account-button"
                            disabled={saving}
                            onClick={async () => {
                                await onReload();
                                onClose();
                            }}
                        >
                            Reload address
                        </button>
                    )}
                    <button
                        type="button"
                        className="account-button"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                    <button
                        className="account-button primary"
                        disabled={saving || locating}
                    >
                        <Save size={16} />
                        {saving ? 'Saving...' : 'Save address'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
