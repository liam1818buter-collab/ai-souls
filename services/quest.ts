import { BaseStats } from '@/types/character';

// ============================================================================
// Types
// ============================================================================

export type QuestType = 'combat' | 'escort' | 'defense';
export type QuestDifficulty = 'peaceful' | 'normal' | 'hard';
export type QuestStatus = 'pending' | 'active' | 'completed' | 'failed';

export interface QuestRewards {
  xp: number;
  gold: number;
}

export interface QuestEncounter {
  id: string;
  name: string;
  description: string;
  requiredStats: Partial<BaseStats>;
  statThreshold: number; // Minimum total of relevant stats to succeed
}

export interface Quest {
  id: string;
  name: string;
  type: QuestType;
  difficulty: QuestDifficulty;
  durationMinutes: number;
  baseRewards: QuestRewards;
  encounters: QuestEncounter[];
  description: string;
}

export interface QuestProgress {
  id?: string;
  questId: string;
  characterId: string;
  startTime: string; // ISO timestamp
  currentProgress: number; // 0-100 percentage
  status: QuestStatus;
  encounterResults?: EncounterResult[];
  completedAt?: string;
  rewardsEarned?: QuestRewards;
}

export interface EncounterResult {
  encounterId: string;
  success: boolean;
  roll: number; // Dice roll or random factor
  statUsed: keyof BaseStats;
}

export interface QuestOutcome {
  success: boolean;
  totalEncounters: number;
  successfulEncounters: number;
  rewards: QuestRewards;
  characterDied: boolean;
  message: string;
}

// ============================================================================
// Difficulty Configuration
// ============================================================================

export const DIFFICULTY_CONFIG: Record<QuestDifficulty, {
  statMultiplier: number;
  xpMultiplier: number;
  goldMultiplier: number;
  encounterCount: number;
  deathPenalty: boolean;
}> = {
  peaceful: {
    statMultiplier: 0.6,
    xpMultiplier: 0.5,
    goldMultiplier: 0.6,
    encounterCount: 2,
    deathPenalty: false,
  },
  normal: {
    statMultiplier: 1.0,
    xpMultiplier: 1.0,
    goldMultiplier: 1.0,
    encounterCount: 3,
    deathPenalty: true,
  },
  hard: {
    statMultiplier: 1.5,
    xpMultiplier: 1.8,
    goldMultiplier: 1.6,
    encounterCount: 4,
    deathPenalty: true,
  },
};

// ============================================================================
// Seed Quests (3 types × 3 difficulties)
// ============================================================================

const BASE_DURATION_MIN = 90;
const BASE_DURATION_MAX = 180;

// Helper to generate duration based on difficulty
const getDuration = (difficulty: QuestDifficulty): number => {
  const base = Math.floor(Math.random() * (BASE_DURATION_MAX - BASE_DURATION_MIN + 1)) + BASE_DURATION_MIN;
  // Hard quests take longer
  const multiplier = difficulty === 'hard' ? 1.2 : difficulty === 'normal' ? 1.0 : 0.9;
  return Math.round(base * multiplier);
};

// Generate encounters for a quest
const generateEncounters = (type: QuestType, difficulty: QuestDifficulty): QuestEncounter[] => {
  const config = DIFFICULTY_CONFIG[difficulty];
  const encounters: QuestEncounter[] = [];
  
  const encounterTemplates: Record<QuestType, Array<{ name: string; description: string; primaryStat: keyof BaseStats }>> = {
    combat: [
      { name: 'Ambush', description: 'Enemies emerge from the shadows!', primaryStat: 'DEX' },
      { name: 'Skirmish', description: 'A small group of bandits blocks the path.', primaryStat: 'STR' },
      { name: 'Boss Battle', description: 'A powerful enemy stands in your way.', primaryStat: 'STR' },
      { name: 'Final Stand', description: 'Overwhelming odds require desperate measures.', primaryStat: 'VIT' },
    ],
    escort: [
      { name: 'Bandit Raid', description: 'Bandits target the escorted caravan.', primaryStat: 'DEX' },
      { name: 'Rough Terrain', description: 'Difficult path requires careful navigation.', primaryStat: 'INT' },
      { name: 'Hostile Territory', description: 'Enemy patrols are everywhere.', primaryStat: 'STR' },
      { name: 'Final Push', description: 'The final stretch is the most dangerous.', primaryStat: 'VIT' },
    ],
    defense: [
      { name: 'First Wave', description: 'Initial assault on the defensive position.', primaryStat: 'STR' },
      { name: 'Flank Attack', description: 'Enemies try to flank your position.', primaryStat: 'DEX' },
      { name: 'Siege', description: 'A prolonged siege tests your endurance.', primaryStat: 'VIT' },
      { name: 'Last Stand', description: 'Defend at all costs!', primaryStat: 'STR' },
    ],
  };

  const templates = encounterTemplates[type];
  const count = config.encounterCount;
  
  for (let i = 0; i < count; i++) {
    const template = templates[i % templates.length];
    encounters.push({
      id: `${type}-${difficulty}-${i}`,
      name: template.name,
      description: template.description,
      requiredStats: { [template.primaryStat]: 1 },
      statThreshold: Math.round(10 * config.statMultiplier * (1 + i * 0.2)),
    });
  }
  
  return encounters;
};

