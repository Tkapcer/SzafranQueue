import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppScreen, AppHeading, AppText, AppInput, AppButton, AppCard } from '@/components/app';
import { api } from '@/services/api';
import { storage } from '@/services/storage';

const emptyPass = { current_password: '', password: '', password_confirmation: '' };

const getError = (e: any) =>
  String(Object.values(e.response?.data?.errors ?? {}).flat()[0] ?? e.response?.data?.message ?? 'Something went wrong.');

export default function ProfileScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState(emptyPass);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    storage.getItem('userData').then((data) => {
      if (!data) return router.replace('/');
      const user = JSON.parse(data);
      setFullName(`${user.name} ${user.surname}`);
      setEmail(user.email);
    });
  }, []);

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
      await storage.setItem('userData', JSON.stringify(data));
    }, 'Email saved.');

  const changePassword = () => {
    if (pass.password !== pass.password_confirmation) {
      setMessage('Passwords do not match.');
      return;
    }

    run(async () => {
      await api.put('/profile/password', pass);
      setPass(emptyPass);
    }, 'Password changed.');
  };

  return (
    <AppScreen>
      <AppHeading className="mb-6 text-center">My profile</AppHeading>
      {message ? <AppText className="mb-4 text-center">{message}</AppText> : null}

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

      <AppCard className="p-5 mb-6" space="md">
        <AppInput 
          placeholder="Current password" 
          secureTextEntry 
          maxLength={72}
          value={pass.current_password}
          onChangeText={(current_password) => setPass({ ...pass, current_password })} 
        />
        <AppInput 
          placeholder="New password (min. 8)" 
          secureTextEntry 
          maxLength={72}
          value={pass.password}
          onChangeText={(password) => setPass({ ...pass, password })} 
        />
        <AppInput 
          placeholder="Repeat new password" 
          secureTextEntry 
          maxLength={72}
          value={pass.password_confirmation}
          onChangeText={(password_confirmation) => setPass({ ...pass, password_confirmation })} 
        />
        <AppButton title="Change password" loading={isLoading} onPress={changePassword} />
      </AppCard>

      <AppButton title="Back" variant="secondary" onPress={() => router.back()} />
    </AppScreen>
  );
}