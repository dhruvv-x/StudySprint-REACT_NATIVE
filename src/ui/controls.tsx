// Material3 ke chhote controls jo Compose mein ready-made the (IconButton, Checkbox, Switch, FAB,
// AlertDialog, Snackbar). React Native mein ye nahi aate, isliye yahan same look mein bane hain.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { withAlpha } from '../theme/colors';
import { Radius } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { typography } from '../theme/typography';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// ---------------------------------------------------------------------------
// IconButton (48x48 touch area, 24 icon)
// ---------------------------------------------------------------------------

interface IconButtonProps {
  icon: IconName;
  /** Accessibility label (Kotlin ka contentDescription). */
  label: string;
  onPress: () => void;
  enabled?: boolean;
  /** Default: onSurface */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, label, onPress, enabled = true, color, style }: IconButtonProps) {
  const { colors } = useAppTheme();
  const tint = color ?? colors.onSurface;
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      style={({ pressed }) => [
        {
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed && enabled ? withAlpha(tint, 0.12) : 'transparent',
        },
        style,
      ]}
    >
      <MaterialCommunityIcons name={icon} size={24} color={enabled ? tint : withAlpha(tint, 0.38)} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Checkbox (Material3: 18dp box, 2dp border)
// ---------------------------------------------------------------------------

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 2,
          borderWidth: 2,
          borderColor: checked ? colors.primary : colors.onSurfaceVariant,
          backgroundColor: checked ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <MaterialCommunityIcons name="check" size={14} color={colors.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Switch (Material3: 52x32 track, thumb 16 -> 24)
// ---------------------------------------------------------------------------

export function AppSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const { colors } = useAppTheme();
  const anim = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, { toValue: checked ? 1 : 0, duration: 150, useNativeDriver: false }).start();
  }, [checked, anim]);

  // Track ke andar (border ke baad) 48 x 28 jagah hai.
  const thumbSize = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 24] });
  const thumbLeft = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 22] });
  const thumbTop = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 2] });

  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      hitSlop={8}
    >
      <View
        style={{
          width: 52,
          height: 32,
          borderRadius: 16,
          borderWidth: 2,
          borderColor: checked ? colors.primary : colors.outline,
          backgroundColor: checked ? colors.primary : colors.surfaceVariant,
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            left: thumbLeft,
            top: thumbTop,
            width: thumbSize,
            height: thumbSize,
            borderRadius: 12,
            backgroundColor: checked ? colors.onPrimary : colors.outline,
          }}
        />
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// FAB (primary color, Radius.control corners, bottom-right)
// ---------------------------------------------------------------------------

export function Fab({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        position: 'absolute',
        right: 16,
        bottom: 16 + insets.bottom,
        width: 56,
        height: 56,
        borderRadius: Radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        opacity: pressed ? 0.88 : 1,
        boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 8, color: 'rgba(0, 0, 0, 0.25)' }],
      })}
    >
      <MaterialCommunityIcons name={icon} size={24} color={colors.onPrimary} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// AlertDialog (Material3 jaisa). Sirf tab banao jab dikhana ho (Kotlin ki tarah `when (dialog)`).
// ---------------------------------------------------------------------------

export function DialogButton({
  text,
  onPress,
  enabled = true,
  color,
}: {
  text: string;
  onPress: () => void;
  enabled?: boolean;
  /** Default: primary. Delete ke liye error. */
  color?: string;
}) {
  const { colors } = useAppTheme();
  const tint = color ?? colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled }}
      style={({ pressed }) => ({
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed && enabled ? withAlpha(tint, 0.1) : 'transparent',
      })}
    >
      <Text style={[typography.labelLarge, { color: enabled ? tint : withAlpha(colors.onSurface, 0.38) }]}>{text}</Text>
    </Pressable>
  );
}

interface AppDialogProps {
  title: string;
  onDismiss: () => void;
  dismissButton: ReactNode;
  confirmButton: ReactNode;
  children: ReactNode;
}

