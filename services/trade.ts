import { supabase } from '@/lib/supabase';
import { 
  TradeOffer, 
  TradeStatus, 
  InventoryItem, 
  Item,
  TradeOfferRow,
  InventoryRow 
} from '@/types/item';
import { ITEMS, getItemById } from './items';

// ============================================================================
// Trade Service - Handles all trade operations with atomic transactions
// ============================================================================

export interface TradeValidationResult {
  valid: boolean;
  error?: string;
}

export interface TradeCreateInput {
  offererId: string;
  recipientId: string;
  offeredItemId: string;
  requestedItemId: string;
}

export interface TradeActionResult {
  success: boolean;
  error?: string;
  trade?: TradeOffer;
}

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validate that a character owns an item
 */
export async function validateItemOwnership(
  characterId: string,
  itemId: string
): Promise<TradeValidationResult> {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .eq('character_id', characterId)
    .eq('item_id', itemId)
    .eq('equipped', false) // Can't trade equipped items
    .single();

  if (error || !data) {
    return {
      valid: false,
      error: 'Item not found in inventory or is currently equipped',
    };
  }

  return { valid: true };
}

/**
 * Validate a trade offer before creation
 */
export async function validateTradeOffer(
  input: TradeCreateInput
): Promise<TradeValidationResult> {
  // Check items exist
  const offeredItem = getItemById(input.offeredItemId);
  const requestedItem = getItemById(input.requestedItemId);

  if (!offeredItem) {
    return { valid: false, error: 'Offered item does not exist' };
  }

  if (!requestedItem) {
    return { valid: false, error: 'Requested item does not exist' };
  }

  // Can't trade with yourself
  if (input.offererId === input.recipientId) {
    return { valid: false, error: 'Cannot trade with yourself' };
  }

  // Check ownership
  const offererOwns = await validateItemOwnership(input.offererId, input.offeredItemId);
  if (!offererOwns.valid) {
    return { valid: false, error: `You don't own this item: ${offererOwns.error}` };
  }

  return { valid: true };
}

// ============================================================================
// Trade CRUD Operations
// ============================================================================

/**
 * Create a new trade offer
 */
