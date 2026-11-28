// Kotlin ke AppContainer jaisa: har cheez ek hi baar banti hai, baaki app yahin se leti hai.
import { SessionRepository } from './data/session-repository';
import { SettingsStore } from './data/settings-store';
import { SubjectRepository } from './data/subject-repository';
import { TaskRepository } from './data/task-repository';
import { SessionEngine } from './engine/session-engine';

export const subjectRepository = new SubjectRepository();
export const taskRepository = new TaskRepository();
export const sessionRepository = new SessionRepository();
export const settingsStore = new SettingsStore();

export const engine = new SessionEngine({
  store: sessionRepository,
  tasks: taskRepository,
  getSettings: () => settingsStore.get(),
});

// App start par ek baar: adhoora session mile to PAUSED state mein wapas aata hai.
// recover() dobara bulane se bhi nuksaan nahi (session pehle se memory mein ho to kuch nahi karta).
void engine.recover();
