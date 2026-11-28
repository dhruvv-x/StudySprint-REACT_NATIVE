import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { withAlpha } from '../theme/colors';
import { neuInset, neuRaised } from '../theme/neumorphic';
import { Radius, Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { typography, type TypographyVariant } from '../theme/typography';

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

type ColorKey = 'onBackground' | 'onSurface' | 'onSurfaceVariant' | 'textTertiary' | 'primary' | 'error' | 'overrun' | 'skipped';

interface AppTextProps {
  variant?: TypographyVariant;
  color?: ColorKey;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  children: ReactNode;
}

/** Compose ke Text(style = MaterialTheme.typography.x, color = ...) jaisa. */
export function AppText({ variant = 'bodyMedium', color = 'onBackground', style, numberOfLines, children }: AppTextProps) {
  const { colors } = useAppTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[typography[variant], { color: colors[color] }, style]}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

interface AppCardProps {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Simple card: lists ke liye. Safed surface, patli border, shadow nahi. */
export function AppCard({ onPress, style, children }: AppCardProps) {
  const { colors } = useAppTheme();
  const base: ViewStyle = {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: Spacing.lg,
    overflow: 'hidden',
  };
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}

/** Neumorphic ubhra hua card: sirf timer jaisi hero cheezon ke liye. */
export function RaisedCard({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        { width: '100%', padding: Spacing.xl, gap: Spacing.md },
        neuRaised(theme, { elevation: 10 }),
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

interface ButtonProps {
  text: string;
  onPress: () => void;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({ text, onPress, enabled = true, style }: ButtonProps) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled }}
      style={({ pressed }) => [
        {
          height: 48,
          paddingHorizontal: Spacing.xl,
          borderRadius: Radius.control,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: enabled ? colors.primary : withAlpha(colors.onSurface, 0.12),
          opacity: pressed && enabled ? 0.88 : 1,
        },
        style,
      ]}
    >
      <Text
        style={[typography.labelLarge, { color: enabled ? colors.onPrimary : withAlpha(colors.onSurface, 0.38) }]}
      >
        {text}
      </Text>
    </Pressable>
  );
}

export function SecondaryButton({ text, onPress, enabled = true, style }: ButtonProps) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled }}
      style={({ pressed }) => [
        {
          height: 48,
          paddingHorizontal: Spacing.xl,
          borderRadius: Radius.control,
          borderWidth: 1,
          borderColor: colors.outlineVariant,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed && enabled ? withAlpha(colors.primary, 0.1) : 'transparent',
        },
        style,
      ]}
    >
      <Text
        style={[typography.labelLarge, { color: enabled ? colors.primary : withAlpha(colors.onSurface, 0.38) }]}
      >
        {text}
      </Text>
    </Pressable>
  );
}

/** Material ke TextButton jaisa: sirf text, primary color. */
export function TextButton({ text, onPress, color }: { text: string; onPress: () => void; color?: string }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        minHeight: 40,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        borderRadius: Radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? withAlpha(color ?? colors.primary, 0.1) : 'transparent',
      })}
    >
      <Text style={[typography.labelLarge, { color: color ?? colors.primary }]}>{text}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Input (Material outlined text field: floating label)
// ---------------------------------------------------------------------------

interface AppTextFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  label: string;
  singleLine?: boolean;
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  autoFocus?: boolean;
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
}

/** Asli typeable input field. */
export function AppTextField({
  value,
  onChangeText,
  label,
  singleLine = true,
  keyboardType,
  returnKeyType,
  onSubmitEditing,
  autoFocus,
  maxLength,
  style,
}: AppTextFieldProps) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const floated = focused || value.length > 0;
  const anim = useRef(new Animated.Value(floated ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, { toValue: floated ? 1 : 0, duration: 150, useNativeDriver: false }).start();
  }, [floated, anim]);

  const labelTop = anim.interpolate({ inputRange: [0, 1], outputRange: [singleLine ? 16 : 16, -10] });
  const labelSize = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 12] });

  return (
    <View
      style={[
        {
          width: '100%',
          minHeight: 56,
          justifyContent: 'center',
          borderRadius: Radius.control,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.outline,
          backgroundColor: colors.surface,
        },
        style,
      ]}
    >
      <Animated.Text
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 12,
          top: labelTop,
          fontSize: labelSize,
          color: focused ? colors.primary : colors.onSurfaceVariant,
          backgroundColor: floated ? colors.surface : 'transparent',
          paddingHorizontal: 4,
        }}
      >
        {label}
      </Animated.Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        multiline={!singleLine}
        keyboardType={keyboardType}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        maxLength={maxLength}
        selectionColor={colors.primary}
        accessibilityLabel={label}
        style={[
          typography.bodyLarge,
          {
            color: colors.onSurface,
            paddingHorizontal: focused ? 14 : 15,
            paddingVertical: 15,
          },
        ]}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Headers, chips, empty state
// ---------------------------------------------------------------------------

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, actionLabel, onAction, style }: SectionHeaderProps) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
        style,
      ]}
    >
      <Text style={[typography.titleMedium, { color: colors.onBackground }]}>{title}</Text>
      {actionLabel ? <TextButton text={actionLabel} onPress={onAction ?? (() => {})} /> : null}
    </View>
  );
}

export type ChipKind = 'Success' | 'Overrun' | 'Skipped' | 'Neutral';

export function StatusChip({ label, kind, style }: { label: string; kind: ChipKind; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  let background: string;
  let content: string;
  switch (kind) {
    case 'Success':
      background = colors.primaryContainer;
      content = colors.onPrimaryContainer;
      break;
    case 'Overrun':
      background = colors.overrunContainer;
      content = colors.overrun;
      break;
    case 'Skipped':
      background = colors.skippedContainer;
      content = colors.skipped;
      break;
    default:
      background = colors.surfaceVariant;
      content = colors.onSurfaceVariant;
  }
  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: background,
          borderRadius: Radius.chip,
          paddingHorizontal: Spacing.md,
          paddingVertical: Spacing.xs + 2,
        },
        style,
      ]}
    >
      <Text style={[typography.labelMedium, { color: content }]}>{label}</Text>
    </View>
  );
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface EmptyStateProps {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        width: '100%',
        paddingHorizontal: Spacing.xl,
        paddingVertical: Spacing.xxl,
        alignItems: 'center',
        gap: Spacing.sm,
      }}
    >
      <MaterialCommunityIcons name={icon} size={36} color={colors.textTertiary} />
      <Text style={[typography.titleMedium, { color: colors.onBackground, textAlign: 'center' }]}>{title}</Text>
      <Text style={[typography.bodyMedium, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>{message}</Text>
      {actionLabel ? <TextButton text={actionLabel} onPress={onAction ?? (() => {})} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Timer progress (neumorphic inset track)
// ---------------------------------------------------------------------------

/** progress: 0..1. Overrun mein amber ho jaata hai. */
export function TimerProgressBar({
  progress,
  overrun = false,
  style,
}: {
  progress: number;
  overrun?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useAppTheme();
  const anim = useRef(new Animated.Value(Math.min(1, Math.max(0, progress)))).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.min(1, Math.max(0, progress)),
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [progress, anim]);

  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const fillColor = overrun ? theme.colors.overrun : theme.colors.primary;

  return (
    <View style={[{ width: '100%', height: 12, padding: 2 }, neuInset(theme, { radius: 6, depth: 3 }), style]}>
      <Animated.View style={{ width, height: '100%', borderRadius: 4, backgroundColor: fillColor }} />
    </View>
  );
}
