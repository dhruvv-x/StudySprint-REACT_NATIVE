import { useLocalSearchParams, useRouter } from 'expo-router';

import { TasksScreen } from '../../screens/tasks-screen';

export default function TasksRoute() {
  const router = useRouter();
  const { subjectId } = useLocalSearchParams<{ subjectId: string }>();
  const id = Number(subjectId);
  if (!Number.isInteger(id)) return null;
  return <TasksScreen subjectId={id} onBack={() => router.back()} />;
}
