import { BaseStats } from './character';

export type ItemType = 'weapon' | 'armor' | 'accessory';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Item {
  id: string;
  name: string;
  type: ItemType;
  rarity: ItemRarity;
  description: string;
  statRequirements: Partial<BaseStats>;
  statBonuses: Partial<BaseStats>;
  value: number; // Gold value for reference
  icon: string; // Emoji icon for UI
}

export interface InventoryItem {
  id: string;
  characterId: string;
  itemId: string;
  item: Item;
  equipped: boolean;
  acquiredAt: string;
}

export interface TradeOffer {
  id: string;
  offererId: string;
  offererName: string;
  recipientId: string;
  recipientName: string;
  offeredItemId: string;
  offeredItem: Item;
  requestedItemId: string;
  requestedItem: Item;
  status: TradeStatus;
  createdAt: string;
  updatedAt?: string;
}

export type TradeStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

// For Supabase row types
export interface InventoryRow {
  id: string;
  character_id: string;
  item_id: string;
  equipped: boolean;
  acquired_at: string;
}

export interface TradeOfferRow {
  id: string;
  offerer_id: string;
  recipient_id: string;
  offered_item_id: string;
  requested_item_id: string;
  status: TradeStatus;
  created_at: string;
  updated_at?: string;
}

export const RARITY_COLORS: Record<ItemRarity, { 
  bg: string; 
  border: string; 
  text: string;
  gradient: string;
  glow: string;
}> = {
  common: {
    bg: 'bg-gray-100 dark:bg-gray-800',
    border: 'border-gray-300 dark:border-gray-600',
    text: 'text-gray-700 dark:text-gray-300',
    gradient: 'from-gray-400 to-gray-600',
    glow: 'shadow-gray-500/20',
  },
  rare: {
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    border: 'border-blue-300 dark:border-blue-700',
    text: 'text-blue-700 dark:text-blue-300',
    gradient: 'from-blue-400 to-blue-600',
    glow: 'shadow-blue-500/30',
  },
  epic: {
    bg: 'bg-purple-50 dark:bg-purple-900/20',
    border: 'border-purple-300 dark:border-purple-700',
    text: 'text-purple-700 dark:text-purple-300',
    gradient: 'from-purple-400 to-purple-600',
    glow: 'shadow-purple-500/40',
  },
  legendary: {
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-300 dark:border-amber-700',
    text: 'text-amber-700 dark:text-amber-300',
    gradient: 'from-amber-400 via-orange-500 to-red-500',
    glow: 'shadow-amber-500/50',
  },
};

export const ITEM_TYPE_ICONS: Record<ItemType, string> = {
  weapon: '⚔️',
  armor: '🛡️',
  accessory: '💍',
};

export const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

// Helper to check if character meets item requirements
export function meetsRequirements(
  item: Item,
  stats: BaseStats
): { meets: boolean; missing: string[] } {
  const missing: string[] = [];
  
  for (const [stat, required] of Object.entries(item.statRequirements)) {
    if (required && stats[stat as keyof BaseStats] < required) {
      missing.push(`${stat}: ${stats[stat as keyof BaseStats]}/${required}`);
    }
  }
  
  return {
    meets: missing.length === 0,
    missing,
  };
}

// Calculate total stat bonuses from equipped items
export function calculateEquippedBonuses(inventory: InventoryItem[]): Partial<BaseStats> {
  const bonuses: Partial<BaseStats> = {};
  
  for (const invItem of inventory) {
    if (invItem.equipped) {
      for (const [stat, bonus] of Object.entries(invItem.item.statBonuses)) {
        if (bonus) {
          bonuses[stat as keyof BaseStats] = (bonuses[stat as keyof BaseStats] || 0) + bonus;
        }
      }
    }
  }
  
  return bonuses;
}

// Get effective stats with equipment bonuses
export function getEffectiveStats(
  baseStats: BaseStats,
  inventory: InventoryItem[]
): BaseStats {
  const bonuses = calculateEquippedBonuses(inventory);
  
  return {
    STR: baseStats.STR + (bonuses.STR || 0),
    DEX: baseStats.DEX + (bonuses.DEX || 0),
    INT: baseStats.INT + (bonuses.INT || 0),
    VIT: baseStats.VIT + (bonuses.VIT || 0),
  };
}
