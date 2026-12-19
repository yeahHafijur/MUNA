import { useQuery, useQueryClient } from '@tanstack/react-query';
import strings from '../utils/strings.json';

export const languages = ['English', 'অসমীয়া', 'বাংলা', 'हिन्दी'];
export const locales = ['en-IN', 'as-IN', 'bn-IN', 'hi-IN'];
const defaults = { language: 0, lowData: false, sound: false };
const storageKey = 'muna.preferences.v1';
const key = [storageKey];

async function readPreferences() {
    try {
        const raw = localStorage.getItem(storageKey);
        const data = JSON.parse(raw || '{}');
        return {
            language: Number.isInteger(data.language) && languages[data.language] ? data.language : 0,
            lowData: data.lowData === true,
            sound: data.sound === true,
        };
    } catch { return defaults; }
}

export function usePreferences() {
    const client = useQueryClient();
    const { data = defaults, isSuccess: ready } = useQuery({
        queryKey: key, queryFn: readPreferences, staleTime: Infinity, gcTime: Infinity, networkMode: 'always',
    });
    function update(patch) {
        const next = { ...data, ...patch };
        client.setQueryData(key, next);
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Session only */ }
    }
    function t(label) {
        const labels = strings;
        return labels[label]?.[data.language - 1] || label;
    }
    return { ...data, t, update, ready, locale: locales[data.language] };
}
