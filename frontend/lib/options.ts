/**
 * A fifth option reuses the first colour but keeps its own letter, so the
 * letter is the source of truth.
 */

const OPTION_COLORS = [
  "var(--color-option-a)",
  "var(--color-option-b)",
  "var(--color-option-c)",
  "var(--color-option-d)",
] as const;

export function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export function optionColor(index: number): string {
  return OPTION_COLORS[index % OPTION_COLORS.length];
}

/** Server option lists arrive unordered; everything renders them by position. */
export function byOrderIndex<T extends { orderIndex: number }>(
  items: T[],
): T[] {
  return items.toSorted((a, b) => a.orderIndex - b.orderIndex);
}