// Generate base rewards
const getBaseRewards = (difficulty: QuestDifficulty): QuestRewards => {
  const config = DIFFICULTY_CONFIG[difficulty];
  const baseXp = difficulty === 'peaceful' ? 50 : difficulty === 'normal' ? 100 : 200;
  const baseGold = difficulty === 'peaceful' ? 30 : difficulty === 'normal' ? 60 : 120;
  
  return {
    xp: Math.round(baseXp * config.xpMultiplier),
    gold: Math.round(baseGold * config.goldMultiplier),
  };
};

// Create a quest definition
const createQuest = (type: QuestType, difficulty: QuestDifficulty, index: number): Quest => {
  const names: Record<QuestType, Record<QuestDifficulty, string>> = {
    combat: {
      peaceful: 'Wolf Hunt',
      normal: 'Bandit Clearing',
      hard: 'Dragon\'s Lair Assault',
    },
    escort: {
      peaceful: 'Merchant Caravan',
      normal: 'Noble Transport',
      hard: 'Prince\'s Rescue Mission',
    },
    defense: {
      peaceful: 'Village Watch',
      normal: 'Fortress Siege Defense',
      hard: 'Castle Last Stand',
    },
  };

  const descriptions: Record<QuestType, Record<QuestDifficulty, string>> = {
    combat: {
      peaceful: 'Hunt down wolves threatening a nearby farm. Low risk, steady reward.',
      normal: 'Clear out a bandit camp that has been harassing travelers.',
      hard: 'Assault a dragon\'s lair and claim its hoard. Only for the brave.',
    },
    escort: {
      peaceful: 'Escort a merchant caravan to the next town.',
      normal: 'Protect a noble on their journey through dangerous territory.',
      hard: 'Infiltrate enemy territory and rescue the captured prince.',
    },
    defense: {
      peaceful: 'Help defend a village from minor monster attacks.',
      normal: 'Defend a fortress during a prolonged siege.',
      hard: 'Hold the castle against overwhelming forces. Victory or death.',
    },
  };

  return {
    id: `${type}-${difficulty}-${index}`,
    name: names[type][difficulty],
    type,
    difficulty,
    durationMinutes: getDuration(difficulty),
    baseRewards: getBaseRewards(difficulty),
    encounters: generateEncounters(type, difficulty),
    description: descriptions[type][difficulty],
  };
};

// Generate all 9 seed quests
export const SEED_QUESTS: Quest[] = [
  // Combat quests
  createQuest('combat', 'peaceful', 0),
  createQuest('combat', 'normal', 1),
  createQuest('combat', 'hard', 2),
  // Escort quests
  createQuest('escort', 'peaceful', 3),
  createQuest('escort', 'normal', 4),
  createQuest('escort', 'hard', 5),
  // Defense quests
  createQuest('defense', 'peaceful', 6),
  createQuest('defense', 'normal', 7),
  createQuest('defense', 'hard', 8),
];

// ============================================================================
// Pure Functions - Quest Logic (Testable)
// ============================================================================

/**
 * Calculate current quest progress percentage based on elapsed time
 * Pure function - no side effects
 */
export function calculateQuestProgress(
  startTime: string,
  durationMinutes: number,
  currentTime: Date = new Date()
): number {
  const start = new Date(startTime).getTime();
  const now = currentTime.getTime();
  const elapsedMs = now - start;
  const durationMs = durationMinutes * 60 * 1000;
  
  const progress = Math.min(100, Math.max(0, (elapsedMs / durationMs) * 100));
  return Math.round(progress * 100) / 100; // Round to 2 decimal places
}

/**
 * Check if a quest should be completed based on elapsed time
 * Pure function - no side effects
 */
