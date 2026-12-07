import { Modal, View } from 'react-native';
import { AppHeading, AppText, AppButton } from '@/components/app';

interface AppConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  yesLabel?: string;
  noLabel?: string;
  onYes: () => void;
  onNo: () => void;
}

export function AppConfirmModal({
  visible,
  title,
  message,
  yesLabel = 'Yes',
  noLabel = 'No',
  onYes,
  onNo,
}: AppConfirmModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onNo}
    >
      <View
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)' }}
        className="flex-1 items-center justify-center px-6"
      >
        <View
          style={{
            backgroundColor: '#1f0808',
            borderColor: 'rgba(255, 255, 255, 0.25)',
            borderWidth: 1,
          }}
          className="w-full max-w-md rounded-2xl p-6 shadow-xl"
        >
          <AppHeading className="text-center mb-2">{title}</AppHeading>
          <AppText variant="muted" className="text-center mb-6">
            {message}
          </AppText>

          <View className="flex-row gap-3">
            <AppButton
              title={noLabel}
              variant="secondary"
              className="flex-1"
              onPress={onNo}
            />
            <AppButton
              title={yesLabel}
              className="flex-1"
              onPress={onYes}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}