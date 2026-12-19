import { usePreferences } from '../../hooks/usePreferences';
import { Check, MapPin, X, RefreshCw } from 'lucide-react';
import { money } from '../../utils/shopping';

export default function CartLocation({
    children,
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
    const { t } = usePreferences();
    return (
        <section className="checkout-section">
            <h2>
                <span><MapPin size={17} /></span>{t('Delivery address')}
            </h2>
            <div className="cart-destination">
                <div>
                    <strong>{point?.label || (point ? 'Selected location' : t('Where should we deliver?'))}</strong>
                    {point && quote?.deliveryFee != null && !quote.deliveryError && (
                        <p className="shopping-open"><Check size={14} /> {quote.distance} km &middot; {money(quote.deliveryFee)} {t('Delivery')}</p>
                    )}
                    {!point && <p>{t('Search a village, town or PIN')}</p>}
                </div>
                <button type="button" className="shopping-button" disabled={busy || locating} onClick={onMap}>
                    {point ? t('Change') : t('Choose')}
                </button>
            </div>
            {!!user?.savedLocations?.length && (
                <details className="cart-alternatives">
                    <summary>{t('Saved addresses')}</summary>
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
                </details>
            )}
            <button
                type="button"
                className="cart-save-link"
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
                      : t('Use current GPS location')}
            </button>
            {point && children}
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
            {user && point && !point.savedId && !showSavePrompt && (
                <button type="button" className="cart-save-link" disabled={busy} onClick={() => setShowSavePrompt(true)}>
                {t('Save this address')}
                </button>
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
