import { useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, useRef, useCallback } from 'react';
import { Alert, AppState, BackHandler, Platform } from 'react-native';
import { echo } from '../lib/echo';
import { storage } from '@/services/storage';
import { api } from '@/services/api';
import {
  AppScreen, AppHeading, AppText, AppCard, AppButton, AppLoadingScreen,
} from '@/components/app';

interface CurrentUser {
  id: number;
  role_id: number;
}

interface RoomResponse {
  id: number;
  status: string;
  user_id?: number | null;
  entry_time?: string | null;
  current_user?: {
    id: number;
    role_id: number;
  } | null;
}

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export default function CurrentRoomScreen() {
  const router = useRouter();
  const { roomId, roomNumber } = useLocalSearchParams<{ roomId: string; roomNumber: string }>();

  const [isValidating, setIsValidating] = useState(true);
  const [isLeaving, setIsLeaving] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  const isLeavingRef = useRef(false);
  const isRedirectingTimeoutRef = useRef(false);
  const entryTimeRef = useRef<string | null>(null);

  const getElapsedMs = (): number | null => {
    if (!entryTimeRef.current) return null;
    const entryMs = new Date(entryTimeRef.current).getTime();
    if (Number.isNaN(entryMs)) return null;
    return Date.now() - entryMs;
  };

  const goToSessionTimeout = useCallback(() => {
    if (isLeavingRef.current || isRedirectingTimeoutRef.current) return;
    isRedirectingTimeoutRef.current = true;
    router.replace({ pathname: '/timeout', params: { reason: 'session' } });
  }, [router]);

  const goToKickedTimeout = useCallback(() => {
    if (isLeavingRef.current || isRedirectingTimeoutRef.current) return;
    isRedirectingTimeoutRef.current = true;

    const elapsedMs = getElapsedMs();
    const isUnder15Min = elapsedMs === null ? true : elapsedMs < FIFTEEN_MINUTES_MS;

    router.replace({
      pathname: '/timeout',
      params: {
        reason: 'kicked',
        under15Min: isUnder15Min ? '1' : '0',
      },
    });
  }, [router]);

  const isStudentSessionExpired = (user: CurrentUser, room: RoomResponse): boolean => {
    if (user.role_id !== 2) return false;
    const sourceTime = room.entry_time ?? entryTimeRef.current;
    if (!sourceTime) return false;
    const entryMs = new Date(sourceTime).getTime();
    if (Number.isNaN(entryMs)) return false;
    return Date.now() - entryMs >= TWO_HOURS_MS;
  };

  // Funkcja faktycznie zwalniająca salę
  const releaseRoom = async () => {
    if (isLeavingRef.current || isRedirectingTimeoutRef.current) return;
    isLeavingRef.current = true;
    setIsLeaving(true);

    try {
      await api.post(`/rooms/${roomId}/leave`);
      router.replace('/home');
    } catch (error: any) {
      const status = error?.response?.status;
      if (currentUser?.role_id === 2 && (status === 403 || status === 404 || status === 409 || status === 422)) {
        if (isStudentSessionExpired(currentUser, { id: Number(roomId), status: 'free' })) {
          goToSessionTimeout();
        } else {
          goToKickedTimeout();
        }
        return;
      }
      console.error('Error while leaving the room:', error);
      router.replace('/home');
    } finally {
      setIsLeaving(false);
    }
  };

  // 1. Weryfikacja sesji w sali przy wejściu
  useEffect(() => {
    const verifyRoomOccupancy = async () => {
      try {
        const userDataStr = await storage.getItem('userData');
        if (!userDataStr) {
          router.replace('/');
          return;
        }
        const parsedUser: CurrentUser = JSON.parse(userDataStr);
        setCurrentUser(parsedUser);

        const response = await api.get<RoomResponse>(`/rooms/${roomId}`);
        const room = response.data;

        if (room.entry_time) {
          entryTimeRef.current = room.entry_time;
        }

        if (isStudentSessionExpired(parsedUser, room)) {
          goToSessionTimeout();
          return;
        }

        if (room.status !== 'occupied' || room.user_id !== parsedUser.id) {
          if (parsedUser.role_id === 2) {
            goToKickedTimeout();
            return;
          }
          Alert.alert('No access', 'You are not assigned to this room.');
          router.replace('/home');
          return;
        }

        setIsValidating(false);
      } catch (error) {
        console.error('Error verifying room:', error);
        router.replace('/home');
      }
    };

    if (roomId) {
      verifyRoomOccupancy();
    } else {
      router.replace('/home');
    }
  }, [roomId, router, goToSessionTimeout, goToKickedTimeout]);

  // 2. Funkcja sprawdzająca stan sali (używana przez Reverb, AppState i Heartbeat)
  const checkRoomSession = useCallback(async () => {
    if (!roomId || !currentUser || isLeavingRef.current || isRedirectingTimeoutRef.current) {
      return;
    }

    try {
      const response = await api.get<RoomResponse>(`/rooms/${roomId}`);
      const room = response.data;

      if (isLeavingRef.current || isRedirectingTimeoutRef.current) return;

      if (room.entry_time) {
        entryTimeRef.current = room.entry_time;
      }

      if (isStudentSessionExpired(currentUser, room)) {
        goToSessionTimeout();
        return;
      }

      if (room.status !== 'occupied' || room.user_id !== currentUser.id) {
        if (currentUser.role_id === 2) {
          goToKickedTimeout();
        } else {
          Alert.alert('Session ended', 'You are no longer assigned to this room.');
          router.replace('/home');
        }
      }
    } catch (err) {
      console.warn('Error while checking room session:', err);
    }
  }, [roomId, currentUser, goToSessionTimeout, goToKickedTimeout, router]);

  const checkRoomSessionRef = useRef(checkRoomSession);
  checkRoomSessionRef.current = checkRoomSession;

  // 2a. Cykliczny sygnał życia (Heartbeat) co 30 sekund
  useEffect(() => {
    if (isValidating || !roomId || !currentUser) return;

    const sendHeartbeatAndCheckSession = async () => {
      if (isLeavingRef.current || isRedirectingTimeoutRef.current) return;

      try {
        await api.post(`/rooms/${roomId}/heartbeat`);
      } catch (err) {
        console.warn('Heartbeat rejected or failed:', err);
      }

      // Zawsze sprawdzamy stan sali, nawet jeśli heartbeat zwrócił 403 (np. po kicku)
      await checkRoomSessionRef.current();
    };

    // Wyślij pierwszy od razu
    sendHeartbeatAndCheckSession();

    const interval = setInterval(sendHeartbeatAndCheckSession, 30000); // 30 sekund

    return () => clearInterval(interval);
  }, [isValidating, roomId, currentUser]);

  // 2b. Natychmiastowa reakcja na zmianę stanu sali przez Reverb i powrót z tła
  useEffect(() => {
    if (isValidating || !roomId || !currentUser) return;

    const channel = echo.channel('queue');
    const handleQueueUpdate = () => {
      checkRoomSessionRef.current();
    };

    channel.listen('.queue.updated', handleQueueUpdate);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkRoomSessionRef.current();
      }
    });

    return () => {
      channel.stopListening('.queue.updated', handleQueueUpdate);
      appStateSub.remove();
    };
  }, [isValidating, roomId, currentUser]);

  // 3. Blokada cofania (Hardware Back w Androidzie i przycisk w przeglądarce)
  useEffect(() => {
    if (isValidating) return;

    // Android: kliknięcie wstecz pyta o zwolnienie sali
    const onBackPress = () => {
      Alert.alert(
          'Leaving Room',
          'Do you want to release the room and return to the list?',
          [
            { text: 'Stay', style: 'cancel' },
            { text: 'Release and Exit', style: 'destructive', onPress: releaseRoom },
          ]
      );
      return true; // blokuje domyślne cofnięcie
    };

    const backHandlerSubscription = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress
    );

    // Przeglądarka (Web): blokada przycisku wstecz w historii
    if (Platform.OS === 'web') {
      window.history.pushState(null, '', window.location.href);
      const onPopState = () => {
        // Pytanie o zwolnienie sali przed wyjściem
        const leave = window.confirm('Do you want to release the room and exit?');
        if (leave) {
          releaseRoom();
        } else {
          window.history.pushState(null, '', window.location.href);
        }
      };

      window.addEventListener('popstate', onPopState);

      // Web: Zdarzenie zamknięcia karty / odświeżenia strony
      const handleBeforeUnload = () => {
        if (isRedirectingTimeoutRef.current) return;

        // navigator.sendBeacon wysyła zapytanie POST w tle nawet w trakcie zamykania okna
        const token = localStorage.getItem('userToken');
        const baseUrl = process.env.EXPO_PUBLIC_DEV_IP
            ? `http://${process.env.EXPO_PUBLIC_DEV_IP}:8000/api`
            : 'http://127.0.0.1:8000/api';

        // Wysyłamy żądanie bez czekania na odpowiedź
        if (navigator.sendBeacon) {
          navigator.sendBeacon(
              `${baseUrl}/rooms/${roomId}/leave?token=${token}`
          );
        }
      };

      window.addEventListener('beforeunload', handleBeforeUnload);

      return () => {
        backHandlerSubscription.remove();
        window.removeEventListener('popstate', onPopState);
        window.removeEventListener('beforeunload', handleBeforeUnload);
      };
    }

    return () => backHandlerSubscription.remove();
  }, [isValidating, roomId]);

  if (isValidating) {
    return <AppLoadingScreen />;
  }

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">Active Session</AppHeading>

      <AppCard className="items-center p-6 mb-8" space="sm">
        <AppText variant="muted">Currently you are in the room:</AppText>
        <AppHeading className="text-primary my-2">
          {roomNumber}
        </AppHeading>
        <AppText variant="muted">Exercises in progress</AppText>
      </AppCard>

      <AppButton
        title="Release and Exit"
        loading={isLeaving}
        onPress={releaseRoom}
        className="w-full"
      />
    </AppScreen>
  );
}