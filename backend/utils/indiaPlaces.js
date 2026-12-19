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
async function readBlock([position, length]) {
    const file = await open(path.join(__dirname, '../data/india-places.bin'));
    try {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await file.read(buffer, 0, length, position);
        if (bytesRead !== length) throw new Error('Incomplete place index');
        return (await gunzip(buffer)).toString('utf8').trimEnd().split('\n');
    } finally {
        await file.close();
    }
}

async function indiaPlaces(query) {
    const term = normalize(query);
    const prefix = term.slice(0, 3);
    if (!Object.hasOwn(offsets, prefix)) return [];
    if (!blocks.has(prefix)) {
        if (blocks.size >= 12) blocks.delete(blocks.keys().next().value);
        blocks.set(prefix, readBlock(offsets[prefix]).catch(error => {
            blocks.delete(prefix);
            throw error;
        }));
    }
    const matches = [];
    const words = query.toLowerCase().split(/[\s,]+/).map(normalize).filter(word => word && word !== 'india');
    for (const row of await blocks.get(prefix)) {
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
