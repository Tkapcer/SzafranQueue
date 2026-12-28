import { useRouter, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';

import { AppScreen, AppHeading, AppText, AppInput, AppButton, AppLink } from '@/components/app';

import { storage } from '@/services/storage';
import { api } from '@/services/api';

interface LoginUser {
  id: number;
  name: string;
  surname: string;
  email: string;
  role_id: number;
  must_change_password?: boolean;
}

export default function LoginScreen() {
  const router = useRouter();
  const passwordInputRef = useRef<ComponentRef<typeof AppInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { registered } = useLocalSearchParams<{ registered?: string }>();

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    const checkExistingSession = async () => {
      const token = await storage.getItem('userToken');
      if (!token || !active) return;

      const userDataString = await storage.getItem('userData');
      if (!active) return;

      if (userDataString) {
        try {
          const parsedUser = JSON.parse(userDataString) as LoginUser;
          if (parsedUser.must_change_password) {
            router.replace({ pathname: '/profile', params: { forcePasswordChange: '1' } });
            return;
          }
        } catch {
          // Jeśli JSON jest uszkodzony, bezpiecznie idź dalej do /home lub wymuś ponowne logowanie
        }
      }

      router.replace('/home');
    };

    checkExistingSession();

    return () => {
      active = false;
    };
  }, [router]);

  const onLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Enter email and password.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage('');

      const response = await api.post('/login', {
        email: trimmedEmail,
        password,
      });

      const token: string | undefined = response.data.token;
      const user: LoginUser | undefined = response.data.user;
      const mustChangePassword = Boolean(
        response.data.must_change_password ?? user?.must_change_password
      );

      if (!token || !user) {
        setErrorMessage('Invalid server response.');
        return;
      }

      const normalizedUser: LoginUser = {
        ...user,
        must_change_password: mustChangePassword,
      };

      await storage.setItem('userToken', token);
      await storage.setItem('userData', JSON.stringify(normalizedUser));

      if (mustChangePassword) {
        router.replace({ pathname: '/profile', params: { forcePasswordChange: '1' } });
      } else {
        router.replace('/home');
      }
    } catch (error: unknown) {
      if (isAxiosError<{ message?: string }>(error)) {
        const status = error.response?.status;

        if (status === 429) {
          setErrorMessage('Too many login attempts. Please wait a minute and try again.');
        } else if (error.response?.data?.message) {
          setErrorMessage(error.response.data.message);
        } else {
          setErrorMessage('An error occurred while connecting to the server.');
        }

        if (!status || status >= 500) {
          console.warn('Login server/network error:', error.message);
        }
      } else {
        console.warn('Unexpected login error:', error);
        setErrorMessage('An error occurred while connecting to the server.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppScreen variant="form">
      <AppHeading variant="title">SzafranQueue</AppHeading>

      {errorMessage ? <AppText variant="error" className="mb-2.5">{errorMessage}</AppText> : null}

      {registered ? (
        <AppText variant="success" className="mb-2.5">
          The account has been created. Wait for the manager to approve it. You can log in after approval.
        </AppText>
      ) : null}

      <AppInput
        placeholder="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={() => (passwordInputRef.current as any)?.focus()}
        maxLength={255}
      />
      <AppInput
        ref={passwordInputRef}
        placeholder="Password"
        secureTextEntry
        autoComplete="password"
        returnKeyType="done"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={onLogin}
        maxLength={255}
      />

      <AppButton title="Log in" variant="secondary" loading={isLoading} onPress={onLogin} />
      <AppLink title="Register" onPress={() => router.push('/register')} />
    </AppScreen>
  );
}