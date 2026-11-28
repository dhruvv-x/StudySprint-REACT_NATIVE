# StudySprint (React Native / Expo)

A port of the native Android app **StudySprint** (Kotlin, Jetpack Compose, Room, DataStore, Coroutines) to
**React Native with Expo**, so the same app runs on Android and iOS. Same features, same behaviour, same look.
Fully offline: no network calls, no paid services.

## What the app does
- Subjects and tasks (priority Low / Medium / High per task)
- Plan a session: pick tasks, set minutes per task, optional breaks between tasks, time suggestions from your history
- Active session: big timer, pause / resume / done / skip / stop, overrun in amber, messages when the schedule adapts
- Adaptive rules (plain code, no AI): a task that runs over shortens the next break; skipping early removes the next break; finishing early shows a notice
- Summary, History (grouped by day, delete), Analytics (7 / 30 days), Settings (break length, auto-advance, daily goal, theme)
- Recovery: if the app is killed during a session, it comes back paused

## Run it
```powershell
cd C:\Dev\rn-new
npm install
npx expo install expo-sqlite @expo/vector-icons expo-font expo-keep-awake expo-status-bar react-native-safe-area-context
npx expo start --tunnel -c
```
Scan the QR code with the iPhone camera (Expo Go). Same Wi-Fi is not needed in tunnel mode.

## Run the tests (pure logic + engine, no phone needed)
```powershell
npm install --save-dev tsx
npm test
```
114 tests: domain rules, session engine (with a fake store and a fake clock), view-model logic.

## Folder map (Kotlin -> React Native)
| Kotlin | React Native |
|---|---|
| `AppContainer` (manual DI) | `src/app-container.ts` (singletons) |
| Room entities / DAOs / repositories | `src/data/*-repository.ts` on `expo-sqlite`, schema in `src/data/db.ts` |
| Room `Flow` | `src/data/events.ts` + `useLiveQuery` (re-runs a query after every write) |
| DataStore settings | `src/data/settings-store.ts` + `use-settings.ts` |
| `AdaptiveRules`, `SessionPlanner`, `TimeSuggestionRules`, `TimerMath` | `src/domain/*.ts` (same rules, unit tested) |
| `SessionEngine` (Mutex) | `src/engine/session-engine.ts` (promise-chain queue instead of a Mutex) |
| `ViewModel` + `StateFlow` | `src/viewmodels/use-*-view-model.ts` hooks (+ `*-logic.ts` pure helpers) |
| Compose screens | `src/screens/*-screen.tsx` |
| Material3 pieces (IconButton, Switch, Dialog, Snackbar...) | `src/ui/controls.tsx` |
| Neumorphic theme | `src/theme/*` (`neuRaised` / `neuInset` use React Native `boxShadow`, including inset) |
| `AppNavHost` | Expo Router files in `src/app/` (splash = `index.tsx`) |
| `keepScreenOn`, `BackHandler` | `expo-keep-awake`, `BackHandler` + iOS swipe-back disabled during a live session |

## How the timer stays correct
Time is never counted in a loop. The database stores `accumulatedActiveMs` and `lastResumedAt`;
elapsed time is `accumulatedActiveMs + (now - lastResumedAt)`. A 250 ms ticker only refreshes the UI, a 10 s
heartbeat saves progress, and a transition timer fires when the planned time is reached. Every state-changing
command goes through one promise queue, so two commands can never interleave.

## Notes for viva / report
- **Known design caveat:** on recovery after the app was killed, the time the app was dead (up to the planned time of
  the segment) is counted as studied time. This was true in the Kotlin app too and was kept on purpose (same behaviour).
- **Stale Kotlin test:** `AdaptiveRulesTest.earlyFinish_givesNoticeOnly` fails in the Kotlin project because the message now
  starts with "Finished 3 min ahead of plan...". Fix: change `startsWith("3 min")` to `contains("3 min")`.
- **Fonts:** system fonts on purpose (San Francisco on iPhone, Roboto on Android), so text looks native on each phone.
- **Icon:** the Kotlin project only had the default Android template icon, so a new StudySprint icon (neumorphic card with a timer)
  was drawn in the app's own colours.
- **Expo Go:** Expo Go always shows its own icon/name and ignores the custom splash. The StudySprint icon, name and native splash
  appear only in a development build or a store build.

## Parity checklist
See `docs/PARITY.md`.