export function shouldCompleteQuest(
  startTime: string,
  durationMinutes: number,
  currentTime: Date = new Date()
): boolean {
  const progress = calculateQuestProgress(startTime, durationMinutes, currentTime);
  return progress >= 100;
}

/**
 * Get remaining time in minutes for a quest
 * Pure function - no side effects
 */
export function getRemainingMinutes(
  startTime: string,
  durationMinutes: number,
  currentTime: Date = new Date()
): number {
  const start = new Date(startTime).getTime();
  const now = currentTime.getTime();
  const elapsedMs = now - start;
  const durationMs = durationMinutes * 60 * 1000;
  const remainingMs = Math.max(0, durationMs - elapsedMs);
  
  return Math.round(remainingMs / (60 * 1000));
}

/**
 * Determine the primary stat for a quest type
 * Pure function
 */
export function getPrimaryStatForQuestType(type: QuestType): keyof BaseStats {
  switch (type) {
    case 'combat': return 'STR';
    case 'escort': return 'DEX';
    case 'defense': return 'VIT';
    default: return 'STR';
  }
}

/**
 * Calculate total character power for a quest type
 * Pure function
 */
export function calculateCharacterPower(stats: BaseStats, type: QuestType): number {
  const primaryStat = getPrimaryStatForQuestType(type);
  const secondaryStats = Object.keys(stats).filter(s => s !== primaryStat) as (keyof BaseStats)[];
  
  // Primary stat counts double, secondary stats add half value
  const primary = stats[primaryStat] * 2;
  const secondary = secondaryStats.reduce((sum, stat) => sum + stats[stat] * 0.5, 0);
  
  return primary + secondary;
}

/**
 * Simulate a single encounter
 * Pure function - testable
 */
export function simulateEncounter(
  encounter: QuestEncounter,
  characterStats: BaseStats,
  randomRoll: number = Math.random()
): EncounterResult {
  // Get the primary stat for this encounter
  const primaryStat = Object.keys(encounter.requiredStats)[0] as keyof BaseStats;
  const statValue = characterStats[primaryStat];
  
  // Success if stat value + random factor (0-10) >= threshold
  const success = (statValue + randomRoll * 10) >= encounter.statThreshold;
  
  return {
    encounterId: encounter.id,
    success,
    roll: randomRoll,
    statUsed: primaryStat,
  };
}

/**
 * Simulate all encounters for a quest
 * Pure function - testable
 */
export function simulateQuestEncounters(
  quest: Quest,
  characterStats: BaseStats,
  randomProvider: () => number = Math.random
): EncounterResult[] {
  return quest.encounters.map(encounter => 
    simulateEncounter(encounter, characterStats, randomProvider())
  );
}

/**
 * Calculate quest outcome based on encounter results
 * Pure function - testable
 */
export function calculateQuestOutcome(
  quest: Quest,
  encounterResults: EncounterResult[],
  characterPower: number
): QuestOutcome {
  const totalEncounters = encounterResults.length;
  const successfulEncounters = encounterResults.filter(r => r.success).length;
  const successRate = successfulEncounters / totalEncounters;
  
  // Success if more than 50% of encounters succeeded
  const questSuccess = successRate > 0.5;
  
  // Death chance based on difficulty and failure rate
  const config = DIFFICULTY_CONFIG[quest.difficulty];
  let characterDied = false;
  
  if (config.deathPenalty && !questSuccess) {
    // Higher chance of death if failed hard quests
    const deathChance = quest.difficulty === 'hard' ? 0.4 : 0.2;
    characterDied = Math.random() < deathChance;
  }
  
  // Calculate rewards
  let rewards: QuestRewards;
  if (questSuccess) {
    // Full rewards on success, bonus for perfect run
    const perfectBonus = successfulEncounters === totalEncounters ? 1.2 : 1.0;
    rewards = {
      xp: Math.round(quest.baseRewards.xp * perfectBonus),
      gold: Math.round(quest.baseRewards.gold * perfectBonus),
    };
  } else {
    // Partial rewards based on success rate (minimum 10%)
    const partialMultiplier = Math.max(0.1, successRate * 0.5);
    rewards = {
      xp: Math.round(quest.baseRewards.xp * partialMultiplier),
      gold: Math.round(quest.baseRewards.gold * partialMultiplier),
    };
  }
  
  // Death penalty removes all unspent rewards
  if (characterDied) {
    rewards = { xp: 0, gold: 0 };
  }
  
  const message = characterDied 
    ? 'Your character has fallen. All unspent rewards are lost, but gear is preserved.'
    : questSuccess 
      ? `Quest completed successfully! (${successfulEncounters}/${totalEncounters} encounters passed)`
      : `Quest failed. (${successfulEncounters}/${totalEncounters} encounters passed)`;
  
  return {
    success: questSuccess,
    totalEncounters,
    successfulEncounters,
    rewards,
    characterDied,
    message,
  };
}

