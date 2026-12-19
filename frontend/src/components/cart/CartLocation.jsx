import { Check, MapPin, X, RefreshCw } from 'lucide-react';
import { money } from '../../utils/shopping';

export default function CartLocation({
    user,
    point,
    locating,
    locationError,
    onGPS,
    onMap,
    onSaved,
    busy,
    quote,
    showSavePrompt,
    setShowSavePrompt,
    locationName,
    setLocationName,
    savingLocation,
    onSave,
}) {
    return (
        <section className="checkout-section">
            <h2>
                <span>2</span>Delivery address
            </h2>
            {!!user?.savedLocations?.length && (
                <div className="checkout-addresses">
                    {user.savedLocations.map((location) => (
                        <button
                            type="button"
                            key={location._id}
                            disabled={busy}
                            aria-pressed={point?.savedId === location._id}
                            onClick={() => onSaved(location)}
                        >
                            <MapPin size={14} />
                            {location.name}
                        </button>
                    ))}
                </div>
            )}
            <button
                type="button"
                className="shopping-button"
                disabled={busy || locating}
                onClick={onGPS}
            >
                {locating ? (
                    <RefreshCw size={16} className="shopping-spin" />
                ) : (
                    <MapPin size={16} />
                )}
                {locating
                    ? 'Getting location...'
                    : point?.label === "Current GPS location"
                      ? 'Refresh GPS location'
                      : 'Use current GPS location'}
            </button>
            <button type="button" className="shopping-button" disabled={busy || locating} onClick={onMap}>
                Search area or choose on map
            </button>
            {point && (
                <div className="checkout-location-line">
                    <span>{point.label || 'Selected location'}</span>
                    {quote?.deliveryFee != null && !quote.deliveryError && (
                        <span className="shopping-open">
                            <Check size={14} style={{ display: 'inline' }} />{' '}
                            {quote.distance} km · {money(quote.deliveryFee)}{' '}
                            delivery
                        </span>
                    )}
                </div>
            )}
            {locationError && (
                <p className="checkout-note error" role="alert">
                    {locationError}
                </p>
            )}
            {quote?.deliveryError && (
                <p className="checkout-note error" role="alert">
                    {quote.deliveryError}
                </p>
            )}
            {user && point && !point.savedId && showSavePrompt && (
                <div className="checkout-save">
                    <div
                        style={{
                            justifyContent: 'space-between',
                            marginBottom: 10,
                        }}
                    >
                        <span className="shopping-muted">
                            Save this location
                        </span>
                        <button
                            type="button"
                            className="shopping-icon"
                            title="Dismiss"
                            aria-label="Dismiss save location"
                            disabled={savingLocation}
                            onClick={() => setShowSavePrompt(false)}
                        >
                            <X size={15} />
                        </button>
                    </div>
                    <div>
                        <label className="checkout-field">
                            Location name
                            <input
                                value={locationName}
                                maxLength={80}
                                disabled={savingLocation || busy}
                                onChange={(event) =>
                                    setLocationName(event.target.value)
                                }
                                placeholder="Home or Office"
                            />
                        </label>
                        <button
                            type="button"
                            className="shopping-button"
                            disabled={
                                savingLocation || busy || !locationName.trim()
                            }
                            onClick={onSave}
                        >
                            {savingLocation ? 'Saving...' : 'Save'}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
