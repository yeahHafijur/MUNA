import { usePreferences } from '../../hooks/usePreferences';
import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, X, Map as MapIcon, Search } from 'lucide-react';
import { lockBodyScroll } from '../../utils/modalScrollLock';
import { usePicker } from '../../hooks/usePicker';
import { deliveryMap, startPan } from '../../utils/deliveryMap';

function PinMap({ picker: p }) {
    const frame = useRef(null);
    const [{ width, height }, resize] = useState({ width: 0, height: 0 });
    const { t } = usePreferences();
    const [failed, setFailed] = useState(false);
    const [draft, setDraft] = useState(null);
    const fingers = useRef(new Map());
    const pan = useRef(null);
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => resize(entry.contentRect));
        observer.observe(frame.current);
        return () => observer.disconnect();
    }, []);
    const center = draft || p.pin;
    const level = draft?.zoom ?? p.zoom;
    const { tiles, move } = deliveryMap(center, level, width, height);
    function commit({ lat, lng, zoom = level }) {
        p.setZoom(zoom);
        p.setPin({ lat, lng, label: 'Map pin' });
        setDraft(null);
    }
    function track(e) {
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return Array.from(fingers.current.values());
    }
    function cancel() {
        fingers.current.clear();
        pan.current = null;
        setDraft(null);
    }
    return <>
        <div className="relative overflow-hidden bg-slate-100 h-[48dvh] min-h-52 grow">
            <div ref={frame} tabIndex={0} role="application"
                className="absolute inset-0 touch-none select-none cursor-grab active:cursor-grabbing"
                aria-label="Delivery map. Drag or use arrow keys to move. Pinch or use zoom controls."
                onKeyDown={e => {
                    const delta = { ArrowUp: [0,-50], ArrowDown: [0,50], ArrowLeft: [-50,0], ArrowRight: [50,0] }[e.key];
                    if (delta) { e.preventDefault(); commit(move(...delta)); }
                }}
                onPointerDown={e => {
                    if (p.busy || e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const points = track(e);
                    if (pan.current) pan.current.update(points);
                    else pan.current = startPan(p.pin, p.zoom, points);
                }}
                onPointerMove={e => {
                    if (fingers.current.has(e.pointerId)) setDraft(pan.current.update(track(e)));
                }}
                onPointerCancel={cancel}
                onLostPointerCapture={e => { if (fingers.current.has(e.pointerId)) cancel(); }}
                onPointerUp={e => {
                    if (!fingers.current.has(e.pointerId)) return;
                    pan.current.update(track(e));
                    fingers.current.delete(e.pointerId);
                    if (fingers.current.size) {
                        setDraft(pan.current.update(Array.from(fingers.current.values())));
                        return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    commit(pan.current.finish(e.clientX - rect.left - width / 2, e.clientY - rect.top - height / 2));
                    pan.current = null;
                }}>
                {width > 0 && tiles.map(tile => <img key={tile.url} src={tile.url} alt="" draggable={false}
                    onError={() => setFailed(true)}
                    className="absolute max-w-none pointer-events-none" style={{ width: 256, height: 256, left: tile.left, top: tile.top }} />)}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-white drop-shadow-md pointer-events-none">
                    <MapPin size={42} fill="#b45309" strokeWidth={1.6} />
                </div>
            </div>
            <div className="absolute top-3 inset-x-3 flex items-start justify-between pointer-events-none">
                <button type="button" className="pointer-events-auto flex items-center gap-2 rounded-xl bg-white px-4 py-3 shadow font-semibold"
                    onClick={() => p.setPin(null)}><Search size={17}/> {t('Search another area')}</button>
                <div className="pointer-events-auto bg-white rounded-xl shadow grid divide-y divide-slate-100">
                    {[1,-1].map(step => <button key={step} type="button" className="w-11 h-11 text-xl"
                        aria-label={step > 0 ? 'Zoom in' : 'Zoom out'}
                        onClick={() => p.setZoom(Math.min(19, Math.max(3, level + step)))}>{step > 0 ? '+' : '−'}</button>)}
                    <button type="button" aria-label="Use current location" className="w-11 h-11 grid place-items-center text-emerald-700" onClick={p.gps}><Navigation size={18}/></button>
                </div>
            </div>
            <a className="absolute bottom-0 right-0 bg-white/95 px-1 text-xs" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        </div>
        <div aria-live="polite" className="px-4 pt-3">
            <strong className="block break-words">{draft ? 'Release to update the address' : p.hint}</strong>
            {!draft && p.coverage && <p className="text-slate-700">{p.coverage}</p>}
            <p className="text-xs text-slate-500 mt-1">{failed ? 'Some tiles failed to load. Check the pin before confirming.' : 'Drag the map under the pin · Pinch to zoom'}</p>
            <p className="text-xs text-slate-500">{center.lat.toFixed(6)}, {center.lng.toFixed(6)}</p>
        </div>
    </>;
}

function Picker({ onClose, shopId }) {
    const { t } = usePreferences();
    const p = usePicker(onClose, shopId);
    const dialog = useRef(null);
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        const unlock = lockBodyScroll();
        return () => { node.close(); unlock(); };
    }, []);
    const field = 'w-full rounded-xl border border-slate-200 px-3 py-3 bg-white text-base';
    const action = 'flex items-center gap-2 rounded-xl py-3 text-left font-semibold text-emerald-800';
    return <dialog ref={dialog} aria-label="Delivery destination" className={p.pin
        ? 'm-auto w-full max-w-2xl h-dvh max-h-dvh sm:h-[94dvh] sm:rounded-3xl bg-white shadow-xl backdrop:bg-slate-950/40'
        : 'm-auto w-[94%] max-w-md max-h-[90dvh] rounded-3xl bg-white shadow-xl backdrop:bg-slate-950/40'}
        onCancel={e => { e.preventDefault(); if (!p.busy) onClose(); }}>
        <form className={p.pin ? "text-slate-900 text-sm h-full" : "p-5 text-slate-900 text-sm"} onSubmit={e => { e.preventDefault(); if (p.pin) p.confirm(); else p.search(); }}>
            <fieldset disabled={p.busy} className={p.pin ? "flex flex-col h-full min-w-0" : "grid gap-3 min-w-0"}>
                <div className={`flex justify-between items-center ${p.pin ? "px-4 py-2" : ""}`}>
                    <h2 className="font-bold text-xl">{p.pin ? t('Select delivery location') : t('Delivering to')}</h2>
                    <button type="button" aria-label="Close" className="p-2" onClick={() => onClose()}><X size={20}/></button>
                </div>
                {p.pin ? <>
                    <PinMap picker={p} />
                    <div className="grid gap-3 p-4">
                    <label className="grid gap-1 font-semibold">{t('Delivery address')}
                    <input className={field} placeholder={t('House, road and landmark')} aria-label="Delivery address" value={p.address}
                        maxLength={400} onChange={e => p.setAddress(e.target.value)} /></label>
                    {p.user && <label><input type="checkbox" checked={p.save} onChange={e => p.setSave(e.target.checked)} /> {t('Save this address')}</label>}
                    {p.user && p.save && <input className={field} aria-label="Address label" placeholder="Home, Parents or Hostel" maxLength={60} value={p.name} onChange={e => p.setName(e.target.value)} />}
                    <button className="bg-emerald-700 text-white rounded-xl p-3 font-bold" disabled={p.zoom < 15}>
                        {p.zoom < 15 ? t('Zoom in to confirm') : t('Confirm location')}
                    </button>
                    </div>
                </> : <>
                    <div className="flex gap-2">
                        <input className={field} placeholder={t('Village, town, PIN or lat, lng')} aria-label="Search area" value={p.area}
                            maxLength={100} onChange={e => p.setArea(e.target.value)} />
                        <button className="p-3 bg-amber-400 rounded-xl" aria-label="Search area names"><Search size={20}/></button>
                    </div>
                    {p.results.map((place,i) => <button key={i} className="text-left border-b border-slate-100 py-2" type="button" onClick={() => p.start(place)}>{place.label}</button>)}
                    <div className="border-y border-slate-100">
                        <button className={action} type="button" onClick={p.gps}><Navigation size={18}/> {t('Use current location')}</button>
                        <button className={action} type="button" onClick={p.map}><MapIcon size={18}/> {t('Choose on map')}</button>
                    </div>
                    {!!p.saved.length && <h3 className="text-xs font-bold uppercase text-slate-500">{t('Saved addresses')}</h3>}
                    {p.saved.map(item => <button type="button" key={item._id} className="flex items-center gap-3 text-left py-2"
                        onClick={() => p.select({ lat:item.lat, lng:item.lng, label:item.name, address:item.address, savedId:item._id })}>
                        <MapPin size={18} className="shrink-0 text-amber-700"/>
                        <span><strong>{item.name}{p.destination?.savedId === item._id && ' ✓'}</strong><span className="block text-slate-500">{item.address}</span></span>
                    </button>)}
                    {!p.results.length && p.areas.length > 0 && <div>
                        <h3 className="text-xs font-bold uppercase text-slate-500">Explore nearby areas</h3>
                        {p.areas.map(place => <button type="button" className="block text-left py-2" key={place.label}
                            onClick={() => p.start(place, 13)}>{place.label}</button>)}
                    </div>}
                </>}
                {p.busy && <p role="status">Please wait…</p>}
                {p.error && <p role="alert" className="text-red-700">{p.error}</p>}
                {!p.pin && <a className="text-xs text-slate-500 underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>}
                <a className="text-xs text-slate-500 underline self-center pb-2" href="https://www.geonames.org/" target="_blank" rel="noreferrer">Places adapted from GeoNames (CC BY 4.0)</a>
            </fieldset>
        </form>
    </dialog>;
}

export default function LocationPickerModal({ visible, onClose, shopId }) {
    return visible ? <Picker shopId={shopId} onClose={onClose} /> : null;
}
