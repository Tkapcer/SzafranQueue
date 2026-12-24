import { useRouter } from 'expo-router';
import { useState, useEffect, ComponentRef, useRef } from 'react';
import { Alert, View, Linking, Platform } from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { api } from '@/services/api';
import { storage } from '@/services/storage';
import {
  AppScreen, AppHeading, AppText, AppInput, AppSelect, AppButton, AppLink, AppLoadingScreen,
} from '@/components/app';

type FileAsset = {
  uri: string;
  name: string;
  type: string;
};

interface Role {
  id: number;
  name: string;
  alias: string;
}

export default function RegisterScreen() {
  const router = useRouter();

  // 1. Sprawdzenie czy gość nie jest przypadkiem zalogowany
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [albumNumber, setAlbumNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [idCardFront, setIdCardFront] = useState<FileAsset | null>(null);
  const [idCardBack, setIdCardBack] = useState<FileAsset | null>(null);

  const emailInputRef = useRef<ComponentRef<typeof AppInput>>(null);
  const passwordInputRef = useRef<ComponentRef<typeof AppInput>>(null);
  const surnameInputRef = useRef<ComponentRef<typeof AppInput>>(null);
  const roleSelectRef = useRef<ComponentRef<typeof AppSelect>>(null);

  //potwierdzenie hasła
  const [confirmPassword, setConfirmPassword] = useState('');
  const confirmPasswordInputRef = useRef<ComponentRef<typeof AppInput>>(null);

  const isStudent = selectedRoleId === '2';

  const handleRoleChange = (roleId: string) => {
    setSelectedRoleId(roleId);
    if (roleId !== '2') {
      setAlbumNumber('');
    }
  };

  // 2. Jeśli zalogowany -> odeślij do /home
  useEffect(() => {
    const checkLoggedIn = async () => {
      try {
        const token = await storage.getItem('userToken');
        if (token) {
          router.replace('/home');
          return;
        }
      } catch (e) {
        // Ignoruj błąd odczytu
      } finally {
        setIsCheckingAuth(false);
      }
    };

    checkLoggedIn();
  }, []);

  // 3. Pobranie dostępnych ról do rejestracji
  useEffect(() => {
    api.get('/roles')
        .then((res) => {
          const data = res.data?.data ?? res.data;
          setRoles(Array.isArray(data) ? data : []);
        })
        .catch((err) => console.error('Error fetching roles:', err));
  }, []);

  const handleCamera = async (side: 'front' | 'back') => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
          'Permission Denied',
          'Camera access has been blocked. Please go to device settings to enable it.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Settings', onPress: () => Linking.openSettings() }
          ]
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync();

    if (!result.canceled) {
      const asset = result.assets[0];

      let fileName = asset.fileName;
      if (!fileName) {
        const extension = asset.uri.split('.').pop() || 'jpg';
        fileName = `photo_${side}_${Date.now()}.${extension}`;
      }

      const file = {
        uri: asset.uri,
        name: fileName,
        type: asset.mimeType || 'image/jpeg'
      };

      side === 'front' ? setIdCardFront(file) : setIdCardBack(file);
    }
  };

  const handleGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'We need permission to access your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 2,
    });

    if (!result.canceled && result.assets) {
      if (result.assets.length === 2) {
        setIdCardFront({ uri: result.assets[0].uri, name: result.assets[0].fileName || 'front.jpg', type: result.assets[0].mimeType || 'image/jpeg' });
        setIdCardBack({ uri: result.assets[1].uri, name: result.assets[1].fileName || 'back.jpg', type: result.assets[1].mimeType || 'image/jpeg' });
      } else if (result.assets.length === 1) {
        const file = { uri: result.assets[0].uri, name: result.assets[0].fileName || 'front.jpg', type: result.assets[0].mimeType || 'image/jpeg' };
        if (!idCardFront) setIdCardFront(file);
        else setIdCardBack(file);
      }
    }
  };

  const submitRegistration = async () => {
    try {
      setIsLoading(true);
      setErrorMessage('');

      const formData = new FormData();
      formData.append('name', name);
      formData.append('surname', surname);
      formData.append('email', email);
      formData.append('password', password);
      formData.append('role_id', selectedRoleId);
      formData.append('password_confirmation', confirmPassword);

      if (isStudent && albumNumber.trim()) {
        formData.append('album_number', albumNumber.trim());
      }

      const appendFile = async (key: string, file: FileAsset) => {
        if (Platform.OS === 'web') {
          const response = await fetch(file.uri);
          const blob = await response.blob();
          formData.append(key, blob, file.name);
        } else {
          formData.append(key, file as any);
        }
      };

      if (idCardFront) {
        await appendFile('id_card_photo_front', idCardFront);
      }
      if (idCardBack) {
        await appendFile('id_card_photo_back', idCardBack);
      }

      await api.post('/register', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      router.replace({ pathname: '/', params: { registered: 'true' } });
    } catch (error: any) {
      if (error.response?.status === 429) {
        setErrorMessage('Too many registration attempts. Please try again in a few minutes.');
      } else if (error.response?.data?.errors) {
        const firstKey = Object.keys(error.response.data.errors)[0];
        setErrorMessage(error.response.data.errors[firstKey][0]);
      } else {
        setErrorMessage('Error during registration. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const onRegister = () => {
    if (!name || !surname || !email || !password || !confirmPassword|| !selectedRoleId || (isStudent && !albumNumber.trim())) {
      setErrorMessage('All fields are required.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    if (Boolean(idCardFront) !== Boolean(idCardBack)) {
      setErrorMessage('Add both sides of your ID card or remove the photo.');
      return;
    }

    if (!(idCardFront || idCardBack)) {
      if (Platform.OS === 'web') {
        const userConfirmed = window.confirm(
            "No ID photos selected\n\nIf you register without ID photos, you will need to visit the porter in person to verify your account. Do you want to continue?"
        );
        if (userConfirmed) {
          submitRegistration();
        }
      } else {
        Alert.alert(
            'No ID photos selected',
            'If you register without ID photos, you will need to visit the porter in person to verify your account. Do you want to continue?',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Continue', onPress: () => submitRegistration() }
            ]
        );
      }
    } else {
      submitRegistration();
    }
  };

  // 4. Wczesne wyjście w trakcie weryfikacji sesji
  if (isCheckingAuth) {
    return <AppLoadingScreen />;
  }

  return (
      <AppScreen variant="form">
        <AppHeading variant="title">Registration</AppHeading>

        {errorMessage ? <AppText variant="error" className="mb-2.5">{errorMessage}</AppText> : null}

        <AppInput
            placeholder="Name"
            returnKeyType="next"
            submitBehavior="submit"
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => (surnameInputRef.current as any)?.focus()}
            maxLength={255}
        />
        <AppInput
            ref={surnameInputRef}
            placeholder="Surname"
            value={surname}
            onChangeText={setSurname}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => (roleSelectRef.current as any)?.focus()}
            maxLength={255}
        />
        <AppSelect
            ref={roleSelectRef}
            value={selectedRoleId}
            onChange={handleRoleChange}
            placeholder="Select role"
            options={roles.map((r) => ({ label: r.alias || r.name, value: r.id.toString() }))}
        />

        {isStudent && (
            <AppInput
                placeholder="Album number"
                value={albumNumber}
                onChangeText={setAlbumNumber}
                autoCapitalize="none"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => (emailInputRef.current as any)?.focus()}
                maxLength={50}
            />
        )}

        <View className="mb-4 p-3 border border-input rounded-lg gap-2">
          <AppText className="text-center font-bold">ID photos</AppText>
          <AppText variant="muted" className="text-center text-xs">
            Add both sides, or skip and show your ID to the porter.
          </AppText>

          <AppButton title="Pick from gallery (1 or 2 photos)" variant="secondary" onPress={handleGallery} />

          <View className="flex-row gap-2">
            <View className="flex-1 gap-1">
              <AppButton title={idCardFront ? 'Retake front' : 'Camera - Front'} variant="secondary" onPress={() => handleCamera('front')} />
              <AppText variant="muted" className="text-center text-xs">
                {idCardFront ? '✓ Front added' : 'Front missing'}
              </AppText>
            </View>
            <View className="flex-1 gap-1">
              <AppButton title={idCardBack ? 'Retake back' : 'Camera - Back'} variant="secondary" onPress={() => handleCamera('back')} />
              <AppText variant="muted" className="text-center text-xs">
                {idCardBack ? '✓ Back added' : 'Back missing'}
              </AppText>
            </View>
          </View>

          {(idCardFront || idCardBack) && (
            <AppLink
              title="Remove photos"
              onPress={() => {
                setIdCardFront(null);
                setIdCardBack(null);
              }}
            />
          )}
        </View>

        <AppInput
            ref={emailInputRef}
            placeholder="Email"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => (passwordInputRef.current as any)?.focus()}
            maxLength={255}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
        />
        <AppInput
            ref={passwordInputRef}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => (confirmPasswordInputRef.current as any)?.focus()}
            maxLength={72}
        />

        <AppInput
            ref={confirmPasswordInputRef}
            placeholder="Confirm password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={onRegister}
            maxLength={72}
        />

        <AppButton title="Register" variant="secondary" loading={isLoading} onPress={onRegister} />
        <AppLink title="Log in" onPress={() => router.replace('/')} />
      </AppScreen>
  );
}