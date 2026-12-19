const { open } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const gunzip = promisify(require('node:zlib').gunzip);
const offsets = require('../data/india-places.json');

function normalize(text) {
    return text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Cache compressed-block reads in flight too, without loading the entire directory.
const blocks = new Map();
async function readBlock([position, length], filename = 'india-places.bin') {
    const file = await open(path.join(__dirname, '../data', filename));
    try {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await file.read(buffer, 0, length, position);
        if (bytesRead !== length) throw new Error('Incomplete place index');
        return (await gunzip(buffer)).toString('utf8').trimEnd().split('\n');
    } finally {
        await file.close();
    }
}

function cachedBlock(key, entry, filename) {
    if (!blocks.has(key)) {
        if (blocks.size >= 16) blocks.delete(blocks.keys().next().value);
        const pending = readBlock(entry, filename).catch(error => {
            if (blocks.get(key) === pending) blocks.delete(key);
            throw error;
        });
        blocks.set(key, pending);
    }
    return blocks.get(key);
}

async function indiaPlaces(query) {
    const term = normalize(query);
    const prefix = term.slice(0, 3);
    if (!Object.hasOwn(offsets, prefix)) return [];
    const matches = [];
    const words = query.toLowerCase().split(/[\s,]+/).map(normalize).filter(word => word && word !== 'india');
    for (const row of await cachedBlock(prefix, offsets[prefix])) {
        const [name, label, lat, lng] = row.split('\t');
        const exact = name === term;
        if (!exact && !name.startsWith(term)) {
            if (words.length < 2 || !name.startsWith(words[0])) continue;
            const full = normalize(label);
            if (!words.every(word => full.includes(word))) continue;
        }
        const rank = exact ? 0 : name === words[0] ? 1 : 2;
        matches.push({ rank, point: { label, lat: Number(lat), lng: Number(lng) } });
        if (rank === 0 && matches.length >= 5) break;
    }
    // The file already sorts exact names by population, largest first.
    return matches.sort((a, b) => a.rank - b.rank).slice(0, 5).map(match => match.point);
}

module.exports = indiaPlaces;

const grid = require('../data/india-grid.json');
const { getDistanceFromLatLonInKm } = require('./geo');

module.exports.nearest = async function nearest({ lat, lng }) {
    // 0.04 degrees covers 3 km in both axes throughout India, including cell edges.
    const cells = [];
    for (let x = Math.floor((lat - .04) * 4); x <= Math.floor((lat + .04) * 4); x++) {
        for (let y = Math.floor((lng - .04) * 4); y <= Math.floor((lng + .04) * 4); y++) {
            const key = x + ',' + y;
            if (grid[key]) cells.push(cachedBlock(key, grid[key], 'india-grid.bin'));
        }
    }
    let best = null, radius = 3;
    for (const rows of await Promise.all(cells)) {
        for (const row of rows) {
            const [a, b, label] = row.split('\t');
            const km = getDistanceFromLatLonInKm(lat, lng, Number(a), Number(b));
            if (km < radius) {
                radius = km;
                best = label;
            }
        }
    }
    return best;
};
