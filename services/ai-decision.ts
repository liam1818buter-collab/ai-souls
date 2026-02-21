import { Character, Personality, BaseStats } from '../types/character';
import { Quest, QuestEncounter, QuestType } from './quest';
import { Whisper } from './whisper';

// ============================================================================
// Types
// ============================================================================

export type ActionType = 'attack' | 'defend' | 'flee' | 'negotiate';

export interface AIDecision {
  action: ActionType;
  target?: string;
  ability?: string;
  reasoning: string;
}

export interface DecisionContext {
  /** Current health percentage (0-100) */
  healthPercent?: number;
  /** Previous encounter results */
  encounterHistory?: string[];
  /** Ally status */
  alliesPresent?: boolean;
  /** Enemy count estimate */
  enemyCount?: number;
  /** Environmental factors */
  environment?: string;
}

export interface ParsedDecisionResult {
  success: boolean;
  decision?: AIDecision;
  error?: string;
}

// ============================================================================
// Constants
// ============================================================================

const VALID_ACTIONS: ActionType[] = ['attack', 'defend', 'flee', 'negotiate'];

const ACTION_DESCRIPTIONS: Record<ActionType, string> = {
  attack: 'Engage enemies aggressively, prioritizing dealing damage',
  defend: 'Take defensive posture, protecting yourself or allies',
  flee: 'Retreat from the encounter to preserve safety',
  negotiate: 'Attempt to resolve the situation through dialogue or diplomacy',
};

const CLASS_ABILITIES: Record<string, string[]> = {
  Knight: ['Shield Bash', 'Power Strike', 'Defensive Stance', 'Rally'],
  Mage: ['Fireball', 'Frost Nova', 'Arcane Shield', 'Teleport'],
  Rogue: ['Backstab', 'Smoke Bomb', 'Evasion', 'Poison Blade'],
};

// ============================================================================
// Prompt Generation
// ============================================================================

/**
 * Generate a system prompt for AI decision making
 * Builds context-aware prompt with character personality, stats, and encounter details
 */
export function generateDecisionPrompt(
  character: Character,
  quest: Quest,
  encounter: QuestEncounter,
  context: DecisionContext = {},
  whisper?: Whisper | null
): string {
  const personalityTraits = formatPersonalityTraits(character.personality);
  const classAbilities = CLASS_ABILITIES[character.class] || [];
  const primaryStat = getPrimaryStatForQuestType(quest.type);
  const statAdvantage = getStatAdvantage(character.stats, encounter);

  // Build whisper section if whisper exists
  const whisperSection = whisper ? `
## WHISPER FROM YOUR MASTER
"${whisper.text}"
This message was sent to you before embarking on this quest. Consider its meaning and how it might guide your actions.
${whisper.xp_bonus > 0 ? `Note: Following this whisper against your natural tendencies may yield greater rewards.` : ''}
` : '';

  return `You are an AI Soul controlling a character in a fantasy RPG. Make a tactical decision based on the following context.

## CHARACTER PROFILE
Name: ${character.name}
Class: ${character.class}
Stats: ${formatStats(character.stats)}
Primary Stat for this quest: ${primaryStat} (${character.stats[primaryStat]})

## PERSONALITY MATRIX
${personalityTraits}
${whisperSection}
## CURRENT QUEST
Name: ${quest.name}
Type: ${quest.type}
Difficulty: ${quest.difficulty}
Description: ${quest.description}

## CURRENT ENCOUNTER
Name: ${encounter.name}
Description: ${encounter.description}
Required Stats: ${formatRequiredStats(encounter.requiredStats)}
Difficulty Threshold: ${encounter.statThreshold}
Stat Advantage: ${statAdvantage > 0 ? '+' : ''}${statAdvantage}

## SITUATION CONTEXT
${formatContext(context)}

## AVAILABLE ACTIONS
${formatAvailableActions()}

## AVAILABLE ABILITIES
${classAbilities.map(a => `- ${a}`).join('\n')}

## DECISION INSTRUCTIONS
Analyze the situation and respond with a JSON object containing:
1. "action": One of [attack, defend, flee, negotiate]
2. "target": (optional) Specific target of the action
3. "ability": (optional) Ability to use if applicable
4. "reasoning": Brief explanation of why this decision was made, referencing personality traits${whisper ? ' and the whisper from your master' : ''}

Your decision should reflect the character's personality. Aggressive characters favor attack, defensive characters favor defend/flee, honorable characters avoid fleeing, pragmatic characters negotiate when outmatched.${whisper ? ' However, also consider the whisper you received - it may suggest a different approach than your instincts.' : ''}

RESPOND ONLY WITH VALID JSON in this exact format:
{
  "action": "attack",
  "target": "bandit leader",
  "ability": "Power Strike",
  "reasoning": "As an aggressive character with high STR, I choose to attack the leader first to demoralize the enemies."
}`;
}

