import { Item, ItemType, ItemRarity, InventoryItem } from '@/types/item';
import { BaseStats } from '@/types/character';

// ============================================================================
// 20 Seeded Items - 8 Common, 7 Rare, 4 Epic, 1 Legendary
// ============================================================================

export const ITEMS: Item[] = [
  // ==================== COMMON ITEMS (8) ====================
  // Weapons (3)
  {
    id: 'rusty-dagger',
    name: 'Rusty Dagger',
    type: 'weapon',
    rarity: 'common',
    description: 'An old dagger that has seen better days.',
    statRequirements: { STR: 5, DEX: 5 },
    statBonuses: { STR: 1, DEX: 2 },
    value: 15,
    icon: '🗡️',
  },
  {
    id: 'wooden-staff',
    name: 'Wooden Staff',
    type: 'weapon',
    rarity: 'common',
    description: 'A simple staff carved from oak.',
    statRequirements: { INT: 5 },
    statBonuses: { INT: 2 },
    value: 12,
    icon: '🪄',
  },
  {
    id: 'practice-sword',
    name: 'Practice Sword',
    type: 'weapon',
    rarity: 'common',
    description: 'A blunt training sword. Good for beginners.',
    statRequirements: { STR: 8 },
    statBonuses: { STR: 2 },
    value: 20,
    icon: '⚔️',
  },
  // Armor (3)
  {
    id: 'worn-leather',
    name: 'Worn Leather Armor',
    type: 'armor',
    rarity: 'common',
    description: 'Tattered leather armor, patched many times.',
    statRequirements: { VIT: 5 },
    statBonuses: { VIT: 2 },
    value: 18,
    icon: '🦺',
  },
  {
    id: 'cloth-robe',
    name: 'Apprentice Robe',
    type: 'armor',
    rarity: 'common',
    description: 'Standard robes for magic students.',
    statRequirements: { INT: 3 },
    statBonuses: { INT: 1, VIT: 1 },
    value: 10,
    icon: '👘',
  },
  {
    id: 'wooden-shield',
    name: 'Wooden Shield',
    type: 'armor',
    rarity: 'common',
    description: 'A basic wooden shield. Provides minimal protection.',
    statRequirements: { STR: 5, VIT: 5 },
    statBonuses: { VIT: 3 },
    value: 15,
    icon: '🛡️',
  },
  // Accessories (2)
  {
    id: 'copper-ring',
    name: 'Copper Ring',
    type: 'accessory',
    rarity: 'common',
    description: 'A simple copper band.',
    statRequirements: {},
    statBonuses: { INT: 1 },
    value: 8,
    icon: '💍',
  },
  {
    id: 'leather-belt',
    name: 'Leather Belt',
    type: 'accessory',
    rarity: 'common',
    description: 'A sturdy belt for holding equipment.',
    statRequirements: { STR: 3 },
    statBonuses: { STR: 1 },
    value: 10,
    icon: '🎽',
  },

  // ==================== RARE ITEMS (7) ====================
  // Weapons (3)
  {
    id: 'fine-steel-sword',
    name: 'Fine Steel Sword',
    type: 'weapon',
    rarity: 'rare',
    description: 'A well-crafted sword forged from quality steel.',
    statRequirements: { STR: 12, DEX: 8 },
    statBonuses: { STR: 4, DEX: 2 },
    value: 150,
    icon: '⚔️',
  },
  {
    id: 'hunter-bow',
    name: 'Hunter\'s Bow',
    type: 'weapon',
    rarity: 'rare',
    description: 'A reliable bow used by skilled hunters.',
    statRequirements: { DEX: 15 },
    statBonuses: { DEX: 5 },
    value: 140,
    icon: '🏹',
  },
  {
    id: 'mystic-wand',
    name: 'Mystic Wand',
    type: 'weapon',
    rarity: 'rare',
    description: 'A wand infused with minor magical properties.',
    statRequirements: { INT: 12 },
    statBonuses: { INT: 4 },
    value: 160,
    icon: '🪄',
  },
  // Armor (2)
  {
    id: 'chainmail',
    name: 'Chainmail Vest',
    type: 'armor',
    rarity: 'rare',
    description: 'Interlocking metal rings provide solid protection.',
    statRequirements: { STR: 10, VIT: 10 },
    statBonuses: { VIT: 5, STR: 1 },
    value: 180,
    icon: '🦺',
  },
  {
    id: 'mage-robe',
    name: 'Mage\'s Embroidered Robe',
    type: 'armor',
    rarity: 'rare',
    description: 'Robes woven with enchanted thread.',
    statRequirements: { INT: 10, VIT: 5 },
    statBonuses: { INT: 3, VIT: 2 },
    value: 150,
    icon: '👘',
  },
  // Accessories (2)
  {
    id: 'silver-amulet',
    name: 'Silver Amulet',
    type: 'accessory',
    rarity: 'rare',
    description: 'An amulet blessed with protective magic.',
    statRequirements: { VIT: 8 },
    statBonuses: { VIT: 3, STR: 1 },
    value: 120,
    icon: '📿',
  },
  {
    id: 'agile-boots',
    name: 'Boots of Swiftness',
    type: 'accessory',
    rarity: 'rare',
    description: 'Light boots that enhance movement.',
    statRequirements: { DEX: 10 },
    statBonuses: { DEX: 4 },
    value: 130,
    icon: '👢',
  },

  // ==================== EPIC ITEMS (4) ====================
  // Weapons (2)
  {
    id: 'flame-tongue',
    name: 'Flame Tongue',
    type: 'weapon',
    rarity: 'epic',
    description: 'A blade that burns with eternal fire.',
    statRequirements: { STR: 18, DEX: 12 },
    statBonuses: { STR: 6, DEX: 3, INT: 2 },
    value: 800,
    icon: '🔥',
  },
  {
    id: 'frost-staff',
    name: 'Staff of Eternal Frost',
    type: 'weapon',
    rarity: 'epic',
    description: 'Freezes the air around it with magical cold.',
    statRequirements: { INT: 20 },
    statBonuses: { INT: 8, DEX: 2 },
    value: 850,
    icon: '❄️',
  },
  // Armor (1)
  {
    id: 'dragon-scale',
    name: 'Dragon Scale Armor',
    type: 'armor',
    rarity: 'epic',
    description: 'Crafted from the scales of an ancient dragon.',
    statRequirements: { STR: 15, VIT: 20 },
    statBonuses: { VIT: 8, STR: 3, DEX: 1 },
    value: 900,
    icon: '🐉',
  },
  // Accessory (1)
  {
    id: 'philosopher-stone',
    name: 'Philosopher\'s Stone',
    type: 'accessory',
    rarity: 'epic',
    description: 'An alchemical wonder that enhances all abilities.',
    statRequirements: { INT: 15, VIT: 10 },
    statBonuses: { STR: 2, DEX: 2, INT: 3, VIT: 3 },
    value: 750,
    icon: '💎',
  },

  // ==================== LEGENDARY ITEM (1) ====================
  {
    id: 'excalibur',
    name: 'Excalibur',
    type: 'weapon',
    rarity: 'legendary',
    description: 'The legendary sword of kings. Grants immense power to the worthy.',
    statRequirements: { STR: 25, DEX: 20, VIT: 20, INT: 15 },
    statBonuses: { STR: 10, DEX: 8, INT: 5, VIT: 7 },
    value: 5000,
    icon: '👑',
  },
];

