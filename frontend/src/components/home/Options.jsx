import { useState } from 'react';
import { languages, usePreferences } from '../../hooks/usePreferences';
import { useAuth } from '../../context/AuthContext';
import Modal from '../ui/Modal';

export default function Options() {
    const { user } = useAuth();
    const { language, lowData, sound, update, t } = usePreferences();
    const [open, setOpen] = useState(false);
    const flags = [
        { title: t('Low-data mode'), value: lowData, toggle: () => update({ lowData: !lowData }) },
        ...(user?.role === 'vendor' ? [{ title: t('Order sound'), value: sound, toggle: () => update({ sound: !sound }) }] : []),
    ];
    return <>
        <button aria-label={t('Language')} className="rounded-2xl bg-white/60 px-3 h-11 justify-center font-bold text-xs" onClick={() => setOpen(true)}>
            {languages[language]}{lowData ? ' •' : ''}
        </button>
        <Modal isOpen={open} title={t('Language')} onClose={() => setOpen(false)}>
            <div className="grid gap-4 text-slate-900 p-4">
                {languages.map((name, i) => <label key={name} className="flex gap-3 items-center py-1 font-semibold">
                    <input type="radio" name="language" checked={language === i} onChange={() => update({ language: i })}/> {name}
                </label>)}
                {flags.map((flag,i) => <label className="flex justify-between items-center border-t border-slate-100 py-2" key={i}>
                    <span><strong>{flag.title}</strong>{i === 0 && <small className="block text-slate-600">{t('Smaller images and fewer downloads')}</small>}</span>
                    <input type="checkbox" checked={flag.value} onChange={flag.toggle} className="w-5 h-5 accent-emerald-700"/>
                </label>)}
                <button className="bg-amber-400 font-bold rounded-xl p-3" onClick={() => setOpen(false)}>{t('Done')}</button>
            </div>
        </Modal>
    </>;
}
