// Kotlin ke SubjectsScreen.kt ka port.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SubjectWithCounts } from '../domain/models';
import { useAppTheme } from '../theme/theme-provider';
import { Spacing } from '../theme/spacing';
import { AppCard, AppText, AppTextField, EmptyState, SecondaryButton } from '../ui/components';
import { AppDialog, DialogButton, DialogText, Fab, IconButton } from '../ui/controls';
import { paletteColor } from '../ui/format';
import { useSubjectsViewModel } from '../viewmodels/use-subjects-view-model';

type DialogState =
  | { kind: 'None' }
  | { kind: 'Add' }
  | { kind: 'Edit'; subject: SubjectWithCounts }
  | { kind: 'Delete'; subject: SubjectWithCounts };

interface SubjectsScreenProps {
  onOpenSubject: (subjectId: number) => void;
  onPlanSession: () => void;
  onOpenActive: () => void;
  onBack: () => void;
}

export function SubjectsScreen({ onOpenSubject, onPlanSession, onOpenActive, onBack }: SubjectsScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { subjects, hasLiveSession, addSubject, updateSubject, deleteSubject } = useSubjectsViewModel();
  const [dialog, setDialog] = useState<DialogState>({ kind: 'None' });
  const palette = colors.subjectColors;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.xl,
          paddingBottom: 96 + insets.bottom,
          paddingHorizontal: Spacing.screenHorizontal,
          gap: Spacing.md,
        }}
      >
        <IconButton icon="arrow-left" label="Back" color={colors.onBackground} onPress={onBack} style={{ marginLeft: -12 }} />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: Spacing.md,
            paddingBottom: Spacing.sm,
          }}
        >
          <View style={{ flexShrink: 1, gap: Spacing.xs }}>
            <AppText variant="headlineLarge">Subjects</AppText>
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              {subjects !== null ? `${subjects.length} total` : 'Loading...'}
            </AppText>
          </View>
          {/* Live session ho to naya plan nahi: wo chalte session ko abort kar deta. */}
          <SecondaryButton
            text={hasLiveSession ? 'Open session' : 'Plan session'}
            onPress={hasLiveSession ? onOpenActive : onPlanSession}
          />
        </View>

        {subjects !== null && subjects.length === 0 ? (
          <EmptyState
            icon="book-outline"
            title="No subjects yet"
            message="Tap the + button to create your first subject."
            actionLabel="Add subject"
            onAction={() => setDialog({ kind: 'Add' })}
          />
        ) : null}

        {subjects?.map((subject) => (
          <SubjectCard
            key={subject.id}
            subject={subject}
            dotColor={paletteColor(palette, subject.colorIndex)}
            onPress={() => onOpenSubject(subject.id)}
            onEdit={() => setDialog({ kind: 'Edit', subject })}
            onDelete={() => setDialog({ kind: 'Delete', subject })}
          />
        ))}
      </ScrollView>

      <Fab icon="plus" label="Add subject" onPress={() => setDialog({ kind: 'Add' })} />

      {dialog.kind === 'Add' ? (
        <SubjectDialog
          title="New subject"
          initialName=""
          initialColor={(subjects?.length ?? 0) % palette.length}
          onDismiss={() => setDialog({ kind: 'None' })}
          onConfirm={(name, color) => {
            addSubject(name, color);
            setDialog({ kind: 'None' });
          }}
        />
      ) : null}

      {dialog.kind === 'Edit' ? (
        <SubjectDialog
          key={dialog.subject.id}
          title="Edit subject"
          initialName={dialog.subject.name}
          initialColor={Math.min(Math.max(dialog.subject.colorIndex, 0), palette.length - 1)}
          onDismiss={() => setDialog({ kind: 'None' })}
          onConfirm={(name, color) => {
            updateSubject(dialog.subject.id, name, color);
            setDialog({ kind: 'None' });
          }}
        />
      ) : null}

      {dialog.kind === 'Delete' ? (
        <AppDialog
          title={`Delete "${dialog.subject.name}"?`}
          onDismiss={() => setDialog({ kind: 'None' })}
          dismissButton={<DialogButton text="Cancel" onPress={() => setDialog({ kind: 'None' })} />}
          confirmButton={
            <DialogButton
              text="Delete"
              color={colors.error}
              onPress={() => {
                deleteSubject(dialog.subject.id);
                setDialog({ kind: 'None' });
              }}
            />
          }
        >
          <DialogText>All tasks in this subject will also be deleted. Past session history will be kept.</DialogText>
        </AppDialog>
      ) : null}
    </View>
  );
}

function SubjectCard({
  subject,
  dotColor,
  onPress,
  onEdit,
  onDelete,
}: {
  subject: SubjectWithCounts;
  dotColor: string;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useAppTheme();
  const noTasks = subject.pendingCount + subject.completedCount === 0;
  return (
    <AppCard onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: dotColor }} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="titleMedium" color="onSurface">
            {subject.name}
          </AppText>
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            {noTasks ? 'No tasks yet' : `${subject.pendingCount} pending \u00B7 ${subject.completedCount} done`}
          </AppText>
        </View>
        <IconButton icon="pencil-outline" label={`Edit ${subject.name}`} color={colors.onSurfaceVariant} onPress={onEdit} />
        <IconButton
          icon="delete-outline"
          label={`Delete ${subject.name}`}
          color={colors.onSurfaceVariant}
          onPress={onDelete}
        />
      </View>
    </AppCard>
  );
}

function SubjectDialog({
  title,
  initialName,
  initialColor,
  onDismiss,
  onConfirm,
}: {
  title: string;
  initialName: string;
  initialColor: number;
  onDismiss: () => void;
  onConfirm: (name: string, colorIndex: number) => void;
}) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const valid = name.trim().length > 0;

  return (
    <AppDialog
      title={title}
      onDismiss={onDismiss}
      dismissButton={<DialogButton text="Cancel" onPress={onDismiss} />}
      confirmButton={<DialogButton text="Save" enabled={valid} onPress={() => onConfirm(name.trim(), color)} />}
    >
      <View style={{ gap: Spacing.lg }}>
        <AppTextField label="Subject name" value={name} onChangeText={setName} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {colors.subjectColors.map((swatch, index) => (
            <Pressable
              key={index}
              onPress={() => setColor(index)}
              accessibilityRole="radio"
              accessibilityLabel={`Color ${index + 1}`}
              accessibilityState={{ selected: index === color }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: swatch,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {index === color ? <MaterialCommunityIcons name="check" size={18} color="#FFFFFF" /> : null}
            </Pressable>
          ))}
        </View>
      </View>
    </AppDialog>
  );
}
