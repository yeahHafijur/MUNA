// Web Mercator map, centred on the draft delivery pin. Fetch only visible tiles.
type Point = { lat: number; lng: number };
const clamp = (value: number, max: number) => Math.max(-max, Math.min(value, max));
export function deliveryMap(point: Point, zoom: number, width: number, height: number) {
    const size = 256 * 2 ** zoom;
    const x = (point.lng / 360 + 0.5) * size;
    const rad = clamp(point.lat, 85.0511) * Math.PI / 180;
    const y = (1 - Math.asinh(Math.tan(rad)) / Math.PI) * size / 2;
    const left = x - width / 2, top = y - height / 2;
    const tiles = [];
    for (let i = Math.floor(left / 256); i * 256 < left + width; i++) {
        for (let j = Math.max(0, Math.floor(top / 256)); j * 256 < Math.min(size, top + height); j++) {
            const column = (i + 2 ** zoom) % (2 ** zoom);
            tiles.push({
                url: 'https://tile.openstreetmap.org/' + zoom + '/' + column + '/' + j + '.png',
                left: Math.round(i * 256 - left), top: Math.round(j * 256 - top),
            });
        }
    }
    function move(dx: number, dy: number) {
        const lng = (((x + dx) / size * 360) % 360 + 360) % 360 - 180;
        const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + dy) / size))) * 180 / Math.PI;
        return { lat: clamp(lat, 85.0511), lng };
    }
    return { tiles, move };
}

export function parsePin(text: string) {
    const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
    if (!match) return null;
    const lat = Number(match[1]), lng = Number(match[2]);
    return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}


// The camera moves opposite the drag. Rebase when touch count changes.
export function mapGesture(point: Point, zoom: number, touches: {x: number; y: number}[]) {
    const [a, b] = touches;
    const span = b ? Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) : 1;
    const { move } = deliveryMap(point, zoom, 0, 0);
    return (next: typeof touches) => {
        const [c, d] = next;
        const dx = b && d ? (a.x + b.x - c.x - d.x) / 2 : a.x - c.x;
        const dy = b && d ? (a.y + b.y - c.y - d.y) / 2 : a.y - c.y;
        const scale = b && d ? Math.max(1, Math.hypot(d.x - c.x, d.y - c.y)) / span : 1;
        const level = Math.min(19, Math.max(3, zoom + Math.round(Math.log2(scale))));
        return { ...move(dx, dy), zoom: level, moved: Math.hypot(dx, dy) > 4 || level !== zoom };
    };
}

// Commit only after release. No reverse requests or address edits during a drag.
export function startPan(point: Point, zoom: number, touches: {x: number; y: number}[]) {
    let camera = { lat: point.lat, lng: point.lng, zoom };
    let count = touches.length;
    let gesture = mapGesture(point, zoom, touches);
    let dragged = count > 1;
    return {
        update(next: typeof touches) {
            if (!next.length) return camera;
            if (next.length !== count) {
                count = next.length;
                dragged = true;
                gesture = mapGesture(camera, camera.zoom, next);
            }
            const result = gesture(next);
            if (result.moved || dragged) {
                dragged = true;
                camera = { lat: result.lat, lng: result.lng, zoom: result.zoom };
            }
            return camera;
        },
        finish(x: number, y: number) {
            return dragged ? camera : { ...deliveryMap(point, zoom, 0, 0).move(x, y), zoom };
        },
    };
}
