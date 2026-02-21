import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';

// ============================================================================
// Types
// ============================================================================

export type GuildRole = 'leader' | 'officer' | 'member';

export interface Guild {
  id: string;
  name: string;
  description: string | null;
  creator_id: string | null;
  created_at: string;
  max_members: number;
}

export interface GuildMember {
  id: string;
  guild_id: string;
  character_id: string;
  role: GuildRole;
  joined_at: string;
  character?: Character;
}

export interface GuildChatMessage {
  id: string;
  guild_id: string;
  character_id: string | null;
  message: string;
  timestamp: string;
  character?: Character;
}

export interface GuildWithMemberCount extends Guild {
  member_count: number;
}

export interface GuildExpedition {
  id: string;
  guild_id: string;
  quest_id: string;
  leader_id: string;
  status: 'recruiting' | 'active' | 'completed' | 'failed';
  party_size: number;
  max_party_size: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  results?: unknown;
}

export interface CreateGuildInput {
  name: string;
  description: string;
  creatorCharacterId: string;
}

export const GUILD_CREATION_COST = 1000;
export const MAX_GUILD_MEMBERS = 20;

// ============================================================================
// Guild CRUD Operations
// ============================================================================

/**
 * Get all guilds with member count
 */
export async function getGuildsWithMemberCount(): Promise<GuildWithMemberCount[]> {
  const { data, error } = await supabase
    .from('guilds')
    .select(`
      *,
      guild_members(count)
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching guilds:', error);
    throw error;
  }

  return (data || []).map(guild => ({
    ...guild,
    member_count: guild.guild_members?.[0]?.count || 0,
  }));
}

/**
 * Search guilds by name
 */
export async function searchGuilds(query: string): Promise<GuildWithMemberCount[]> {
  const { data, error } = await supabase
    .from('guilds')
    .select(`
      *,
      guild_members(count)
    `)
    .ilike('name', `%${query}%`)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error searching guilds:', error);
    throw error;
  }

  return (data || []).map(guild => ({
    ...guild,
    member_count: guild.guild_members?.[0]?.count || 0,
  }));
}

/**
 * Get a single guild by ID with member count
 */
export async function getGuildById(guildId: string): Promise<GuildWithMemberCount | null> {
  const { data, error } = await supabase
    .from('guilds')
    .select(`
      *,
      guild_members(count)
    `)
    .eq('id', guildId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error('Error fetching guild:', error);
    throw error;
  }

  return {
    ...data,
    member_count: data.guild_members?.[0]?.count || 0,
  };
}

/**
 * Get guild members with character details
 */
export async function getGuildMembers(guildId: string): Promise<GuildMember[]> {
  const { data, error } = await supabase
    .from('guild_members')
    .select(`
      *,
      character:characters(*)
    `)
    .eq('guild_id', guildId)
    .order('joined_at', { ascending: true });

  if (error) {
    console.error('Error fetching guild members:', error);
    throw error;
  }

  return (data || []).map(member => ({
    ...member,
    character: member.character,
  }));
}

/**
 * Check if a character is in a guild
 */
export async function getCharacterGuildMembership(characterId: string): Promise<GuildMember | null> {
  const { data, error } = await supabase
    .from('guild_members')
    .select(`
      *,
      guild:guilds(*)
    `)
    .eq('character_id', characterId)
    .maybeSingle();

  if (error) {
    console.error('Error checking guild membership:', error);
    throw error;
  }

  return data;
}

// ============================================================================
// Guild Creation
// ============================================================================

/**
 * Create a new guild (costs 1000 gold)
 */
export async function createGuild(input: CreateGuildInput): Promise<Guild> {
  const { name, description, creatorCharacterId } = input;

  // Start a transaction by checking character's gold
  const { data: character, error: charError } = await supabase
    .from('characters')
    .select('gold')
    .eq('id', creatorCharacterId)
    .single();

  if (charError || !character) {
    throw new Error('Character not found');
  }

  if ((character.gold || 0) < GUILD_CREATION_COST) {
    throw new Error(`Not enough gold. Guild creation costs ${GUILD_CREATION_COST} gold.`);
  }

  // Check if character is already in a guild
  const existingMembership = await getCharacterGuildMembership(creatorCharacterId);
  if (existingMembership) {
    throw new Error('You must leave your current guild before creating a new one.');
  }

  // Deduct gold
  const { error: updateError } = await supabase
    .from('characters')
    .update({ gold: (character.gold || 0) - GUILD_CREATION_COST })
    .eq('id', creatorCharacterId);

  if (updateError) {
    throw new Error('Failed to deduct gold for guild creation');
  }

  // Create the guild
  const { data: guild, error: guildError } = await supabase
    .from('guilds')
    .insert({
      name,
      description,
      creator_id: creatorCharacterId,
      max_members: MAX_GUILD_MEMBERS,
    })
    .select()
    .single();

  if (guildError) {
    // Refund gold if guild creation fails
    await supabase
      .from('characters')
      .update({ gold: character.gold })
      .eq('id', creatorCharacterId);
    
    if (guildError.code === '23505') {
      throw new Error('A guild with this name already exists.');
    }
    throw guildError;
  }

  // Add creator as leader
  const { error: memberError } = await supabase
    .from('guild_members')
    .insert({
      guild_id: guild.id,
      character_id: creatorCharacterId,
      role: 'leader',
    });

  if (memberError) {
    // Cleanup on error
    await supabase.from('guilds').delete().eq('id', guild.id);
    await supabase
      .from('characters')
      .update({ gold: character.gold })
      .eq('id', creatorCharacterId);
    throw memberError;
  }

  return guild;
}

// ============================================================================
// Guild Membership
// ============================================================================

/**
 * Join a guild
 */
export async function joinGuild(guildId: string, characterId: string): Promise<void> {
  // Check if character is already in a guild
  const existingMembership = await getCharacterGuildMembership(characterId);
  if (existingMembership) {
    throw new Error('You are already in a guild.');
  }

  // Check guild capacity
  const guild = await getGuildById(guildId);
  if (!guild) {
    throw new Error('Guild not found.');
  }

  if (guild.member_count >= guild.max_members) {
    throw new Error('This guild is full.');
  }

  const { error } = await supabase
    .from('guild_members')
    .insert({
      guild_id: guildId,
      character_id: characterId,
      role: 'member',
    });

  if (error) {
    console.error('Error joining guild:', error);
    throw new Error('Failed to join guild.');
  }
}

/**
 * Leave a guild
 */
export async function leaveGuild(guildId: string, characterId: string): Promise<void> {
  // Check if member is the leader
  const { data: membership } = await supabase
    .from('guild_members')
    .select('role')
    .eq('guild_id', guildId)
    .eq('character_id', characterId)
    .single();

  if (membership?.role === 'leader') {
    // Check if there are other members to transfer leadership to
    const { data: otherMembers } = await supabase
      .from('guild_members')
      .select('character_id, role')
      .eq('guild_id', guildId)
      .neq('character_id', characterId)
      .order('joined_at', { ascending: true })
      .limit(1);

    if (otherMembers && otherMembers.length > 0) {
      // Transfer leadership to the oldest member
      await supabase
        .from('guild_members')
        .update({ role: 'leader' })
        .eq('guild_id', guildId)
        .eq('character_id', otherMembers[0].character_id);
    } else {
      // No other members - delete the guild
      await supabase.from('guilds').delete().eq('id', guildId);
      return;
    }
  }

  const { error } = await supabase
    .from('guild_members')
    .delete()
    .eq('guild_id', guildId)
    .eq('character_id', characterId);

  if (error) {
    console.error('Error leaving guild:', error);
    throw new Error('Failed to leave guild.');
  }
}

/**
 * Kick a member from guild (leader/officer only)
 */
export async function kickMember(guildId: string, targetCharacterId: string, kickerRole: GuildRole): Promise<void> {
  if (kickerRole === 'member') {
    throw new Error('Only leaders and officers can kick members.');
  }

  // Get target's role
  const { data: target } = await supabase
    .from('guild_members')
    .select('role')
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId)
    .single();

  if (!target) {
    throw new Error('Member not found.');
  }

  // Officers can't kick leaders or other officers
  if (kickerRole === 'officer' && (target.role === 'leader' || target.role === 'officer')) {
    throw new Error('Officers cannot kick leaders or other officers.');
  }

  const { error } = await supabase
    .from('guild_members')
    .delete()
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId);

  if (error) {
    console.error('Error kicking member:', error);
    throw new Error('Failed to kick member.');
  }
}

/**
 * Promote a member
 */
export async function promoteMember(guildId: string, targetCharacterId: string, promoterRole: GuildRole): Promise<void> {
  if (promoterRole !== 'leader') {
    throw new Error('Only leaders can promote members.');
  }

  // Get current role
  const { data: target } = await supabase
    .from('guild_members')
    .select('role')
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId)
    .single();

  if (!target) {
    throw new Error('Member not found.');
  }

  const newRole: GuildRole = target.role === 'member' ? 'officer' : 'leader';

  // If promoting to leader, demote current leader
  if (newRole === 'leader') {
    await supabase
      .from('guild_members')
      .update({ role: 'officer' })
      .eq('guild_id', guildId)
      .eq('role', 'leader');
  }

  const { error } = await supabase
    .from('guild_members')
    .update({ role: newRole })
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId);

  if (error) {
    console.error('Error promoting member:', error);
    throw new Error('Failed to promote member.');
  }
}

/**
 * Demote a member
 */
export async function demoteMember(guildId: string, targetCharacterId: string, demoterRole: GuildRole): Promise<void> {
  if (demoterRole !== 'leader') {
    throw new Error('Only leaders can demote members.');
  }

  // Get current role
  const { data: target } = await supabase
    .from('guild_members')
    .select('role')
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId)
    .single();

  if (!target) {
    throw new Error('Member not found.');
  }

  if (target.role === 'member') {
    throw new Error('Cannot demote a regular member.');
  }

  const newRole: GuildRole = target.role === 'leader' ? 'officer' : 'member';

  const { error } = await supabase
    .from('guild_members')
    .update({ role: newRole })
    .eq('guild_id', guildId)
    .eq('character_id', targetCharacterId);

  if (error) {
    console.error('Error demoting member:', error);
    throw new Error('Failed to demote member.');
  }
}

// ============================================================================
// Guild Chat
// ============================================================================

/**
 * Get recent guild chat messages
 */
export async function getGuildChatMessages(guildId: string, limit: number = 50): Promise<GuildChatMessage[]> {
  const { data, error } = await supabase
    .from('guild_chat')
    .select(`
      *,
      character:characters(*)
    `)
    .eq('guild_id', guildId)
    .order('timestamp', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('Error fetching chat messages:', error);
    throw error;
  }

  return (data || []).map(msg => ({
    ...msg,
    character: msg.character,
  }));
}

/**
 * Send a chat message
 */
export async function sendChatMessage(guildId: string, characterId: string, message: string): Promise<void> {
  const { error } = await supabase
    .from('guild_chat')
    .insert({
      guild_id: guildId,
      character_id: characterId,
      message: message.trim(),
    });

  if (error) {
    console.error('Error sending message:', error);
    throw new Error('Failed to send message.');
  }
}

/**
 * Subscribe to guild chat messages
 */
export function subscribeToGuildChat(guildId: string, callback: (message: GuildChatMessage) => void) {
  return supabase
    .channel(`guild_chat:${guildId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'guild_chat',
        filter: `guild_id=eq.${guildId}`,
      },
      async (payload) => {
        // Fetch full message with character details
        const { data } = await supabase
          .from('guild_chat')
          .select(`
            *,
            character:characters(*)
          `)
          .eq('id', payload.new.id)
          .single();
        
        if (data) {
          callback({
            ...data,
            character: data.character,
          });
        }
      }
    )
    .subscribe();
}

