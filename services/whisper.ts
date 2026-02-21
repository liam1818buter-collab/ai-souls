import { supabase } from '@/lib/supabase';

export interface Whisper {
  id: string;
  character_id: string;
  text: string;
  created_at: string;
  used_in_quest: boolean;
  xp_bonus: number;
}

export interface WhisperResponse {
  success: boolean;
  whisper?: Whisper;
  error?: string;
  cooldownRemaining?: number; // seconds remaining
}

export interface WhisperHistoryResponse {
  whispers: Whisper[];
  latestWhisper: Whisper | null;
  canSendWhisper: boolean;
  cooldownRemaining: number;
}

const WHISPER_COOLDOWN_HOURS = 24;
const MAX_WHISPER_LENGTH = 280;

/**
 * Calculate XP bonus based on personality conflict
 * Returns bonus XP (0-100) based on how much the whisper contradicts personality
 */
export function calculateWhisperBonusXP(
  whisperText: string,
  personality: {
    aggressiveDefensive: number;
    honorablePragmatic: number;
    cautiousReckless: number;
  }
): number {
  const text = whisperText.toLowerCase();
  let conflictScore = 0;

  // Check for aggressive vs defensive conflicts
  const aggressiveKeywords = ['attack', 'fight', 'charge', 'kill', 'destroy', 'aggressive', 'offensive', 'strike'];
  const defensiveKeywords = ['defend', 'protect', 'shield', 'retreat', 'flee', 'defensive', 'cautious', 'careful'];
  
  const hasAggressive = aggressiveKeywords.some(kw => text.includes(kw));
  const hasDefensive = defensiveKeywords.some(kw => text.includes(kw));
  
  if (hasAggressive && personality.aggressiveDefensive > 60) {
    // Whisper is aggressive but character is defensive = conflict
    conflictScore += 25;
  } else if (hasDefensive && personality.aggressiveDefensive < 40) {
    // Whisper is defensive but character is aggressive = conflict
    conflictScore += 25;
  }

  // Check for honorable vs pragmatic conflicts
  const honorableKeywords = ['honor', 'noble', 'fair', 'honest', 'dignity', 'pride', 'respect'];
  const pragmaticKeywords = ['sneak', 'trap', 'bribe', 'cheat', 'lie', 'trick', 'ambush', 'exploit'];
  
  const hasHonorable = honorableKeywords.some(kw => text.includes(kw));
  const hasPragmatic = pragmaticKeywords.some(kw => text.includes(kw));
  
  if (hasHonorable && personality.honorablePragmatic > 60) {
    // Whisper suggests honor but character is pragmatic = conflict
    conflictScore += 25;
  } else if (hasPragmatic && personality.honorablePragmatic < 40) {
    // Whisper suggests pragmatism but character is honorable = conflict
    conflictScore += 25;
  }

  // Check for cautious vs reckless conflicts
  const recklessKeywords = ['rush', 'charge', 'leap', 'risk', 'gamble', 'dare', 'reckless'];
  const cautiousKeywords = ['wait', 'plan', 'scout', 'prepare', 'observe', 'patient'];
  
  const hasReckless = recklessKeywords.some(kw => text.includes(kw));
  const hasCautious = cautiousKeywords.some(kw => text.includes(kw));
  
  if (hasReckless && personality.cautiousReckless < 40) {
    // Whisper is reckless but character is cautious = conflict
    conflictScore += 25;
  } else if (hasCautious && personality.cautiousReckless > 60) {
    // Whisper is cautious but character is reckless = conflict
    conflictScore += 25;
  }

  // Additional bonus for very short, cryptic whispers (more mysterious)
  if (text.length < 50) {
    conflictScore += 10;
  }

  // Cap at 100 XP
  return Math.min(conflictScore, 100);
}

/**
 * Check if user can send a whisper (24h cooldown)
 */
