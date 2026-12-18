import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

export function SettingsSheet({children, visible, onClose, bottom = false}: {children: ReactNode; visible: boolean; onClose: () => void; bottom?: boolean}) {
  return <Modal visible={visible} transparent animationType={bottom?'slide':'fade'} onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.overlay,bottom && styles.bottom]}>
      <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.sheet,bottom && styles.bottomSheet]}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={styles.content}>
          {children}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.55)'},
  sheet: {maxHeight: '85%', width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: colors.card, borderRadius: 20},
  bottom: {justifyContent: 'flex-end', paddingHorizontal: 0},
  bottomSheet: {borderBottomLeftRadius:0,borderBottomRightRadius:0},
  content: {paddingHorizontal: 24, paddingVertical: 20},
});