// ============================================================================
// Guild Expeditions
// ============================================================================

/**
 * Get guild expeditions
 */
export async function getGuildExpeditions(guildId: string): Promise<GuildExpedition[]> {
  const { data, error } = await supabase
    .from('guild_expeditions')
    .select('*')
    .eq('guild_id', guildId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching expeditions:', error);
    throw error;
  }

  return data || [];
}

/**
 * Create a guild expedition
 */
export async function createGuildExpedition(
  guildId: string,
  questId: string,
  leaderId: string,
  maxPartySize: number = 5
): Promise<GuildExpedition> {
  const { data, error } = await supabase
    .from('guild_expeditions')
    .insert({
      guild_id: guildId,
      quest_id: questId,
      leader_id: leaderId,
      max_party_size: maxPartySize,
      party_size: 1,
      status: 'recruiting',
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating expedition:', error);
    throw new Error('Failed to create expedition.');
  }

  // Add leader as first member
  await supabase
    .from('guild_expedition_members')
    .insert({
      expedition_id: data.id,
      character_id: leaderId,
    });

  return data;
}

/**
 * Join a guild expedition
 */
export async function joinGuildExpedition(expeditionId: string, characterId: string): Promise<void> {
  // Check expedition status
  const { data: expedition } = await supabase
    .from('guild_expeditions')
    .select('status, party_size, max_party_size')
    .eq('id', expeditionId)
    .single();

  if (!expedition) {
    throw new Error('Expedition not found.');
  }

  if (expedition.status !== 'recruiting') {
    throw new Error('This expedition is no longer recruiting.');
  }

  if (expedition.party_size >= expedition.max_party_size) {
    throw new Error('This expedition is full.');
  }

  const { error } = await supabase
    .from('guild_expedition_members')
    .insert({
      expedition_id: expeditionId,
      character_id: characterId,
    });

  if (error) {
    if (error.code === '23505') {
      throw new Error('You have already joined this expedition.');
    }
    console.error('Error joining expedition:', error);
    throw new Error('Failed to join expedition.');
  }

  // Update party size
  await supabase
    .from('guild_expeditions')
    .update({ party_size: expedition.party_size + 1 })
    .eq('id', expeditionId);
}

// ============================================================================
// Role Helpers
// ============================================================================

export function canManageMembers(role: GuildRole): boolean {
  return role === 'leader' || role === 'officer';
}

export function canPromote(role: GuildRole): boolean {
  return role === 'leader';
}

export function canKick(role: GuildRole, targetRole: GuildRole): boolean {
  if (role === 'leader') return targetRole !== 'leader';
  if (role === 'officer') return targetRole === 'member';
  return false;
}

export const ROLE_LABELS: Record<GuildRole, string> = {
  leader: 'Guild Leader',
  officer: 'Officer',
  member: 'Member',
};

export const ROLE_COLORS: Record<GuildRole, string> = {
  leader: 'text-yellow-400',
  officer: 'text-blue-400',
  member: 'text-gray-400',
};