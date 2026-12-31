# Testing on Android

| What | Where it's tested | Real Android? |
|---|---|---|
| Presses, menus, the keyboard, swiping | `e2e/android`, on GitHub (`.github/workflows/android.yml`) | Yes: Chrome on an emulator |
| Layout at phone widths | Playwright at phone sizes | No: desktop Chromium in a small window |
| The Print button | Recordings in `lib/printRecordings.ts`, replayed by a unit test | Recorded once, on the `rp-pixel` emulator |
| Samsung Internet, Firefox, app browsers | By hand, `/print-check` on a phone | Only when someone does it |

**On Amelia's Mac.** The command-line tools are installed (since 2026-12-30): the SDK in
`~/Library/Android/sdk`, Java 17, and a Pixel with the Play Store, the AVD `rp-pixel`. Android Studio
isn't needed. `adb` and `emulator` aren't on the PATH; they're in the SDK's `platform-tools` and
`emulator` folders. Start the phone with `~/Library/Android/sdk/emulator/emulator -avd rp-pixel`, then
`npm run test:android`.

**The limit.** Playwright's "Pixel" has no
on-screen keyboard and no coast after a swipe, so it can't show the problems those cause. The
interaction fixes in PR 761 shipped without a check in real Android Chrome; the menu ones have since
been checked there.

**What runs now.** GitHub's Linux machines run an Android emulator at full speed, free for this
repository. The Android workflow boots a phone, serves the app from the same machine (the Firebase
emulators and stand-ins the other browser tests use; nothing reaches a real service) and presses
with the phone's own touch input. It runs on a pull request that touches how presses work, every
Monday, and by hand (Actions, Android, Run workflow). It is not a required check, so a phone that
won't boot never blocks a merge; a red run still has to be read.

Add a test when a problem needs the real keyboard, a real swipe or Android's Back button (which
leaves the page once the keyboard is closed). Anything
else belongs in the ordinary browser tests, which are faster.

**Still by hand.** Printing opens Android's own print screen, and Samsung Internet isn't on the
emulator until it's added from the Play Store. Use `rp-pixel` for printing, or a real phone.