/**
 * Complete a quest and determine outcome
 * Pure function - combines all logic, testable
 */
export function completeQuest(
  quest: Quest,
  characterStats: BaseStats,
  randomProvider: () => number = Math.random
): QuestOutcome {
  const encounterResults = simulateQuestEncounters(quest, characterStats, randomProvider);
  const characterPower = calculateCharacterPower(characterStats, quest.type);
  return calculateQuestOutcome(quest, encounterResults, characterPower);
}

/**
 * Apply death penalty to character rewards
 * Pure function - returns new reward object
 */
export function applyDeathPenalty(rewards: QuestRewards): QuestRewards {
  return {
    xp: 0,
    gold: 0,
  };
}

/**
 * Get quests by type
 * Pure function
 */
export function getQuestsByType(type: QuestType): Quest[] {
  return SEED_QUESTS.filter(q => q.type === type);
}

/**
 * Get quests by difficulty
 * Pure function
 */
export function getQuestsByDifficulty(difficulty: QuestDifficulty): Quest[] {
  return SEED_QUESTS.filter(q => q.difficulty === difficulty);
}

/**
 * Get quest by ID
 * Pure function
 */
export function getQuestById(id: string): Quest | undefined {
  return SEED_QUESTS.find(q => q.id === id);
}

// ============================================================================
// Supabase Integration Types (for persistence layer)
// ============================================================================

export interface QuestProgressInsert {
  quest_id: string;
  character_id: string;
  start_time: string;
  current_progress: number;
  status: QuestStatus;
  encounter_results?: EncounterResult[];
  completed_at?: string;
  rewards_earned?: QuestRewards;
}

export interface QuestProgressRow {
  id: string;
  quest_id: string;
  character_id: string;
  start_time: string;
  current_progress: number;
  status: QuestStatus;
  encounter_results?: EncounterResult[];
  completed_at?: string;
  rewards_earned?: QuestRewards;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Quest Progress Factory
// ============================================================================

/**
 * Create a new quest progress record
 * Pure function
 */
export function createQuestProgress(
  questId: string,
  characterId: string,
  startTime: Date = new Date()
): QuestProgress {
  return {
    questId,
    characterId,
    startTime: startTime.toISOString(),
    currentProgress: 0,
    status: 'active',
  };
}

/**
 * Update quest progress with current time
 * Pure function
 */
export function updateQuestProgress(
  progress: QuestProgress,
  quest: Quest,
  currentTime: Date = new Date()
): QuestProgress {
  const newProgress = calculateQuestProgress(progress.startTime, quest.durationMinutes, currentTime);
  const isComplete = newProgress >= 100;
  
  return {
    ...progress,
    currentProgress: newProgress,
    status: isComplete && progress.status === 'active' ? 'pending' : progress.status,
    // 'pending' status means ready to resolve (needs encounter simulation)
  };
}

/**
 * Resolve a completed quest
 * Pure function
 */
export function resolveQuest(
  progress: QuestProgress,
  quest: Quest,
  characterStats: BaseStats,
  randomProvider: () => number = Math.random
): { progress: QuestProgress; outcome: QuestOutcome } {
  const outcome = completeQuest(quest, characterStats, randomProvider);
  
  const resolvedProgress: QuestProgress = {
    ...progress,
    status: outcome.success ? 'completed' : 'failed',
    completedAt: new Date().toISOString(),
    rewardsEarned: outcome.rewards,
    currentProgress: 100,
  };
  
  return { progress: resolvedProgress, outcome };
}

// ============================================================================
// Constants
// ============================================================================

export const QUEST_TYPE_LABELS: Record<QuestType, string> = {
  combat: 'Combat',
  escort: 'Escort',
  defense: 'Defense',
};

export const QUEST_DIFFICULTY_LABELS: Record<QuestDifficulty, string> = {
  peaceful: 'Peaceful',
  normal: 'Normal',
  hard: 'Hard',
};

export const QUEST_STATUS_LABELS: Record<QuestStatus, string> = {
  pending: 'Pending',
  active: 'Active',
  completed: 'Completed',
  failed: 'Failed',
};

export const DURATION_RANGE = {
  min: BASE_DURATION_MIN,
  max: BASE_DURATION_MAX,
} as const;
