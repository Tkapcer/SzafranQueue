import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

// Wymagane przez laravel-echo w środowisku React Native / Hermes
(globalThis as any).Pusher = Pusher;

export const echo = new Echo({
    broadcaster: 'reverb',
    key: process.env.EXPO_PUBLIC_REVERB_APP_KEY,
    wsHost: process.env.EXPO_PUBLIC_REVERB_HOST ?? 'localhost',
    wsPort: Number(process.env.EXPO_PUBLIC_REVERB_PORT ?? 8080),
    wssPort: Number(process.env.EXPO_PUBLIC_REVERB_PORT ?? 8080),
    forceTLS: (process.env.EXPO_PUBLIC_REVERB_SCHEME ?? 'http') === 'https',
    enabledTransports: ['ws', 'wss'],
});