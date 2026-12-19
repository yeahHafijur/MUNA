import { useState } from 'react';
import { languages, usePreferences } from '../../hooks/usePreferences';
import { useAuth } from '../../context/AuthContext';
import { Modal, View, Pressable, Text, Switch, ScrollView } from 'react-native';

export default function Options() {
    const { user } = useAuth();
    const { language, lowData, sound, update, t } = usePreferences();
    const [open, setOpen] = useState(false);
    const flags = [
        { title: t('Low-data mode'), value: lowData, toggle: () => update({ lowData: !lowData }) },
        ...(user?.role === 'vendor' ? [{ title: t('Order sound'), value: sound, toggle: () => update({ sound: !sound }) }] : []),
    ];
    return <>
        <Pressable accessibilityLabel={t('Language')} onPress={() => setOpen(true)} className="rounded-2xl bg-white/60 px-3 h-11 justify-center">
            <Text className="font-bold text-amber-950 text-xs">{languages[language]}{lowData ? ' •' : ''}</Text>
        </Pressable>
        <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
            <View className="flex-1 bg-black/50 justify-center p-5">
                <View className="bg-white p-5 rounded-3xl max-h-[90%]">
                    <ScrollView>
                        <Text className="text-xl font-bold text-slate-900">{t('Language')}</Text>
                        {languages.map((name, i) => <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: i === language }}
                            onPress={() => update({ language: i })} className="border-b border-slate-100 py-4">
                            <Text className="font-semibold text-base text-emerald-800">{name}{language === i && '  ✓'}</Text>
                        </Pressable>)}
                        {flags.map((flag, i) => <View className="flex-row gap-2 items-center mt-4" key={i}>
                            <View className="flex-1">
                                <Text className="font-bold text-slate-900">{flag.title}</Text>
                                {i === 0 && <Text className="text-xs text-slate-500">{t('Smaller images and fewer downloads')}</Text>}
                            </View>
                            <Switch accessibilityLabel={flag.title} value={flag.value} onValueChange={flag.toggle}/>
                        </View>)}
                    </ScrollView>
                    <Pressable onPress={() => setOpen(false)} className="bg-amber-400 rounded-xl mt-4 p-3">
                        <Text className="text-center font-bold">{t('Done')}</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    </>;
}
