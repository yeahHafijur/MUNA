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
        const lng = ((x + dx) / size * 360 + 360) % 360 - 180;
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
