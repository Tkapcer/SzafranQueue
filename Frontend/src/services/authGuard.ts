import { useRouter } from 'expo-router';
import { storage } from '@/services/storage';

export type AppRouter = ReturnType<typeof useRouter>;

export async function requireAuth(router: AppRouter): Promise<boolean> {
  const token = await storage.getItem('userToken');
  const userData = await storage.getItem('userData');
  const mustChangePassword = userData ? JSON.parse(userData).must_change_password : false;

  if (mustChangePassword) {
    router.replace({ pathname: '/profile', params: { forcePasswordChange: '1' } });
    return false;
  }

  if (!token || !userData) {
    router.replace('/');
    return false;
  }

  return true;
}