// Kotlin ke TasksScreen.kt ka port.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Priority, Task } from '../domain/models';
import { withAlpha } from '../theme/colors';
import { Radius, Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { typography } from '../theme/typography';
import { AppCard, AppText, AppTextField, EmptyState, SectionHeader, StatusChip } from '../ui/components';
import { AppDialog, Checkbox, DialogButton, DialogText, Fab, IconButton } from '../ui/controls';
import { paletteColor, PRIORITIES, priorityLabel } from '../ui/format';
import { useTasksViewModel } from '../viewmodels/use-tasks-view-model';

type TaskDialogState =
  | { kind: 'None' }
  | { kind: 'Add' }
  | { kind: 'Edit'; task: Task }
  | { kind: 'Delete'; task: Task };

export function TasksScreen({ subjectId, onBack }: { subjectId: number; onBack: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { uiState: state, addTask, updateTask, setCompleted, deleteTask } = useTasksViewModel(subjectId);
  const [dialog, setDialog] = useState<TaskDialogState>({ kind: 'None' });
  const dotColor = paletteColor(colors.subjectColors, state.colorIndex);
  const close = () => setDialog({ kind: 'None' });

  const renderCard = (task: Task) => (
    <TaskCard
      key={task.id}
      task={task}
      onToggle={(done) => setCompleted(task, done)}
      onEdit={() => setDialog({ kind: 'Edit', task })}
      onDelete={() => setDialog({ kind: 'Delete', task })}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.sm,
          paddingBottom: 96 + insets.bottom,
          paddingHorizontal: Spacing.screenHorizontal,
          gap: Spacing.md,
        }}
      >
        <View style={{ gap: Spacing.xs }}>
          <IconButton
            icon="arrow-left"
            label="Back"
            color={colors.onBackground}
            onPress={onBack}
            style={{ marginLeft: -12 }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: dotColor }} />
            <AppText variant="headlineLarge" style={{ flexShrink: 1 }}>
              {state.subjectName}
            </AppText>
          </View>
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            {state.isLoading ? 'Loading...' : `${state.pending.length} pending \u00B7 ${state.completed.length} done`}
          </AppText>
        </View>

        {!state.isLoading && state.pending.length === 0 && state.completed.length === 0 ? (
          <EmptyState
            icon="checkbox-marked-circle-outline"
            title="No tasks yet"
            message="Tap the + button to add the first task for this subject."
            actionLabel="Add task"
            onAction={() => setDialog({ kind: 'Add' })}
          />
        ) : null}

        {state.pending.length > 0 ? (
          <>
            <SectionHeader title={`Pending (${state.pending.length})`} />
            {state.pending.map(renderCard)}
          </>
        ) : null}

        {state.completed.length > 0 ? (
          <>
            <SectionHeader title={`Completed (${state.completed.length})`} />
            {state.completed.map(renderCard)}
          </>
        ) : null}
      </ScrollView>

      <Fab icon="plus" label="Add task" onPress={() => setDialog({ kind: 'Add' })} />

      {dialog.kind === 'Add' ? (
        <TaskEditDialog
          title="New task"
          initialTitle=""
          initialPriority="MEDIUM"
          initialMinutes={25}
          onDismiss={close}
          onConfirm={(name, priority, minutes) => {
            addTask(name, priority, minutes);
            close();
          }}
        />
      ) : null}

      {dialog.kind === 'Edit' ? (
        <TaskEditDialog
          key={dialog.task.id}
          title="Edit task"
          initialTitle={dialog.task.title}
          initialPriority={dialog.task.priority}
          initialMinutes={dialog.task.estimatedMinutes}
          onDismiss={close}
          onConfirm={(name, priority, minutes) => {
            updateTask(dialog.task, name, priority, minutes);
            close();
          }}
        />
      ) : null}

      {dialog.kind === 'Delete' ? (
        <AppDialog
          title={`Delete "${dialog.task.title}"?`}
          onDismiss={close}
          dismissButton={<DialogButton text="Cancel" onPress={close} />}
          confirmButton={
            <DialogButton
              text="Delete"
              color={colors.error}
              onPress={() => {
                deleteTask(dialog.task);
                close();
              }}
            />
          }
        >
          <DialogText>This task will be permanently deleted.</DialogText>
        </AppDialog>
      ) : null}
    </View>
  );
}

function TaskCard({
  task,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  onToggle: (completed: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <AppCard onPress={onEdit}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <Checkbox checked={task.isCompleted} onChange={onToggle} label={`Mark ${task.title} as done`} />
        <View style={{ flex: 1, gap: 6 }}>
          <AppText
            variant="titleMedium"
            color={task.isCompleted ? 'onSurfaceVariant' : 'onSurface'}
            style={{ textDecorationLine: task.isCompleted ? 'line-through' : 'none' }}
          >
            {task.title}
          </AppText>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <StatusChip label={priorityLabel(task.priority)} kind="Neutral" />
            <StatusChip label={`${task.estimatedMinutes} min`} kind="Neutral" />
          </View>
        </View>
        <IconButton
          icon="delete-outline"
          label={`Delete ${task.title}`}
          color={colors.onSurfaceVariant}
          onPress={onDelete}
        />
      </View>
    </AppCard>
  );
}

function TaskEditDialog({
  title,
  initialTitle,
  initialPriority,
  initialMinutes,
  onDismiss,
  onConfirm,
}: {
  title: string;
  initialTitle: string;
  initialPriority: Priority;
  initialMinutes: number;
  onDismiss: () => void;
  onConfirm: (title: string, priority: Priority, minutes: number) => void;
}) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(initialTitle);
  const [priority, setPriority] = useState<Priority>(initialPriority);
  const [minutesText, setMinutesText] = useState(String(initialMinutes));

  const parsed = minutesText.length > 0 ? Number.parseInt(minutesText, 10) : Number.NaN;
  const minutes = Number.isNaN(parsed) ? null : parsed;
  const isValid = name.trim().length > 0 && minutes !== null && minutes >= 1 && minutes <= 480;

  return (
    <AppDialog
      title={title}
      onDismiss={onDismiss}
      dismissButton={<DialogButton text="Cancel" onPress={onDismiss} />}
      confirmButton={
        <DialogButton text="Save" enabled={isValid} onPress={() => onConfirm(name.trim(), priority, minutes ?? 25)} />
      }
    >
      <View style={{ gap: Spacing.lg }}>
        <AppTextField label="Task title" value={name} onChangeText={setName} />

        <View style={{ gap: Spacing.sm }}>
          <AppText variant="labelMedium" color="onSurfaceVariant">
            Priority
          </AppText>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            {PRIORITIES.map((option) => {
              const selected = option === priority;
              return (
                <Pressable
                  key={option}
                  onPress={() => setPriority(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 40,
                    borderRadius: Radius.control,
                    borderWidth: 1,
                    borderColor: selected ? colors.primary : colors.outlineVariant,
                    backgroundColor: selected
                      ? pressed
                        ? withAlpha(colors.primary, 0.2)
                        : colors.primaryContainer
                      : colors.surfaceVariant,
                    alignItems: 'center',
                    justifyContent: 'center',
                  })}
                >
                  <Text
                    style={[
                      typography.labelLarge,
                      { color: selected ? colors.onPrimaryContainer : colors.onSurfaceVariant },
                    ]}
                  >
                    {priorityLabel(option)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AppTextField
          label="Estimated minutes (1-480)"
          value={minutesText}
          onChangeText={(value) => {
            if (value.length <= 3 && /^\d*$/.test(value)) setMinutesText(value);
          }}
          keyboardType="number-pad"
        />
      </View>
    </AppDialog>
  );
}
