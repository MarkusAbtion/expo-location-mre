# expo-location MRE — foreground notification missing after swipe-close

Minimal reproducible example for a bug in `expo-location` where the foreground
service notification does not reappear when the user reopens the app after
swiping it closed on Android devices that keep the process alive (Samsung OneUI).

## Setup

```bash
npm install
npx expo run:android
```

Grant **location (always)** permission when prompted.

## Reproduce the bug

**Requires a Samsung Galaxy device (OneUI 6+) or any Android device configured
to keep app processes alive after task removal.**

1. Tap **Start tracking** — the foreground notification appears.
2. Open Recent Apps and swipe the app closed.
3. Reopen the app from the launcher (do NOT force-stop it).
4. Observe: the notification does **not** reappear, despite the app calling
   `startLocationUpdatesAsync` on resume (visible in the on-screen log).

## Logcat evidence

```bash
# After swipe + reopen on Samsung (buggy — setOptions path, no startForegroundService):
adb logcat | grep -E "LocationTaskConsumer|setOptions|didRegister|maybeStartForegroundService|mStopped"

# After force-stop + restart (works — didRegister path):
adb shell am force-stop com.locationmre
# relaunch app, start tracking — notification appears
```

On the buggy path you will see `setOptions` called but no `startForegroundService`
invocation and no `onStartCommand` log.

## Root cause

`LocationTaskService.kt` (compiled into the `expo-location` AAR):

1. `onTaskRemoved()` calls `stop()`, which sets `mStopped = true`.
2. `startForeground(Bundle)` checks `if (mStopped) return` and exits early.
3. On Samsung OneUI the **process stays alive** after a swipe. The task remains
   registered in `TaskManager`.
4. The next `startLocationUpdatesAsync` call (session restore) finds the task
   already registered and calls `setOptions()` — **not** `didRegister()`.
5. `setOptions` does **not** call `startForegroundService()`.
6. Therefore `onStartCommand` never fires, `mStopped` is never reset, and
   `startForeground` is blocked permanently.

## The fix

In `LocationTaskService.onStartCommand`, reset `mStopped` before calling
`startForeground`:

```kotlin
override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    mStopped = false  // reset so startForeground() is not blocked
    startForeground(...)
    return if (killService) START_NOT_STICKY else START_STICKY
}
```

This ensures that whenever Android delivers a new `onStartCommand` — whether via
`didRegister` or a direct `startForegroundService` call — the service can always
show the notification.
