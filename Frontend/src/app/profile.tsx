import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { AppScreen, AppHeading, AppText, AppInput, AppButton, AppCard } from '@/components/app';
import { api } from '@/services/api';
import { storage } from '@/services/storage';
import { echo } from '../lib/echo';

const emptyPass = { current_password: '', password: '', password_confirmation: '' };

const getError = (e: any) =>
  String(
    Object.values(e.response?.data?.errors ?? {}).flat()[0] ??
      e.response?.data?.message ??
      'Something went wrong.'
  );

export default function ProfileScreen() {
  const router = useRouter();
  const { forcePasswordChange } = useLocalSearchParams<{ forcePasswordChange?: string }>();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [pass, setPass] = useState(emptyPass);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    storage.getItem('userData').then((data) => {
      if (!active) return;
      if (!data) {
        router.replace('/');
        return;
      }

      try {
        const user = JSON.parse(data);
        setFullName(`${user.name ?? ''} ${user.surname ?? ''}`.trim());
        setEmail(user.email ?? '');
        setMustChangePassword(Boolean(user.must_change_password) || forcePasswordChange === '1');
      } catch {
        router.replace('/');
      }
    });

    return () => {
      active = false;
    };
  }, [forcePasswordChange, router]);

  const run = async (action: () => Promise<void>, success: string) => {
    try {
      setIsLoading(true);
      setMessage('');
      await action();
      setMessage(success);
    } catch (e) {
      setMessage(getError(e));
    } finally {
      setIsLoading(false);
    }
  };

  const saveEmail = () =>
    run(async () => {
      const { data } = await api.put('/profile', { email: email.trim() });
      const currentRaw = await storage.getItem('userData');
      const currentUser = currentRaw ? JSON.parse(currentRaw) : {};
      const updatedUser = data?.user ?? data;
      await storage.setItem('userData', JSON.stringify({ ...currentUser, ...updatedUser }));
    }, 'Email saved.');

  const changePassword = () => {
    if (pass.password !== pass.password_confirmation) {
      setMessage('Passwords do not match.');
      return;
    }

    const wasForced = mustChangePassword;

    run(async () => {
      await api.put('/profile/password', pass);
      setPass(emptyPass);

      const currentRaw = await storage.getItem('userData');
      if (currentRaw) {
        const currentUser = JSON.parse(currentRaw);
        await storage.setItem(
          'userData',
          JSON.stringify({ ...currentUser, must_change_password: false })
        );
      }

      setMustChangePassword(false);

      if (wasForced) {
        Alert.alert('Password changed', 'You can now continue using the application.', [
          { text: 'OK', onPress: () => router.replace('/home') },
        ]);
      }
    }, 'Password changed.');
  };

  const onLogout = async () => {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await api.post('/logout');
    } catch {
      // Ignoruj błąd sieciowy/tokenu przy wylogowaniu
    } finally {
      try {
        echo.leave('queue');
      } catch {
        // Ignoruj, jeśli kanał nie był aktywny
      }
      await storage.deleteItem('userToken');
      await storage.deleteItem('userData');
      setIsLoggingOut(false);
      router.replace('/');
    }
  };

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">My profile</AppHeading>

      {mustChangePassword ? (
        <AppCard className="p-4 mb-6" space="xs">
          <AppText variant="bold">Password change required</AppText>
          <AppText variant="muted">
            You must change the default password before accessing other screens.
          </AppText>
        </AppCard>
      ) : null}

      {message ? <AppText className="mb-4 text-center">{message}</AppText> : null}

      {!mustChangePassword ? (
        <AppCard className="p-5 mb-6" space="md">
          <AppText variant="muted">Name and surname</AppText>
          <AppHeading variant="value">{fullName}</AppHeading>

          <AppText variant="muted">Email</AppText>
          <AppInput
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            maxLength={255}
            keyboardType="email-address"
          />
          <AppButton title="Save email" loading={isLoading} onPress={saveEmail} />
        </AppCard>
      ) : null}

      <AppCard className="p-5 mb-6" space="md">
        <AppInput
          placeholder="Current password"
          secureTextEntry
          maxLength={255}
          value={pass.current_password}
          onChangeText={(current_password) => setPass({ ...pass, current_password })}
        />
        <AppInput
          placeholder="New password (min. 8)"
          secureTextEntry
          maxLength={255}
          value={pass.password}
          onChangeText={(password) => setPass({ ...pass, password })}
        />
        <AppInput
          placeholder="Repeat new password"
          secureTextEntry
          maxLength={255}
          value={pass.password_confirmation}
          onChangeText={(password_confirmation) => setPass({ ...pass, password_confirmation })}
        />
        <AppButton title="Change password" loading={isLoading} onPress={changePassword} />
      </AppCard>

      {mustChangePassword ? (
        <AppButton
          title="Log out"
          variant="secondary"
          loading={isLoggingOut}
          onPress={onLogout}
        />
      ) : (
        <AppButton title="Back" variant="secondary" onPress={() => router.replace('/home')} />
      )}
    </AppScreen>
  );
}