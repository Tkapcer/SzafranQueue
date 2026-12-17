import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

type PusherModule = {
    default?: unknown;
    Pusher?: unknown;
};

function resolvePusherConstructor(): typeof Pusher {
    const mod = Pusher as unknown as PusherModule;
    const globalPusher = (globalThis as unknown as { Pusher?: unknown }).Pusher;

    const candidates: unknown[] = [
        Pusher,
        mod?.default,
        mod?.Pusher,
        (mod?.default as PusherModule | undefined)?.default,
        (mod?.Pusher as PusherModule | undefined)?.default,
        globalPusher,
    ];

    const found = candidates.find((candidate) => typeof candidate === 'function');
    if (typeof found === 'function') {
        return found as typeof Pusher;
    }

    throw new Error(
        `Unable to resolve Pusher constructor. Keys: ${Object.keys(mod ?? {}).join(', ')}`
    );
}

const PusherConstructor = resolvePusherConstructor();

if (typeof window !== 'undefined') {
    (window as unknown as { Pusher: typeof Pusher }).Pusher = PusherConstructor;
}

export const echo = new Echo({
    broadcaster: 'reverb',
    key: process.env.EXPO_PUBLIC_REVERB_APP_KEY,
    wsHost: process.env.EXPO_PUBLIC_REVERB_HOST ?? 'localhost',
    wsPort: Number(process.env.EXPO_PUBLIC_REVERB_PORT ?? 8080),
    wssPort: Number(process.env.EXPO_PUBLIC_REVERB_PORT ?? 8080),
    forceTLS: (process.env.EXPO_PUBLIC_REVERB_SCHEME ?? 'http') === 'https',
    enabledTransports: ['ws', 'wss'],
});