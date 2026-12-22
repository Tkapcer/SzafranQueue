import { useRouter } from 'expo-router';
import { useEffect, useState, useCallback, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { echo } from '../lib/echo';

import {
  AppScreen,
  AppHeading,
  AppText,
  AppCard,
  AppButton,
  AppLoadingScreen,
} from '@/components/app';

import { api } from '@/services/api';
import { requireAuth } from '@/services/authGuard';

interface OfferedRoom {
  id: number;
  number: string;
  has_piano: boolean;
  status: string;
}

interface QueueEntry {
  id: number;
  user_id: number;
  requires_piano: boolean;
  priority_level: number;
  status: 'waiting' | 'offered';
  offered_room_id: number | null;
  offered_at?: string | null;
}

export default function QueueScreen() {
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [entry, setEntry] = useState<QueueEntry | null>(null);
  const [offeredRoom, setOfferedRoom] = useState<OfferedRoom | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const isSubmittingRef = useRef(false);

  const checkQueueStatus = useCallback(async () => {
    if (isSubmittingRef.current) return;

    try {
      const authenticated = await requireAuth(router);
      if (!authenticated) return;

      setErrorMessage('');
      const response = await api.get('/queue/status');
      const data = response.data;

      if (isSubmittingRef.current) return;

      if (!data.in_queue) {
        if (data.expired_reason === 'offer_expired') {
          router.replace({
            pathname: '/timeout',
            params: { reason: 'offer' },
          });
          return;
        }
        router.replace('/home');
        return;
      }

      setEntry(data.entry);
      setOfferedRoom(data.offered_room);
    } catch (error: any) {
      if (error?.response?.status === 401) {
        router.replace('/');
        return;
      }
      console.error('Error checking queue status:', error);
      setErrorMessage('Failed to check queue status.');
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  const checkQueueStatusRef = useRef(checkQueueStatus);
  checkQueueStatusRef.current = checkQueueStatus;

  useEffect(() => {
    checkQueueStatusRef.current();

    const channel = echo.channel('queue');
    const handleQueueUpdate = () => {
      if (!isSubmittingRef.current) {
        checkQueueStatusRef.current();
      }
    };

    channel.listen('.queue.updated', handleQueueUpdate);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !isSubmittingRef.current) {
        checkQueueStatusRef.current();
      }
    });

    return () => {
      channel.stopListening('.queue.updated', handleQueueUpdate);
      appStateSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!offeredRoom) return;

    let delayMs = 61000;
    if (entry?.offered_at) {
      const offeredMs = new Date(entry.offered_at).getTime();
      if (!Number.isNaN(offeredMs)) {
        delayMs = Math.max(1000, offeredMs + 61000 - Date.now());
      }
    }

    const timer = setTimeout(() => {
      checkQueueStatusRef.current();
    }, delayMs);

    return () => clearTimeout(timer);
  }, [offeredRoom, entry?.offered_at]);

  const handleAccept = async () => {
    if (!offeredRoom || isSubmittingRef.current) return;

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      await api.post('/queue/accept');

      router.replace({
        pathname: '/currentRoom',
        params: {
          roomId: String(offeredRoom.id),
          roomNumber: offeredRoom.number,
        },
      });
    } catch (error: any) {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      if (error?.response?.status === 401) {
        router.replace('/');
        return;
      }
      Alert.alert('Error', error.response?.data?.message || 'Could not accept room.');
      await checkQueueStatus();
    }
  };

  const handleLeaveOrReject = async () => {
    if (isSubmittingRef.current) return;

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      await api.post('/queue/reject');
      router.replace('/home');
    } catch (error: any) {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      if (error?.response?.status === 401) {
        router.replace('/');
        return;
      }
      Alert.alert('Error', error.response?.data?.message || 'Could not leave queue.');
    }
  };

  if (isLoading) {
    return <AppLoadingScreen />;
  }

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">Queue</AppHeading>

      {errorMessage ? (
        <AppText variant="error" className="mb-4 text-center">
          {errorMessage}
        </AppText>
      ) : null}

      {offeredRoom ? (
        <AppCard className="items-center p-6 mb-6" space="md">
          <AppText variant="muted">Room offer available:</AppText>
          <AppHeading className="text-center">Room {offeredRoom.number}</AppHeading>
          <AppText variant="muted">
            {offeredRoom.has_piano ? 'Has piano' : 'No piano'}
          </AppText>

          <AppButton
            title="Accept"
            className="w-full mt-2"
            loading={isSubmitting}
            onPress={handleAccept}
          />
          <AppButton
            title="Reject"
            variant="secondary"
            className="w-full"
            disabled={isSubmitting}
            onPress={handleLeaveOrReject}
          />
        </AppCard>
      ) : (
        <AppCard className="items-center p-6 mb-6" space="sm">
          <AppText variant="bold">Waiting in queue...</AppText>
          <AppText variant="muted" className="text-center">
            {entry?.requires_piano
              ? 'Waiting for a free room with a piano.'
              : 'Waiting for any free room.'}
          </AppText>
        </AppCard>
      )}

      <AppButton
        title="Refresh"
        variant="secondary"
        className="w-full mb-3"
        disabled={isSubmitting}
        onPress={checkQueueStatus}
      />

      {!offeredRoom && (
        <AppButton
          title="Leave queue"
          variant="secondary"
          className="w-full"
          loading={isSubmitting}
          onPress={handleLeaveOrReject}
        />
      )}
    </AppScreen>
  );
}