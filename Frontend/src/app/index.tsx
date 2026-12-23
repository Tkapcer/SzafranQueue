import { useRouter, useLocalSearchParams } from 'expo-router'; // nawigacja między ekranami
import {useEffect, useState} from 'react'; // hook trzyma dane i po zmianie odświeżają ekran
import { ComponentRef, useRef } from 'react';

import { AppScreen, AppHeading, AppText, AppInput, AppButton, AppLink } from '@/components/app';

import { storage } from '@/services/storage';
import { api } from '@/services/api'; // Upewnij się, że ścieżka do Twojej konfiguracji Axios jest poprawna
import { isAxiosError } from 'axios';

export default function LoginScreen() {
  const router = useRouter(); // hook do nawigacji między ekranami
  const passwordInputRef = useRef<ComponentRef<typeof AppInput>>(null); // referencja do pola hasła, aby móc ustawić fokus po wciśnięciu "next" na polu email

  useEffect(() => {
    const checkExistingSession = async () => {
      const token = await storage.getItem('userToken');
      if (token) {
        router.replace('/home');
      }
    };
    checkExistingSession();
  }, []);
  const [email, setEmail] = useState(''); // email to aktualna wartość, setEmail do zmiany, '' wartość początkowa
  const [password, setPassword] = useState(''); // analogicznie
  const { registered } = useLocalSearchParams<{ registered?: string }>()

  // Obsluga stanu ładowania i błędów
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const onLogin = async () => {
    if (!email || !password) {
      setErrorMessage('Enter email and password.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage('');

      // Wysłanie danych do backendu
      const response = await api.post('/login', {
        email,
        password,
      });

      const token = response.data.token;
      const user = response.data.user; // Złapanie obiektu użytkownika z odpowiedzi

      await storage.setItem('userToken', token);
      await storage.setItem('userData', JSON.stringify(user));

      router.replace('/home');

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

        // Nie wywołuj console.error dla spodziewanych błędów 4xx (401, 403, 422, 429)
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
        returnKeyType="done"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={onLogin}
        maxLength={72}
      />

      <AppButton title="Log in" variant="secondary" loading={isLoading} onPress={onLogin} />
      <AppLink title="Register" onPress={() => router.push('/register')} />
    </AppScreen>
  );
}