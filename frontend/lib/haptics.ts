/**
 * Fire these in the same frame as the visual change. iOS Safari has no
 * Vibration API, so there they do nothing.
 */

function buzz(pattern: number | number[]) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Blocked before a user gesture, or by policy. Haptics are a bonus.
  }
}

export const haptics = {
  select: () => buzz(6),
  commit: () => buzz(14),
  result: (scored: boolean) => buzz(scored ? [12, 60, 18] : 32),
} as const;