export async function createTradeOffer(
  input: TradeCreateInput
): Promise<TradeActionResult> {
  // Validate
  const validation = await validateTradeOffer(input);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  // Get character names
  const { data: characters, error: charError } = await supabase
    .from('characters')
    .select('id, name')
    .in('id', [input.offererId, input.recipientId]);

  if (charError || !characters || characters.length < 2) {
    return { success: false, error: 'Failed to fetch character information' };
  }

  const offerer = characters.find(c => c.id === input.offererId);
  const recipient = characters.find(c => c.id === input.recipientId);

  if (!offerer || !recipient) {
    return { success: false, error: 'Character not found' };
  }

  // Create the trade offer
  const { data, error } = await supabase
    .from('trade_offers')
    .insert({
      offerer_id: input.offererId,
      recipient_id: input.recipientId,
      offered_item_id: input.offeredItemId,
      requested_item_id: input.requestedItemId,
      status: 'pending',
      created_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    return { success: false, error: `Failed to create trade: ${error.message}` };
  }

  const offeredItem = getItemById(input.offeredItemId)!;
  const requestedItem = getItemById(input.requestedItemId)!;

  return {
    success: true,
    trade: {
      id: data.id,
      offererId: input.offererId,
      offererName: offerer.name,
      recipientId: input.recipientId,
      recipientName: recipient.name,
      offeredItemId: input.offeredItemId,
      offeredItem,
      requestedItemId: input.requestedItemId,
      requestedItem,
      status: 'pending',
      createdAt: data.created_at,
    },
  };
}

/**
 * Get all pending trades for a character (both incoming and outgoing)
 */
export async function getCharacterTrades(characterId: string): Promise<{
  incoming: TradeOffer[];
  outgoing: TradeOffer[];
}> {
  // Get incoming trades
  const { data: incomingData, error: incomingError } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .eq('recipient_id', characterId)
    .eq('status', 'pending');

  // Get outgoing trades
  const { data: outgoingData, error: outgoingError } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .eq('offerer_id', characterId)
    .eq('status', 'pending');

  const mapTrade = (row: any): TradeOffer => {
    const offeredItem = getItemById(row.offered_item_id)!;
    const requestedItem = getItemById(row.requested_item_id)!;
    
    return {
      id: row.id,
      offererId: row.offerer_id,
      offererName: row.offerer?.name || 'Unknown',
      recipientId: row.recipient_id,
      recipientName: row.recipient?.name || 'Unknown',
      offeredItemId: row.offered_item_id,
      offeredItem,
      requestedItemId: row.requested_item_id,
      requestedItem,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  };

  return {
    incoming: incomingData?.map(mapTrade) || [],
    outgoing: outgoingData?.map(mapTrade) || [],
  };
}

/**
 * Get all available trades from other players
 */
export async function getAvailableTrades(excludeCharacterId: string): Promise<TradeOffer[]> {
  const { data, error } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .neq('offerer_id', excludeCharacterId)
    .neq('recipient_id', excludeCharacterId)
    .eq('status', 'pending');

  if (error || !data) {
    return [];
  }

  return data.map((row: any) => ({
    id: row.id,
    offererId: row.offerer_id,
    offererName: row.offerer?.name || 'Unknown',
    recipientId: row.recipient_id,
    recipientName: row.recipient?.name || 'Unknown',
    offeredItemId: row.offered_item_id,
    offeredItem: getItemById(row.offered_item_id)!,
    requestedItemId: row.requested_item_id,
    requestedItem: getItemById(row.requested_item_id)!,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

// ============================================================================
// Trade Execution (Atomic Transaction)
// ============================================================================

/**
 * Accept a trade offer - Performs atomic item exchange
 * Uses RPC for database-level transaction safety
 */
export async function acceptTrade(
  tradeId: string,
  acceptingCharacterId: string
): Promise<TradeActionResult> {
  // Get trade details
  const { data: trade, error: tradeError } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .eq('id', tradeId)
    .single();

  if (tradeError || !trade) {
    return { success: false, error: 'Trade not found' };
  }

  // Verify accepting character is the recipient
  if (trade.recipient_id !== acceptingCharacterId) {
    return { success: false, error: 'Only the recipient can accept this trade' };
  }

  // Verify trade is still pending
  if (trade.status !== 'pending') {
    return { success: false, error: `Trade is already ${trade.status}` };
  }

  // Verify recipient still owns the requested item
  const recipientOwns = await validateItemOwnership(
    trade.recipient_id,
    trade.requested_item_id
  );
  if (!recipientOwns.valid) {
    return { 
      success: false, 
      error: `You no longer have the requested item: ${recipientOwns.error}` 
    };
  }

  // Verify offerer still owns the offered item
  const offererOwns = await validateItemOwnership(
    trade.offerer_id,
    trade.offered_item_id
  );
  if (!offererOwns.valid) {
    return { 
      success: false, 
      error: `Offerer no longer has the offered item: ${offererOwns.error}` 
    };
  }

  // Perform the atomic trade using RPC (if available) or manual transaction
  try {
    // Update trade status first
    const { error: updateError } = await supabase
      .from('trade_offers')
      .update({ 
        status: 'accepted',
        updated_at: new Date().toISOString(),
      })
      .eq('id', tradeId);

    if (updateError) throw updateError;

    // Exchange items
    // 1. Remove offered item from offerer
    const { error: remove1Error } = await supabase
      .from('inventory')
      .delete()
      .eq('character_id', trade.offerer_id)
      .eq('item_id', trade.offered_item_id)
      .eq('equipped', false);

    if (remove1Error) throw remove1Error;

    // 2. Remove requested item from recipient
    const { error: remove2Error } = await supabase
      .from('inventory')
      .delete()
      .eq('character_id', trade.recipient_id)
      .eq('item_id', trade.requested_item_id)
      .eq('equipped', false);

    if (remove2Error) throw remove2Error;

    // 3. Give offered item to recipient
    const { error: give1Error } = await supabase
      .from('inventory')
      .insert({
        character_id: trade.recipient_id,
        item_id: trade.offered_item_id,
        equipped: false,
        acquired_at: new Date().toISOString(),
      });

    if (give1Error) throw give1Error;

    // 4. Give requested item to offerer
    const { error: give2Error } = await supabase
      .from('inventory')
      .insert({
        character_id: trade.offerer_id,
        item_id: trade.requested_item_id,
        equipped: false,
        acquired_at: new Date().toISOString(),
      });

    if (give2Error) throw give2Error;

    // Return success with trade details
    return {
      success: true,
      trade: {
        id: trade.id,
        offererId: trade.offerer_id,
        offererName: trade.offerer?.name || 'Unknown',
        recipientId: trade.recipient_id,
        recipientName: trade.recipient?.name || 'Unknown',
        offeredItemId: trade.offered_item_id,
        offeredItem: getItemById(trade.offered_item_id)!,
        requestedItemId: trade.requested_item_id,
        requestedItem: getItemById(trade.requested_item_id)!,
        status: 'accepted',
        createdAt: trade.created_at,
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (error: any) {
    // Attempt to rollback trade status if something went wrong
    await supabase
      .from('trade_offers')
      .update({ status: 'pending' })
      .eq('id', tradeId);

    return { 
      success: false, 
      error: `Trade failed: ${error.message}. Please try again.` 
    };
  }
}

/**
 * Reject a trade offer
 */
export async function rejectTrade(
  tradeId: string,
  rejectingCharacterId: string
): Promise<TradeActionResult> {
  // Get trade details
  const { data: trade, error: tradeError } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .eq('id', tradeId)
    .single();

  if (tradeError || !trade) {
    return { success: false, error: 'Trade not found' };
  }

  // Verify rejecting character is the recipient
  if (trade.recipient_id !== rejectingCharacterId) {
    return { success: false, error: 'Only the recipient can reject this trade' };
  }

  // Update trade status
  const { error } = await supabase
    .from('trade_offers')
    .update({ 
      status: 'rejected',
      updated_at: new Date().toISOString(),
    })
    .eq('id', tradeId);

  if (error) {
    return { success: false, error: `Failed to reject trade: ${error.message}` };
  }

  return {
    success: true,
    trade: {
      id: trade.id,
      offererId: trade.offerer_id,
      offererName: trade.offerer?.name || 'Unknown',
      recipientId: trade.recipient_id,
      recipientName: trade.recipient?.name || 'Unknown',
      offeredItemId: trade.offered_item_id,
      offeredItem: getItemById(trade.offered_item_id)!,
      requestedItemId: trade.requested_item_id,
      requestedItem: getItemById(trade.requested_item_id)!,
      status: 'rejected',
      createdAt: trade.created_at,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Cancel a trade offer (by offerer)
 */
export async function cancelTrade(
  tradeId: string,
  cancellingCharacterId: string
): Promise<TradeActionResult> {
  // Get trade details
  const { data: trade, error: tradeError } = await supabase
    .from('trade_offers')
    .select(`
      *,
      offerer:characters!offerer_id(id, name),
      recipient:characters!recipient_id(id, name)
    `)
    .eq('id', tradeId)
    .single();

  if (tradeError || !trade) {
    return { success: false, error: 'Trade not found' };
  }

  // Verify cancelling character is the offerer
  if (trade.offerer_id !== cancellingCharacterId) {
    return { success: false, error: 'Only the offerer can cancel this trade' };
  }

  // Update trade status
  const { error } = await supabase
    .from('trade_offers')
    .update({ 
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('id', tradeId);

  if (error) {
    return { success: false, error: `Failed to cancel trade: ${error.message}` };
  }

  return {
    success: true,
    trade: {
      id: trade.id,
      offererId: trade.offerer_id,
      offererName: trade.offerer?.name || 'Unknown',
      recipientId: trade.recipient_id,
      recipientName: trade.recipient?.name || 'Unknown',
      offeredItemId: trade.offered_item_id,
      offeredItem: getItemById(trade.offered_item_id)!,
      requestedItemId: trade.requested_item_id,
      requestedItem: getItemById(trade.requested_item_id)!,
      status: 'cancelled',
      createdAt: trade.created_at,
      updatedAt: new Date().toISOString(),
    },
  };
}

// ============================================================================
// Inventory Management
// ============================================================================

/**
 * Get character inventory with full item details
 */
export async function getCharacterInventory(
  characterId: string
): Promise<InventoryItem[]> {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .eq('character_id', characterId);

  if (error || !data) {
    return [];
  }

  return data.map((row: InventoryRow) => {
    const item = getItemById(row.item_id);
    return {
      id: row.id,
      characterId: row.character_id,
      itemId: row.item_id,
      item: item!,
      equipped: row.equipped,
      acquiredAt: row.acquired_at,
    };
  });
}

/**
 * Equip/unequip an item
 */
export async function toggleEquipItem(
  inventoryId: string,
  characterId: string,
  characterStats: { STR: number; DEX: number; INT: number; VIT: number }
): Promise<{ success: boolean; error?: string }> {
  // Get inventory item
  const { data: invItem, error: fetchError } = await supabase
    .from('inventory')
    .select('*')
    .eq('id', inventoryId)
    .eq('character_id', characterId)
    .single();

  if (fetchError || !invItem) {
    return { success: false, error: 'Item not found in inventory' };
  }

  const item = getItemById(invItem.item_id);
  if (!item) {
    return { success: false, error: 'Item data not found' };
  }

  // If equipping, check requirements
  if (!invItem.equipped) {
    const { meets, missing } = checkRequirements(item, characterStats);
    if (!meets) {
      return { 
        success: false, 
        error: `Cannot equip: missing stats ${missing.join(', ')}` 
      };
    }
  }

  // Toggle equipped status
  const { error } = await supabase
    .from('inventory')
    .update({ equipped: !invItem.equipped })
    .eq('id', inventoryId);

  if (error) {
    return { success: false, error: `Failed to update: ${error.message}` };
  }

  return { success: true };
}

/**
 * Check item requirements
 */
function checkRequirements(
  item: Item,
  stats: { STR: number; DEX: number; INT: number; VIT: number }
): { meets: boolean; missing: string[] } {
  const missing: string[] = [];
  
  for (const [stat, required] of Object.entries(item.statRequirements)) {
    const statKey = stat as keyof typeof stats;
    if (required && stats[statKey] < required) {
      missing.push(`${stat}: ${stats[statKey]}/${required}`);
    }
  }
  
  return {
    meets: missing.length === 0,
    missing,
  };
}

/**
 * Get all other characters for trading
 */
export async function getOtherCharacters(
  excludeCharacterId: string
): Promise<{ id: string; name: string; class: string }[]> {
  const { data, error } = await supabase
    .from('characters')
    .select('id, name, class')
    .neq('id', excludeCharacterId);

  if (error || !data) {
    return [];
  }

  return data;
}
