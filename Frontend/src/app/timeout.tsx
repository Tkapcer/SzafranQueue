import { useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import {
  AppScreen,
  AppHeading,
  AppText,
  AppCard,
  AppButton,
  AppLoadingScreen,
} from '@/components/app';
import { AppConfirmModal } from '@/components/app/AppConfirmModal';
import { api } from '@/services/api';
import { requireAuth } from '@/services/authGuard';

export default function TimeoutScreen() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();

  const [isChecking, setIsChecking] = useState(true);
  const [canReturnFirst, setCanReturnFirst] = useState(false);
  const [isRejoining, setIsRejoining] = useState(false);
  const [pianoModalVisible, setPianoModalVisible] = useState(false);

  useEffect(() => {
    let active = true;

    const init = async () => {
      const ok = await requireAuth(router);
      if (!ok || !active) return;

      if (reason === 'kicked') {
        try {
          const res = await api.get<{ eligible: boolean }>('/queue/rejoin-eligibility');
          if (active) {
            setCanReturnFirst(Boolean(res.data?.eligible));
          }
        } catch {
          if (active) setCanReturnFirst(false);
        }
      }

      if (active) setIsChecking(false);
    };

    init();
    return () => {
      active = false;
    };
  }, [reason, router]);

  if (isChecking) {
    return <AppLoadingScreen />;
  }

  const isKicked = reason === 'kicked';
  const title = isKicked ? 'Removed from Room' : 'Session Ended';
  const message = isKicked
    ? 'A lecturer has taken over or released your room.'
    : 'Your session has ended or your room offer expired.';

  const rejoinFirstWithPiano = async (requiresPiano: boolean) => {
    if (isRejoining || !canReturnFirst) return;
    try {
      setIsRejoining(true);
      await api.post('/queue/rejoin-first', { requires_piano: requiresPiano });
      router.replace('/queue');
    } catch (error: any) {
      setCanReturnFirst(false);
      Alert.alert(
        'Error',
        error?.response?.data?.message || 'Could not return to the front of the queue.'
      );
    } finally {
      setIsRejoining(false);
    }
  };

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">{title}</AppHeading>

      <AppCard className="items-center p-6 mb-8" space="sm">
        <AppText className="text-center">{message}</AppText>
        {canReturnFirst && (
          <AppText variant="muted" className="text-center mt-2">
            You occupied the room for less than 15 minutes. You can return to the first spot in the queue.
          </AppText>
        )}
      </AppCard>

      {canReturnFirst && (
        <AppButton
          title="Return to First Spot in Queue"
          loading={isRejoining}
          className="w-full mb-3"
          onPress={() => setPianoModalVisible(true)}
        />
      )}

      <AppButton
        title="Back to Home"
        variant={canReturnFirst ? 'secondary' : 'primary'}
        className="w-full"
        disabled={isRejoining}
        onPress={() => router.replace('/home')}
      />

      <AppConfirmModal
        visible={pianoModalVisible}
        title="Piano preference"
        message="Do you need a room with a piano?"
        yesLabel="Yes"
        noLabel="No"
        onYes={() => {
          setPianoModalVisible(false);
          rejoinFirstWithPiano(true);
        }}
        onNo={() => {
          setPianoModalVisible(false);
          rejoinFirstWithPiano(false);
        }}
      />
    </AppScreen>
  );
}