// STAND-IN (package 3 fills this file). The shape is fixed; the list is empty for now.

export interface AchievementDef {
  /** What toki.achievement() is called with: letters, digits, "_", "-", "." only, at most 32. */
  id: string;
  /** At most 40 characters. */
  name: string;
  /** One line, at most 120 characters. */
  description: string;
  /** One emoji. */
  icon: string;
  /** German texts for Toki's pages („…“ quotes, "ss" instead of "ß"). */
  name_de: string;
  description_de: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [];