export function AppDialog({ title, onDismiss, dismissButton, confirmButton, children }: AppDialogProps) {
  const { colors } = useAppTheme();
  return (
    <Modal transparent animationType="fade" onRequestClose={onDismiss} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}
      >
        <Pressable
          accessibilityLabel="Dismiss dialog"
          onPress={onDismiss}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.32)' }}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 560,
            minWidth: 280,
            backgroundColor: colors.surface,
            borderRadius: 28,
            padding: 24,
            gap: 16,
          }}
        >
          <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: '400', color: colors.onSurface }}>{title}</Text>
          {children}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingTop: 8 }}>
            {dismissButton}
            {confirmButton}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Dialog ke andar ka simple text (Material3 dialog supporting text). */
export function DialogText({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return <Text style={[typography.bodyMedium, { color: colors.onSurfaceVariant }]}>{children}</Text>;
}

// ---------------------------------------------------------------------------
// Snackbar
// ---------------------------------------------------------------------------

/**
 * Ek message dikhao, 4 second baad apne aap hat jaata hai.
 * Naya show() purane ko hata kar 4 second ka timer dobara shuru karta hai (Kotlin: currentSnackbarData?.dismiss()),
 * chahe message wahi ho. Isliye nonce alag se badhta hai.
 */
export function useSnackbar() {
  const [state, setState] = useState<{ message: string | null; nonce: number }>({ message: null, nonce: 0 });
  const show = useCallback((text: string) => setState((s) => ({ message: text, nonce: s.nonce + 1 })), []);
  const dismiss = useCallback(() => setState((s) => ({ message: null, nonce: s.nonce })), []);
  return { message: state.message, nonce: state.nonce, show, dismiss };
}

export function Snackbar({
  message,
  onDismiss,
  bottomOffset = 0,
  nonce = 0,
}: {
  message: string | null;
  onDismiss: () => void;
  /** Neeche kisi bar ke upar dikhana ho to uski height. */
  bottomOffset?: number;
  /** useSnackbar().nonce: wahi message dobara aaye to bhi timer restart. */
  nonce?: number;
}) {
  const { isDark } = useAppTheme();

  useEffect(() => {
    if (message === null) return;
    const handle = setTimeout(onDismiss, 4000);
    return () => clearTimeout(handle);
  }, [message, nonce, onDismiss]);

  if (message === null) return null;

  // Material3 ke inverseSurface / inverseOnSurface defaults.
  const background = isDark ? '#E6E1E5' : '#313033';
  const foreground = isDark ? '#313033' : '#F4EFF4';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottomOffset, padding: 12 }}>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="alert"
        style={{
          minHeight: 48,
          borderRadius: 4,
          backgroundColor: background,
          paddingHorizontal: 16,
          paddingVertical: 14,
          justifyContent: 'center',
          boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 6, color: 'rgba(0, 0, 0, 0.25)' }],
        }}
      >
        <Text style={[typography.bodyMedium, { color: foreground }]}>{message}</Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------------
// MinutesStepper (Create Session + Settings dono mein: ek hi jagah)
// ---------------------------------------------------------------------------

export function MinutesStepper({
  value,
  onValueChange,
  min,
  max,
  step,
}: {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: Radius.control,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        overflow: 'hidden',
      }}
    >
      <IconButton
        icon="minus"
        label="Decrease"
        enabled={value > min}
        onPress={() => onValueChange(Math.max(min, value - step))}
      />
      <Text style={[typography.labelLarge, { color: colors.onSurface, textAlign: 'center', minWidth: 64 }]}>
        {`${value} min`}
      </Text>
      <IconButton
        icon="plus"
        label="Increase"
        enabled={value < max}
        onPress={() => onValueChange(Math.min(max, value + step))}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// FilterChip (Material3: 32dp height, 8dp corners; selected = secondaryContainer)
// ---------------------------------------------------------------------------

export function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        height: 32,
        borderRadius: Radius.chip,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: selected ? 'transparent' : colors.outlineVariant,
        backgroundColor: selected
          ? colors.surfaceVariant
          : pressed
            ? withAlpha(colors.onSurfaceVariant, 0.1)
            : 'transparent',
      })}
    >
      <Text style={[typography.labelLarge, { color: selected ? colors.onBackground : colors.onSurfaceVariant }]}>
        {label}
      </Text>
    </Pressable>
  );
}
