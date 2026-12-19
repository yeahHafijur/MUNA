import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, X, Map, Search } from 'lucide-react';
import { lockBodyScroll } from '../../utils/modalScrollLock';
import { usePicker } from '../../hooks/usePicker';
import { deliveryMap } from '../../utils/deliveryMap';

function PinMap({ picker: p }) {
    const frame = useRef(null);
    const [width, resize] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width));
        observer.observe(frame.current);
        return () => observer.disconnect();
    }, []);
    const { tiles, move } = deliveryMap(p.pin, p.zoom, width, 220);
    const shift = (x, y) => p.setPin({ ...move(x, y), label: 'Map pin' });
    return <>
        <div className="relative overflow-hidden rounded-2xl bg-slate-100">
            <button type="button" ref={frame} className="relative block w-full h-[220px] cursor-crosshair"
                aria-label="Choose delivery pin on map. Use arrow keys to move."
                onKeyDown={e => {
                    const delta = { ArrowUp: [0,-50], ArrowDown: [0,50], ArrowLeft: [-50,0], ArrowRight: [50,0] }[e.key];
                    if (delta) { e.preventDefault(); shift(...delta); }
                }}
                onClick={e => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    shift(e.clientX - rect.left - width / 2, e.clientY - rect.top - 110);
                }}>
                {width > 0 && tiles.map(tile => <img key={tile.url} src={tile.url} alt="" draggable={false}
                    onError={() => setFailed(true)}
                    className="absolute max-w-none w-64 h-64 pointer-events-none" style={{ left: tile.left, top: tile.top }} />)}
                <MapPin className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-white" size={34} fill="#b45309" />
            </button>
            <div className="absolute top-2 right-2 bg-white rounded-xl shadow grid">
                {[1,-1].map(step => <button key={step} type="button" className="w-10 h-10 text-xl"
                    aria-label={step > 0 ? 'Zoom in' : 'Zoom out'}
                    onClick={() => p.setZoom(Math.min(19, Math.max(3, p.zoom + step)))}>{step > 0 ? '+' : '−'}</button>)}
            </div>
        </div>
        <small>{failed ? 'Map unavailable. Check coordinates or enter a pin manually.' : 'Tap the map to move the pin. Zoom in to check the entrance.'}</small>
        <div className="text-xs text-slate-600">{p.pin.lat.toFixed(6)}, {p.pin.lng.toFixed(6)}</div>
    </>;
}

function Picker({ onClose }) {
    const p = usePicker(onClose);
    const dialog = useRef(null);
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        const unlock = lockBodyScroll();
        return () => { node.close(); unlock(); };
    }, []);
    const field = 'w-full rounded-xl border border-slate-200 px-3 py-3 bg-white text-base';
    const action = 'flex items-center gap-2 rounded-xl py-3 text-left font-semibold text-emerald-800';
    return <dialog ref={dialog} aria-label="Delivery destination" className="m-auto w-[94%] max-w-md max-h-[90dvh] rounded-3xl bg-white shadow-xl backdrop:bg-slate-950/40"
        onCancel={e => { e.preventDefault(); if (!p.busy) onClose(); }}>
        <form className="p-5 text-slate-900 text-sm" onSubmit={e => { e.preventDefault(); if (p.pin) p.confirm(); else p.search(); }}>
            <fieldset disabled={p.busy} className="grid gap-3 min-w-0">
                <div className="flex justify-between items-center">
                    <h2 className="font-bold text-xl">{p.pin ? 'Confirm delivery pin' : 'Deliver to'}</h2>
                    <button type="button" aria-label="Close" className="p-2" onClick={() => onClose()}><X size={20}/></button>
                </div>
                {p.pin ? <>
                    <PinMap picker={p} />
                    <input className={field} placeholder="House, road and landmark" aria-label="Delivery address" value={p.address}
                        maxLength={400} onChange={e => p.setAddress(e.target.value)} />
                    {p.user && <label><input type="checkbox" checked={p.save} onChange={e => p.setSave(e.target.checked)} /> Save this address</label>}
                    {p.user && p.save && <input className={field} aria-label="Address label" placeholder="Home, Parents or Hostel" maxLength={60} value={p.name} onChange={e => p.setName(e.target.value)} />}
                    <button className="bg-emerald-700 text-white rounded-xl p-3 font-bold" disabled={p.zoom < 15}>
                        {p.zoom < 15 ? 'Zoom in to confirm' : 'Deliver here'}
                    </button>
                    <button type="button" onClick={() => p.setPin(null)}>Back to locations</button>
                </> : <>
                    <div className="flex gap-2">
                        <input className={field} placeholder="Village, town, PIN or lat, lng" aria-label="Search area" value={p.area}
                            maxLength={100} onChange={e => p.setArea(e.target.value)} />
                        <button className="p-3 bg-amber-400 rounded-xl" aria-label="Search area names"><Search size={20}/></button>
                    </div>
                    {p.results.map((place,i) => <button key={i} className="text-left border-b border-slate-100 py-2" type="button" onClick={() => p.start(place)}>{place.label}</button>)}
                    <div className="border-y border-slate-100">
                        <button className={action} type="button" onClick={p.gps}><Navigation size={18}/> Use current location</button>
                        <button className={action} type="button" onClick={p.map}><Map size={18}/> Choose on map</button>
                    </div>
                    {!!p.saved.length && <h3 className="text-xs font-bold uppercase text-slate-500">Saved addresses</h3>}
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
                <a className="text-xs text-slate-500 underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
                <a className="text-xs text-slate-500 underline" href="https://www.geonames.org/" target="_blank" rel="noreferrer">Places adapted from GeoNames (CC BY 4.0)</a>
            </fieldset>
        </form>
    </dialog>;
}

export default function LocationPickerModal({ visible, onClose }) {
    return visible ? <Picker onClose={onClose} /> : null;
}
