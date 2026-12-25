import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { api } from '@/services/api';
import { storage } from '@/services/storage';

const LIMIT = 30 *60 * 1000;
const KEY = 'lastActivity';

export function useIdleLogout() {
    useEffect(() => {
        if (Platform.OS !== 'web') return;

        const check = async (isActivity: boolean) => {
            if (!localStorage.getItem('userToken')) {
                localStorage.removeItem(KEY);
                return;
            }

            const last = Number(localStorage.getItem(KEY));

            if (last && Date.now() - last > LIMIT) {
                localStorage.removeItem(KEY);
                try {
                    await api.post('/logout');
                } catch {}
                await storage.deleteItem('userToken');
                await storage.deleteItem('userData');
                router.replace('/');
            } else if (isActivity || !last) {
                localStorage.setItem(KEY, String(Date.now()));
            }
        };

        const onActivity = () => check(true);
        const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'];
        events.forEach((e) => window.addEventListener(e, onActivity, true));

        check(false);
        const interval = setInterval(() => check(false), 15000);

        return () => {
            events.forEach((e) => window.removeEventListener(e, onActivity, true));
            clearInterval(interval);
        };
    }, []);
}