export async function canSendWhisper(characterId: string): Promise<{
  canSend: boolean;
  cooldownRemaining: number;
  latestWhisper: Whisper | null;
}> {
  const { data: whispers, error } = await supabase
    .from('whispers')
    .select('*')
    .eq('character_id', characterId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error || !whispers || whispers.length === 0) {
    return { canSend: true, cooldownRemaining: 0, latestWhisper: null };
  }

  const latestWhisper = whispers[0] as Whisper;
  const lastWhisperTime = new Date(latestWhisper.created_at).getTime();
  const now = Date.now();
  const cooldownMs = WHISPER_COOLDOWN_HOURS * 60 * 60 * 1000;
  const timeSinceLastWhisper = now - lastWhisperTime;
  const cooldownRemaining = Math.max(0, cooldownMs - timeSinceLastWhisper);

  return {
    canSend: cooldownRemaining === 0,
    cooldownRemaining: Math.ceil(cooldownRemaining / 1000), // Convert to seconds
    latestWhisper
  };
}

/**
 * Send a new whisper to a character
 */
export async function sendWhisper(
  characterId: string,
  text: string,
  personality: {
    aggressiveDefensive: number;
    honorablePragmatic: number;
    cautiousReckless: number;
  }
): Promise<WhisperResponse> {
  // Validate length
  if (!text || text.length > MAX_WHISPER_LENGTH) {
    return {
      success: false,
      error: `Whisper must be between 1 and ${MAX_WHISPER_LENGTH} characters`
    };
  }

  // Check cooldown
  const { canSend, cooldownRemaining } = await canSendWhisper(characterId);
  if (!canSend) {
    return {
      success: false,
      error: 'Whisper cooldown active',
      cooldownRemaining
    };
  }

  // Calculate XP bonus
  const xpBonus = calculateWhisperBonusXP(text, personality);

  // Insert whisper
  const { data, error } = await supabase
    .from('whispers')
    .insert([
      {
        character_id: characterId,
        text: text.trim(),
        xp_bonus: xpBonus,
        used_in_quest: false
      }
    ])
    .select()
    .single();

  if (error) {
    return {
      success: false,
      error: error.message
    };
  }

  return {
    success: true,
    whisper: data as Whisper
  };
}

/**
 * Get whisper history for a character
 */
export async function getWhisperHistory(characterId: string): Promise<WhisperHistoryResponse> {
  const { data: whispers, error } = await supabase
    .from('whispers')
    .select('*')
    .eq('character_id', characterId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    return {
      whispers: [],
      latestWhisper: null,
      canSendWhisper: true,
      cooldownRemaining: 0
    };
  }

  const whisperList = (whispers || []) as Whisper[];
  const latestWhisper = whisperList[0] || null;

  // Check cooldown
  let canSendWhisper = true;
  let cooldownRemaining = 0;

  if (latestWhisper) {
    const lastWhisperTime = new Date(latestWhisper.created_at).getTime();
    const now = Date.now();
    const cooldownMs = WHISPER_COOLDOWN_HOURS * 60 * 60 * 1000;
    const timeSinceLastWhisper = now - lastWhisperTime;
    const remainingMs = cooldownMs - timeSinceLastWhisper;
    
    if (remainingMs > 0) {
      canSendWhisper = false;
      cooldownRemaining = Math.ceil(remainingMs / 1000);
    }
  }

  return {
    whispers: whisperList,
    latestWhisper,
    canSendWhisper,
    cooldownRemaining
  };
}

/**
 * Get the latest unused whisper for a character and mark it as used
 */
export async function consumeLatestWhisper(characterId: string): Promise<Whisper | null> {
  // Get latest unused whisper
  const { data: whispers, error } = await supabase
    .from('whispers')
    .select('*')
    .eq('character_id', characterId)
    .eq('used_in_quest', false)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error || !whispers || whispers.length === 0) {
    return null;
  }

  const whisper = whispers[0] as Whisper;

  // Mark as used
  await supabase
    .from('whispers')
    .update({ used_in_quest: true })
    .eq('id', whisper.id);

  return whisper;
}

/**
 * Format cooldown time for display
 */
export function formatCooldown(seconds: number): string {
  if (seconds <= 0) return 'Ready now';
  
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  } else {
    return `${secs}s`;
  }
}