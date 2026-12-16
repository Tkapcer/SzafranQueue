import { useRouter } from 'expo-router';
import {
  AppScreen,
  AppHeading,
  AppText,
  AppCard,
  AppButton,
} from '@/components/app';

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">Page Not Found</AppHeading>

      <AppCard className="items-center p-6 mb-8" space="sm">
        <AppText className="text-center">
          The page you are looking for does not exist or may have been moved.
        </AppText>
      </AppCard>

      <AppButton
        title="Back to Home"
        className="w-full"
        onPress={() => router.replace('/home')}
      />
    </AppScreen>
  );
}