// ============================================================================
// Helper Functions
// ============================================================================

export function getItemById(id: string): Item | undefined {
  return ITEMS.find(item => item.id === id);
}

export function getItemsByType(type: ItemType): Item[] {
  return ITEMS.filter(item => item.type === type);
}

export function getItemsByRarity(rarity: ItemRarity): Item[] {
  return ITEMS.filter(item => item.rarity === rarity);
}

export function getItemsByCharacterClass(characterClass: 'Knight' | 'Mage' | 'Rogue'): Item[] {
  const primaryStats: Record<string, (keyof BaseStats)[]> = {
    Knight: ['STR', 'VIT'],
    Mage: ['INT'],
    Rogue: ['DEX'],
  };
  
  const preferredStats = primaryStats[characterClass];
  
  return ITEMS.filter(item => {
    // Check if item bonuses align with class strengths
    const bonusStats = Object.keys(item.statBonuses) as (keyof BaseStats)[];
    return bonusStats.some(stat => preferredStats.includes(stat));
  });
}

// Generate starter inventory for new character
export function getStarterItems(characterClass: 'Knight' | 'Mage' | 'Rogue'): InventoryItem[] {
  const now = new Date().toISOString();
  
  const starterItems: Record<string, string[]> = {
    Knight: ['practice-sword', 'worn-leather', 'leather-belt'],
    Mage: ['wooden-staff', 'cloth-robe', 'copper-ring'],
    Rogue: ['rusty-dagger', 'worn-leather', 'agile-boots'],
  };
  
  const itemIds = starterItems[characterClass];
  
  return itemIds.map((itemId, index) => {
    const item = getItemById(itemId)!;
    return {
      id: `starter-${itemId}-${Date.now()}-${index}`,
      characterId: '', // Will be set when assigned
      itemId: item.id,
      item,
      equipped: index === 0, // Equip first item (weapon)
      acquiredAt: now,
    };
  });
}

// Filter items that can be equipped by character
export function getEquipableItems(
  inventory: InventoryItem[],
  stats: BaseStats
): { item: InventoryItem; canEquip: boolean; missing: string[] }[] {
  return inventory.map(invItem => {
    const { meets, missing } = checkRequirements(invItem.item, stats);
    return {
      item: invItem,
      canEquip: meets,
      missing,
    };
  });
}

// Check if character meets item requirements
export function checkRequirements(
  item: Item,
  stats: BaseStats
): { meets: boolean; missing: string[] } {
  const missing: string[] = [];
  
  for (const [stat, required] of Object.entries(item.statRequirements)) {
    const statKey = stat as keyof BaseStats;
    if (required && stats[statKey] < required) {
      missing.push(`${stat}: ${stats[statKey]}/${required}`);
    }
  }
  
  return {
    meets: missing.length === 0,
    missing,
  };
}

// Get total value of inventory
export function getInventoryValue(inventory: InventoryItem[]): number {
  return inventory.reduce((sum, inv) => sum + inv.item.value, 0);
}

// Group inventory by type
export function groupInventoryByType(inventory: InventoryItem[]): Record<ItemType, InventoryItem[]> {
  return {
    weapon: inventory.filter(i => i.item.type === 'weapon'),
    armor: inventory.filter(i => i.item.type === 'armor'),
    accessory: inventory.filter(i => i.item.type === 'accessory'),
  };
}

// Get equipped items
export function getEquippedItems(inventory: InventoryItem[]): InventoryItem[] {
  return inventory.filter(i => i.equipped);
}

// Get unequipped items
export function getUnequippedItems(inventory: InventoryItem[]): InventoryItem[] {
  return inventory.filter(i => !i.equipped);
}
