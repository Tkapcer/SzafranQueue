import { useRouter, useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState, useCallback } from 'react';
import { storage } from '@/services/storage';

import { Box } from '@/components/ui/box';
import { Center } from '@/components/ui/center';
import { Spinner } from '@/components/ui/spinner';
import { ScrollView, Alert, AppState } from 'react-native';

import { echo } from '../lib/echo';

import {
  AppScreen, AppLoadingScreen, AppHeading, AppText, AppButton, AppCard, AppRow,
} from '@/components/app';
import { AppConfirmModal } from '@/components/app/AppConfirmModal';

import { api } from '@/services/api';

interface User {
  id: number;
  name: string;
  surname: string;
  email: string;
  role_id: number;
}

interface Room {
  id: number;
  number: string;
  has_piano: boolean;
  is_open: boolean;
  status: string;
  user_id?: number | null;
  current_user?: { id: number; role_id: number } | null;
}

export default function HomeScreen() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [isRoomsLoading, setIsRoomsLoading] = useState(true);
  const [reservingRoomId, setReservingRoomId] = useState<number | null>(null);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [pianoModalVisible, setPianoModalVisible] = useState(false);
  const isRedirectingToRoomRef = useRef(false);

  const loadData = async (silent = false) => {
    if (isRedirectingToRoomRef.current) return;

    try {
      let activeUser = user;
      if (!silent || !activeUser) {
        if (!silent) {
          setIsLoading(true);
        }
        const userDataString = await storage.getItem('userData');
        if (userDataString) {
          activeUser = JSON.parse(userDataString);
          setUser(activeUser);
        }
      }

      const response = await api.get<Room[]>('/rooms');
      const fetchedRooms = response.data;

      if (activeUser) {
        const occupiedRoom = fetchedRooms.find(
          (room) => room.status === 'occupied' && room.user_id === activeUser!.id
        );

        if (occupiedRoom) {
          isRedirectingToRoomRef.current = true;
          router.replace({
            pathname: '/currentRoom',
            params: {
              roomId: String(occupiedRoom.id),
              roomNumber: occupiedRoom.number,
            },
          });
          return;
        }
      }

      setRooms(fetchedRooms);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
      setIsRoomsLoading(false);
    }
  };

  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;

  useFocusEffect(
    useCallback(() => {
      loadDataRef.current(false);
    }, [])
  );

  useEffect(() => {
    const channel = echo.channel('queue');
    const handleQueueUpdate = () => {
      loadDataRef.current(true);
    };

    channel.listen('.queue.updated', handleQueueUpdate);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        loadDataRef.current(true);
      }
    });

    return () => {
      channel.stopListening('.queue.updated', handleQueueUpdate);
      appStateSub.remove();
    };
  }, []);

  const onLogout = async () => {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      const token = await storage.getItem('userToken');

      if (token) {
        await api.post('/logout', {}, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (error) {
      console.log('Error logging out:', error);
    } finally {
      echo.leave('queue');
      await storage.deleteItem('userToken');
      await storage.deleteItem('userData');

      setIsLoggingOut(false);
      router.replace('/');
    }
  };

  const getRoleName = (roleId: number) => {
    switch (roleId) {
      case 1: return 'Manager';
      case 2: return 'Student';
      case 3: return 'Lecturer';
      default: return 'Unknown';
    }
  };

  const onReserve = async (room: Room) => {
    try {
      setReservingRoomId(room.id);
      await api.post(`/rooms/${room.id}/occupy`);

      router.push({
        pathname: '/currentRoom',
        params: { roomId: room.id, roomNumber: room.number },
      });
    } catch (error: any) {
      console.error('Reserve room error:', error);
      Alert.alert('Błąd', error.response?.data?.message || 'Nie udało się zająć sali.');
      loadData(true);
    } finally {
      setReservingRoomId(null);
    }
  };

  const joinQueueWithPreference = async (requiresPiano: boolean) => {
    try {
      await api.post('/queue/join', { requires_piano: requiresPiano });
      router.push('/queue');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.message || 'Failed to join the queue.');
    }
  };

  if (isLoading) {
    return <AppLoadingScreen />;
  }

  const isManager = user?.role_id === 1;
  const isLecturer = user?.role_id === 3;

  const canBook = (room: Room) =>
      room.status === 'free' ||
      (isLecturer && room.status === 'occupied' && room.current_user?.role_id === 2);

  const filteredRooms = rooms.filter((room) => room.is_open || isManager);
  const isAnyFree = filteredRooms.some((room) => canBook(room));
  const isAnyOpen = filteredRooms.some((room) => room.is_open);

  const openPianoRooms = filteredRooms.filter((room) => room.is_open && room.has_piano);
  const isAnyPianoFree = openPianoRooms.some((room) => canBook(room));
  const canQueueForPianoOnly = isAnyFree && openPianoRooms.length > 0 && !isAnyPianoFree;

  const onJoinQueue = () => {
    // Gdy wolne są sale (np. bez pianina), a otwarte sale z pianinem są zajęte – zawsze zgłaszamy potrzebę pianina bez pytania
    if (canQueueForPianoOnly) {
      joinQueueWithPreference(true);
      return;
    }

    setPianoModalVisible(true);
  };

  return (
    <AppScreen variant="list">
      <AppHeading className="mb-8 text-center">Profile</AppHeading>

      {user ? (
        <AppCard className="items-center p-5 mb-10" space="xs">
          <AppText variant="muted">Logged in as:</AppText>
          <AppHeading variant="value">{user.name} {user.surname}</AppHeading>
          <AppText variant="muted">Role:</AppText>
          <AppHeading variant="value">{getRoleName(user.role_id)}</AppHeading>

            <AppButton
              title="Edit account"
              variant="secondary"
              className="w-full mb-4"
              onPress={() => router.push('/profile')}
            />
        </AppCard>
      ) : (
        <AppText variant="error" className="mb-5">Failed to load profile.</AppText>
      )}

      {isManager && (
        <AppButton
          title="Users"
          variant="secondary"
          className="w-full mb-4"
          onPress={() => router.push('/users')}
        />
      )}

      {isManager && (
        <AppButton
          title="Pending Users"
          variant="secondary"
          className="w-full mb-4"
          onPress={() => router.push('/pendingUsers')}
        />
      )}

      {!isManager && isAnyOpen && (!isAnyFree || canQueueForPianoOnly) && (
        <AppButton
          title={canQueueForPianoOnly ? 'Join the queue (piano)' : 'Join the queue'}
          variant="secondary"
          className="w-full mb-4"
          onPress={onJoinQueue}
        />
      )}

      <AppCard className="flex-1 min-h-0 mb-6 overflow-hidden">
        <AppRow divider="bottom">
          <AppText variant="bold" className="flex-1">Room</AppText>
          <AppText variant="bold" className="w-20">Piano</AppText>
          {isManager && <AppText variant="bold" className="w-20">Open</AppText>}
          <AppText variant="bold" className="w-20">Status</AppText>
          {isManager ? <Box className="w-20" /> : <Box className="w-28" />}
        </AppRow>

        {isRoomsLoading ? (
          <Center className="p-5">
            <Spinner size="small" />
          </Center>
        ) : filteredRooms.length === 0 ? (
          <AppText variant="muted" className="p-4 text-center">No rooms available.</AppText>
        ) : (
          <ScrollView className="flex-1">
            {filteredRooms.map((room, index) => (
              <AppRow key={room.id} divider={index > 0 ? 'top' : 'none'}>
                <AppText className="flex-1">{room.number}</AppText>
                <AppText variant="muted" className="w-20">{room.has_piano ? 'piano' : 'no piano'}</AppText>

                {isManager && (
                  <AppText variant="muted" className="w-20">{room.is_open ? 'open' : 'closed'}</AppText>
                )}

                <AppText variant="muted" className="w-20">{room.status}</AppText>

                {isManager ? (
                  <AppButton
                    title="Edit"
                    variant="secondary"
                    size="sm"
                    className="w-20"
                    onPress={() => router.push({ pathname: '/editRoom', params: { action: 'edit', id: room.id } })}
                  />
                ) : (
                  canBook(room) ? (
                    <AppButton
                      title="Book"
                      size="sm"
                      className="w-28"
                      loading={reservingRoomId === room.id}
                      onPress={() => onReserve(room)}
                    />
                  ) : (
                    <Box className="w-28" />
                  )
                )}
              </AppRow>
            ))}
          </ScrollView>
        )}
      </AppCard>

      {isManager && (
        <AppButton
          title="Add new room"
          className="w-full mb-3"
          onPress={() => router.push({ pathname: '/editRoom', params: { action: 'new' } })}
        />
      )}

      <AppButton
        title="Log out"
        variant="secondary"
        loading={isLoggingOut}
        onPress={onLogout}
      />

      <AppConfirmModal
        visible={pianoModalVisible}
        title="Piano preference"
        message="Do you need a room with a piano?"
        yesLabel="Yes"
        noLabel="No"
        onYes={() => {
          setPianoModalVisible(false);
          joinQueueWithPreference(true);
        }}
        onNo={() => {
          setPianoModalVisible(false);
          joinQueueWithPreference(false);
        }}
      />
    </AppScreen>
  );
}