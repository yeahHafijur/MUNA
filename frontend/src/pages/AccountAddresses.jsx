import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, Pencil, Trash2, MapPin } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import {
    fetchAccountJSON,
    addressCoordinates,
    readLocationSnapshot,
} from '../utils/accountWorkspace';
import AddressEditor from '../components/account/AddressEditor';
import Modal from '../components/ui/Modal';

export default function AccountAddresses() {
    const { user, updateUser } = useAuth();
    const client = useQueryClient();
    const [editor, setEditor] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const busy = useRef(false);
    const accountId = user._id;
    const query = useQuery({
        queryKey: ['account-locations', accountId],
        queryFn: async ({ signal }) => {
            const data = await fetchAccountJSON(
                '/api/user/locations?snapshot=true',
                { signal },
            );
            return readLocationSnapshot(data);
        },
        initialData: {
            savedLocations: user.savedLocations || [],
            locationsVersion: user.locationsVersion || 0,
        },
        staleTime: 0,
        refetchOnWindowFocus: true,
        structuralSharing: (previous, next) =>
            (previous?.locationsVersion || 0) > next.locationsVersion
                ? previous
                : next,
    });
    useEffect(() => {
        if (query.data) updateUser({ _id: accountId, ...query.data });
    }, [query.data, accountId, updateUser]);
    const apply = (snapshot) => {
        const updated = updateUser({
            _id: accountId,
            ...readLocationSnapshot(snapshot),
        });
        if (!updated) return;
        const latest = {
            savedLocations: updated.savedLocations,
            locationsVersion: updated.locationsVersion || 0,
        };
        client.setQueryData(['account-locations', accountId], (previous) =>
            (previous?.locationsVersion || 0) > latest.locationsVersion
                ? previous
                : latest,
        );
        toast.success('Saved addresses updated');
    };
    const remove = async () => {
        if (busy.current) return;
        busy.current = true;
        setSaving(true);
        setError('');
        try {
            const data = await fetchAccountJSON(
                '/api/user/locations/' + deleting._id,
                { method: 'DELETE' },
            );
            apply(data);
            setDeleting(null);
        } catch (error) {
            setError(error.message);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    };
    const locations = query.data?.savedLocations || [];
    return (
        <>
            <section className="account-section">
                <div className="account-heading">
                    <h2>
                        Saved addresses <small>({locations.length}/20)</small>
                    </h2>
                    <div className="flex gap-2">
                        <button
                            className="account-icon"
                            title="Refresh saved addresses"
                            aria-label="Refresh saved addresses"
                            disabled={query.isFetching}
                            onClick={() => query.refetch()}
                        >
                            <RefreshCw size={17} />
                        </button>
                        <button
                            className="account-button primary"
                            disabled={locations.length >= 20 || query.isError}
                            onClick={() => setEditor({})}
                        >
                            <Plus size={16} />
                            Add address
                        </button>
                    </div>
                </div>
                {query.isError ? (
                    <div className="account-state" role="alert">
                        <p>{query.error.message}</p>
                        <button
                            className="account-button"
                            onClick={() => query.refetch()}
                        >
                            Retry
                        </button>
                    </div>
                ) : (
                    <>
                        {!locations.length && (
                            <div className="account-state">
                                <MapPin size={26} />
                                <p>No saved addresses</p>
                            </div>
                        )}
                        <div className="account-addresses">
                            {locations.map((address) => {
                                const pin = addressCoordinates(
                                    address.lat,
                                    address.lng,
                                );
                                return (
                                    <article
                                        className="account-address"
                                        key={address._id}
                                    >
                                        <h3>{address.name}</h3>
                                        <p>
                                            {address.address ||
                                                'Saved location'}
                                        </p>
                                        <div className="account-address-footer">
                                            {pin ? (
                                                <a
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    href={`https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`}
                                                >
                                                    <MapPin size={15} />
                                                    View pin on map
                                                </a>
                                            ) : (
                                                <span className="account-caption">
                                                    Location pin unavailable
                                                </span>
                                            )}
                                            <div>
                                                <button
                                                    className="account-icon"
                                                    title={
                                                        'Edit ' + address.name
                                                    }
                                                    aria-label={
                                                        'Edit ' + address.name
                                                    }
                                                    onClick={() =>
                                                        setEditor(address)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                                <button
                                                    className="account-icon"
                                                    title={
                                                        'Delete ' + address.name
                                                    }
                                                    aria-label={
                                                        'Delete ' + address.name
                                                    }
                                                    onClick={() => {
                                                        setDeleting(address);
                                                        setError('');
                                                    }}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </>
                )}
            </section>
            {editor && (
                <AddressEditor
                    address={editor}
                    version={query.data?.locationsVersion || 0}
                    onClose={() => setEditor(null)}
                    onSaved={apply}
                    onReload={() => query.refetch()}
                />
            )}
            <Modal
                isOpen={!!deleting}
                onClose={() => {
                    if (!busy.current) setDeleting(null);
                }}
                title="Delete address?"
            >
                <div className="account-form">
                    <p>{deleting?.name}</p>
                    {error && (
                        <p role="alert" className="account-notice">
                            {error}
                        </p>
                    )}
                    <div className="account-actions">
                        <button
                            className="account-button"
                            disabled={saving}
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </button>
                        <button
                            className="account-button danger"
                            disabled={saving}
                            onClick={remove}
                        >
                            {saving ? 'Deleting...' : 'Delete address'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
