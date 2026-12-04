import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  AppScreen,
  AppHeading,
  AppText,
  AppCard,
  AppButton,
} from '@/components/app';

export default function TimeoutScreen() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();

  const isOfferTimeout = reason === 'offer';

  const title = isOfferTimeout ? 'Offer Expired' : 'Session Ended';
  const message = isOfferTimeout
    ? 'You did not accept the room offer within 1 minute. You have been removed from the queue.'
    : 'Your 2-hour student room session has expired and the room has been automatically released.';

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">{title}</AppHeading>

      <AppCard className="items-center p-6 mb-8" space="sm">
        <AppText className="text-center">{message}</AppText>
      </AppCard>

      <AppButton
        title="Back to Home"
        className="w-full"
        onPress={() => router.replace('/home')}
      />
    </AppScreen>
  );
}