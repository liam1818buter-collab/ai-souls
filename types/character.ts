export type CharacterClass = 'Knight' | 'Mage' | 'Rogue';

export interface BaseStats {
  STR: number;
  DEX: number;
  INT: number;
  VIT: number;
}

export interface Personality {
  aggressiveDefensive: number; // 0 = Aggressive, 100 = Defensive
  greedyAltruistic: number;    // 0 = Greedy, 100 = Altruistic
  cautiousReckless: number;    // 0 = Cautious, 100 = Reckless
  honorablePragmatic: number;  // 0 = Honorable, 100 = Pragmatic
  sociableLoneWolf: number;    // 0 = Sociable, 100 = Lone Wolf
}

export interface Character {
  id?: string;
  name: string;
  class: CharacterClass;
  stats: BaseStats;
  personality: Personality;
  xp?: number;
  gold?: number;
  created_at?: string;
}

export const CLASS_STATS: Record<CharacterClass, BaseStats> = {
  Knight: { STR: 15, DEX: 8, INT: 5, VIT: 12 },
  Mage: { STR: 4, DEX: 7, INT: 16, VIT: 8 },
  Rogue: { STR: 8, DEX: 15, INT: 7, VIT: 10 },
};

export const PERSONALITY_LABELS: Record<keyof Personality, [string, string]> = {
  aggressiveDefensive: ['Aggressive', 'Defensive'],
  greedyAltruistic: ['Greedy', 'Altruistic'],
  cautiousReckless: ['Cautious', 'Reckless'],
  honorablePragmatic: ['Honorable', 'Pragmatic'],
  sociableLoneWolf: ['Sociable', 'Lone Wolf'],
};
