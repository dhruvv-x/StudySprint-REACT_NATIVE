import { useRouter } from 'expo-router';

import { SubjectsScreen } from '../screens/subjects-screen';

export default function SubjectsRoute() {
  const router = useRouter();
  return (
    <SubjectsScreen
      onOpenSubject={(subjectId) => router.push({ pathname: '/tasks/[subjectId]', params: { subjectId: String(subjectId) } })}
      onPlanSession={() => router.push('/create-session')}
      onOpenActive={() => router.push('/active-session')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
    />
  );
}