/**
 * Format personality traits for the prompt
 */
function formatPersonalityTraits(personality: Personality): string {
  return Object.entries(personality)
    .map(([trait, value]) => {
      const [lowLabel, highLabel] = getTraitLabels(trait as keyof Personality);
      const leaning = (value as number) < 50 ? lowLabel : highLabel;
      const intensity = Math.abs((value as number) - 50);
      const intensityLabel = intensity > 30 ? 'Strongly' : intensity > 15 ? 'Moderately' : 'Slightly';
      return `- ${trait}: ${value}/100 (${intensityLabel} ${leaning})`;
    })
    .join('\n');
}

/**
 * Get human-readable labels for personality traits
 */
function getTraitLabels(trait: keyof Personality): [string, string] {
  const labels: Record<keyof Personality, [string, string]> = {
    aggressiveDefensive: ['Aggressive', 'Defensive'],
    greedyAltruistic: ['Greedy', 'Altruistic'],
    cautiousReckless: ['Cautious', 'Reckless'],
    honorablePragmatic: ['Honorable', 'Pragmatic'],
    sociableLoneWolf: ['Sociable', 'Lone Wolf'],
  };
  return labels[trait];
}

/**
 * Format stats for display
 */
function formatStats(stats: BaseStats): string {
  return `STR:${stats.STR} DEX:${stats.DEX} INT:${stats.INT} VIT:${stats.VIT}`;
}

/**
 * Format required stats for display
 */
function formatRequiredStats(requiredStats: Partial<BaseStats>): string {
  const entries = Object.entries(requiredStats);
  if (entries.length === 0) return 'None specified';
  return entries.map(([stat, value]) => `${stat}:${value}`).join(', ');
}

/**
 * Format decision context
 */
function formatContext(context: DecisionContext): string {
  const lines: string[] = [];
  
  if (context.healthPercent !== undefined) {
    const healthStatus = context.healthPercent > 70 ? 'Healthy' : 
                        context.healthPercent > 30 ? 'Wounded' : 'Critical';
    lines.push(`Health: ${context.healthPercent}% (${healthStatus})`);
  }
  
  if (context.enemyCount !== undefined) {
    lines.push(`Enemy Estimate: ${context.enemyCount}`);
  }
  
  if (context.alliesPresent !== undefined) {
    lines.push(`Allies Present: ${context.alliesPresent ? 'Yes' : 'No'}`);
  }
  
  if (context.environment) {
    lines.push(`Environment: ${context.environment}`);
  }
  
  if (context.encounterHistory && context.encounterHistory.length > 0) {
    lines.push(`Previous Encounters: ${context.encounterHistory.join(', ')}`);
  }
  
  return lines.length > 0 ? lines.join('\n') : 'No additional context available.';
}

/**
 * Format available actions with descriptions
 */
function formatAvailableActions(): string {
  return Object.entries(ACTION_DESCRIPTIONS)
    .map(([action, desc]) => `- ${action}: ${desc}`)
    .join('\n');
}

/**
 * Get primary stat for quest type
 */
function getPrimaryStatForQuestType(type: QuestType): keyof BaseStats {
  switch (type) {
    case 'combat': return 'STR';
    case 'escort': return 'DEX';
    case 'defense': return 'VIT';
    default: return 'STR';
  }
}

/**
 * Calculate stat advantage compared to encounter threshold
 */
function getStatAdvantage(stats: BaseStats, encounter: QuestEncounter): number {
  const primaryStat = Object.keys(encounter.requiredStats)[0] as keyof BaseStats | undefined;
  if (!primaryStat) return 0;
  return stats[primaryStat] - encounter.statThreshold;
}

// ============================================================================
// Response Parsing
// ============================================================================

/**
 * Parse and validate AI response JSON
 * Returns structured result with success flag
 */
