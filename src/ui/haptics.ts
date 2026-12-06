// Small wrappers so screens say what happened, not which vibration to play.
// Haptics are a nice-to-have: on devices without them (or in Expo web) the
// call fails quietly instead of breaking the tap.
import * as Haptics from 'expo-haptics';

/** A spend was saved (Mine / Ours / Ignore / batch). */
export function hapticSaved(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Something needs attention before saving (e.g. no category picked). */
export function hapticWarning(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
