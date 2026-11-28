# Parity checklist: Kotlin app vs React Native app

Legend: **Code-checked** = compared against the Kotlin source / covered by automated tests.
**Phone-checked** = confirm on the iPhone (tick the box yourself).

## Screens and routes
| Kotlin route | RN file | Code-checked | Phone-checked |
|---|---|---|---|
| splash | `src/app/index.tsx` + `screens/splash-screen.tsx` | yes | [ ] |
| home | `src/app/home.tsx` + `screens/home-screen.tsx` | yes | [ ] |
| subjects | `src/app/subjects.tsx` | yes | [ ] |
| tasks/{subjectId} | `src/app/tasks/[subjectId].tsx` | yes | [ ] |
| create_session | `src/app/create-session.tsx` | yes | [ ] |
| active_session | `src/app/active-session.tsx` | yes | [ ] |
| summary/{sessionId} | `src/app/summary/[sessionId].tsx` | yes | [ ] |
| history | `src/app/history.tsx` | yes | [x] (5B OK) |
| analytics | `src/app/analytics.tsx` | yes | [x] (5B OK) |
| settings | `src/app/settings.tsx` | yes | [ ] |

## Navigation behaviour
- [ ] Splash -> Home (splash removed from back stack)
- [ ] Kill the app during a running session, reopen: Home, then Active on top, session paused, "recovered" prompt
- [ ] Create session -> Active replaces the create screen
- [ ] Finish or stop a session -> Summary replaces Active; Summary close -> back
- [ ] Back during a live session does nothing (Android back and iOS swipe)
- [ ] Screen stays awake during a live session

## Behaviour covered by automated tests
Domain rules (25), session engine incl. the 13 Kotlin instrumented cases + RecoveryFlagTest ideas (37),
create-session logic (15), summary / active text helpers (15), home + settings logic (7), history + analytics logic (15).

## Text parity
Every user-visible string in the Kotlin UI files was searched in the RN source. Only template-style strings and internal
log messages differ (those are built differently in TypeScript but produce the same text).

## Intentional, small differences
| Area | Difference | Why |
|---|---|---|
| Fonts | System font per platform | Native look on each phone |
| Material controls | Rebuilt by hand (Switch, Checkbox, Dialog, Snackbar, FilterChip) in `ui/controls.tsx` | Not available in React Native |
| Analytics 30-day labels | Day numbers centred over the bar and allowed to overflow | Kotlin could clip two-digit labels in very narrow cells |
| Launcher icon | New StudySprint icon | Kotlin project had the default template icon |
| Notch / home bar | Handled with safe-area insets | iOS needs it, Kotlin used edge-to-edge insets |

## Final end-to-end run (phone)
1. [ ] Add a subject, add 2-3 tasks with different priorities
2. [ ] Plan a session (breaks on), check the end-time line and the suggested times
3. [ ] Start, pause, resume, Done on one task, Skip on one, let one run over
4. [ ] Check the schedule-adjusted messages (shorter break / break removed)
5. [ ] Finish -> Summary numbers match what you did
6. [ ] Session shows in History (today) and in Analytics (daily bar, subject bar, planned vs actual)
7. [ ] Settings: change break minutes, goal, auto-advance, theme (System / Light / Dark) and confirm each takes effect
8. [ ] Close Expo Go completely and reopen: data is still there
9. [ ] Delete a session from History; delete a subject (its tasks go too)