export function parseAIResponse(aiResponse: string): ParsedDecisionResult {
  try {
    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = aiResponse.match(/```(?:json)?\s*([\s\S]*?)```/) || 
                      aiResponse.match(/\{[\s\S]*\}/);
    
    const jsonString = jsonMatch ? jsonMatch[1] || jsonMatch[0] : aiResponse;
    const parsed = JSON.parse(jsonString.trim());
    
    // Validate required fields
    if (!parsed.action) {
      return { success: false, error: 'Missing required field: action' };
    }
    
    if (!parsed.reasoning) {
      return { success: false, error: 'Missing required field: reasoning' };
    }
    
    // Validate action type
    const action = parsed.action.toLowerCase().trim();
    if (!VALID_ACTIONS.includes(action as ActionType)) {
      return { 
        success: false, 
        error: `Invalid action type: "${action}". Must be one of: ${VALID_ACTIONS.join(', ')}` 
      };
    }
    
    const decision: AIDecision = {
      action: action as ActionType,
      reasoning: String(parsed.reasoning).trim(),
    };
    
    // Optional fields
    if (parsed.target) {
      decision.target = String(parsed.target).trim();
    }
    
    if (parsed.ability) {
      decision.ability = String(parsed.ability).trim();
    }
    
    return { success: true, decision };
    
  } catch (error) {
    return { 
      success: false, 
      error: `Failed to parse AI response: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

// ============================================================================
// Personality Modifiers
// ============================================================================

interface PersonalityModifier {
  actionBias: Partial<Record<ActionType, number>>;
  fleeThreshold: number; // Health % below which flee becomes more likely
}

/**
 * Calculate personality modifiers based on personality matrix
 */
function calculatePersonalityModifiers(personality: Personality): PersonalityModifier {
  const modifiers: PersonalityModifier = {
    actionBias: {},
    fleeThreshold: 25, // Default flee threshold
  };
  
  // Aggressive (0) vs Defensive (100)
  const aggressionModifier = (50 - personality.aggressiveDefensive) / 50; // -1 to 1
  modifiers.actionBias.attack = aggressionModifier * 0.3;
  modifiers.actionBias.defend = -aggressionModifier * 0.2;
  
  // Cautious (0) vs Reckless (100)
  const cautionModifier = (50 - personality.cautiousReckless) / 50; // -1 to 1
  modifiers.actionBias.flee = cautionModifier * 0.25;
  modifiers.fleeThreshold = 25 + (cautionModifier * 15); // 10% to 40%
  
  // Honorable (0) vs Pragmatic (100)
  const pragmatismModifier = (personality.honorablePragmatic - 50) / 50; // -1 to 1
  modifiers.actionBias.negotiate = pragmatismModifier * 0.2;
  modifiers.actionBias.flee = (modifiers.actionBias.flee || 0) + pragmatismModifier * 0.1;
  
  // Sociable (0) vs Lone Wolf (100)
  const loneWolfModifier = (personality.sociableLoneWolf - 50) / 50; // -1 to 1
  // Lone wolves are more likely to flee to survive alone
  modifiers.actionBias.flee = (modifiers.actionBias.flee || 0) + loneWolfModifier * 0.1;
  
  return modifiers;
}

/**
 * Apply personality modifiers to adjust decision probabilities
 * Returns modified decision with adjusted reasoning
 */
export function applyPersonalityModifier(
  decision: AIDecision,
  personality: Personality,
  context?: DecisionContext
): AIDecision {
  const modifiers = calculatePersonalityModifiers(personality);
  
  // Check for flee threshold trigger
  const healthPercent = context?.healthPercent ?? 100;
  const lowHealth = healthPercent < modifiers.fleeThreshold;
  
  // Calculate action scores
  const actionScores: Record<ActionType, number> = {
    attack: modifiers.actionBias.attack || 0,
    defend: modifiers.actionBias.defend || 0,
    flee: modifiers.actionBias.flee || 0,
    negotiate: modifiers.actionBias.negotiate || 0,
  };
  
  // Boost current action score
  actionScores[decision.action] += 0.5;
  
  // Apply situational modifiers
  if (lowHealth && decision.action !== 'flee') {
    actionScores.flee += 0.3;
  }
  
  // Determine if personality would suggest a different action
  const highestAction = (Object.entries(actionScores) as [ActionType, number][])
    .sort((a, b) => b[1] - a[1])[0];
  
  // Only override if there's a significant difference (>0.4)
  if (highestAction[1] - actionScores[decision.action] > 0.4) {
    const newAction = highestAction[0];
    const personalityReason = generatePersonalityReason(newAction, personality, lowHealth);
    
    return {
      ...decision,
      action: newAction,
      reasoning: `${decision.reasoning} [Personality Override: ${personalityReason}]`,
    };
  }
  
  // Add personality note to reasoning if action aligns with personality
  const alignment = actionScores[decision.action];
  if (Math.abs(alignment) > 0.3) {
    return {
      ...decision,
      reasoning: `${decision.reasoning} [Aligned with personality tendencies]`,
    };
  }
  
  return decision;
}

/**
 * Generate a personality-based reason for action override
 */
function generatePersonalityReason(
  action: ActionType,
  personality: Personality,
  lowHealth: boolean
): string {
  switch (action) {
    case 'attack':
      if (personality.aggressiveDefensive < 30) {
        return 'Aggressive nature drives the offensive';
      }
      return 'Offensive stance preferred';
      
    case 'defend':
      if (personality.aggressiveDefensive > 70) {
        return 'Defensive posture matches cautious nature';
      }
      return 'Taking protective stance';
      
    case 'flee':
      if (lowHealth) {
        return 'Survival instinct overrides honor';
      }
      if (personality.cautiousReckless < 30) {
        return 'Cautious nature prioritizes safety';
      }
      if (personality.honorablePragmatic > 70) {
        return 'Pragmatic choice to fight another day';
      }
      return 'Retreat deemed most viable';
      
    case 'negotiate':
      if (personality.honorablePragmatic > 70) {
        return 'Pragmatic approach to avoid conflict';
      }
      if (personality.greedyAltruistic > 70) {
        return 'Seeking peaceful resolution';
      }
      return 'Diplomatic solution explored';
      
    default:
      return 'Personality-influenced choice';
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if an action is valid
 */
export function isValidAction(action: string): action is ActionType {
  return VALID_ACTIONS.includes(action as ActionType);
}

/**
 * Get all valid actions
 */
export function getValidActions(): readonly ActionType[] {
  return VALID_ACTIONS;
}

/**
 * Get action description
 */
export function getActionDescription(action: ActionType): string {
  return ACTION_DESCRIPTIONS[action];
}

/**
 * Get class abilities
 */
export function getClassAbilities(characterClass: string): string[] {
  return CLASS_ABILITIES[characterClass] || [];
}

// ============================================================================
// Whisper XP Bonus Functions
// ============================================================================

/**
 * Calculate XP bonus based on whether the AI followed a personality-conflicting whisper
 * This should be called after quest completion to award bonus XP
 */
export function calculateWhisperXPBonus(
  whisper: Whisper | null,
  character: Character,
  questSuccess: boolean
): number {
  if (!whisper || !questSuccess) {
    return 0;
  }

  // Base bonus from whisper calculation
  let bonus = whisper.xp_bonus;

  // Double the bonus if quest was successful and character went against personality
  if (questSuccess && bonus > 0) {
    bonus = Math.floor(bonus * 1.5);
  }

  return bonus;
}

/**
 * Analyze if the AI's decision followed or contradicted the whisper
 * Returns a score indicating how well the decision aligned with the whisper intent
 */
export function analyzeWhisperAlignment(
  decision: AIDecision,
  whisper: Whisper,
  character: Character
): {
  aligned: boolean;
  alignmentScore: number; // 0-100
  bonusEligible: boolean;
} {
  if (!whisper) {
    return { aligned: false, alignmentScore: 0, bonusEligible: false };
  }

  const whisperText = whisper.text.toLowerCase();
  let alignmentScore = 50; // Start neutral

  // Analyze action against whisper keywords
  switch (decision.action) {
    case 'attack':
      if (whisperText.includes('attack') || whisperText.includes('fight') || whisperText.includes('charge')) {
        alignmentScore += 30;
      } else if (whisperText.includes('defend') || whisperText.includes('flee') || whisperText.includes('run')) {
        alignmentScore -= 20;
      }
      break;
    case 'defend':
      if (whisperText.includes('defend') || whisperText.includes('protect') || whisperText.includes('hold')) {
        alignmentScore += 30;
      } else if (whisperText.includes('attack') || whisperText.includes('charge')) {
        alignmentScore -= 20;
      }
      break;
    case 'flee':
      if (whisperText.includes('flee') || whisperText.includes('run') || whisperText.includes('escape') || whisperText.includes('retreat')) {
        alignmentScore += 30;
      } else if (whisperText.includes('stand') || whisperText.includes('fight')) {
        alignmentScore -= 20;
      }
      break;
    case 'negotiate':
      if (whisperText.includes('talk') || whisperText.includes('negotiate') || whisperText.includes('speak') || whisperText.includes('diplomacy')) {
        alignmentScore += 30;
      } else if (whisperText.includes('kill') || whisperText.includes('attack')) {
        alignmentScore -= 20;
      }
      break;
  }

  // Check if reasoning mentions the whisper
  if (decision.reasoning.toLowerCase().includes('whisper') || 
      decision.reasoning.toLowerCase().includes('master')) {
    alignmentScore += 20;
  }

  // Cap score between 0-100
  alignmentScore = Math.max(0, Math.min(100, alignmentScore));

  // Determine if this contradicts personality (bonus eligible)
  const personalityConflict = whisper.xp_bonus > 0;
  const followedWhisper = alignmentScore > 60;

  return {
    aligned: alignmentScore > 60,
    alignmentScore,
    bonusEligible: personalityConflict && followedWhisper
  };
}
