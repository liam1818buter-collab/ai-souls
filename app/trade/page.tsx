'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Character, BaseStats } from '@/types/character';
import {
  initNotifications,
  notifyTradeOffer,
  getNotificationStatus,
} from '@/lib/notifications';
import { 
  InventoryItem, 
  TradeOffer, 
  Item,
  RARITY_COLORS, 
  ITEM_TYPE_ICONS, 
  RARITY_LABELS,
  meetsRequirements,
} from '@/types/item';
import { 
  getCharacterInventory, 
  getCharacterTrades, 
  getOtherCharacters,
  createTradeOffer,
  acceptTrade,
  rejectTrade,
  cancelTrade,
  toggleEquipItem,
  getItemById,
} from '@/services';

type TabType = 'inventory' | 'incoming' | 'outgoing' | 'create';

export default function TradePage() {
  const router = useRouter();
  const [character, setCharacter] = useState<Character | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [incomingTrades, setIncomingTrades] = useState<TradeOffer[]>([]);
  const [outgoingTrades, setOutgoingTrades] = useState<TradeOffer[]>([]);
  const [otherCharacters, setOtherCharacters] = useState<{ id: string; name: string; class: string }[]>([]);
  const [activeTab, setActiveTab] = useState<TabType>('inventory');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Trade creation state
  const [selectedRecipient, setSelectedRecipient] = useState<string>('');
  const [selectedOfferItem, setSelectedOfferItem] = useState<string>('');
  const [selectedRequestItem, setSelectedRequestItem] = useState<string>('');
  const [recipientInventory, setRecipientInventory] = useState<InventoryItem[]>([]);

  // Load data on mount
  useEffect(() => {
    loadData();
    initNotifications();

    // Request notification permission after user interaction
    const requestPermissionOnInteraction = () => {
      const status = getNotificationStatus();
      if (status.supported && status.permission === 'default') {
        import('@/lib/notifications').then((mod) => mod.requestPermission());
      }
    };

    window.addEventListener('click', requestPermissionOnInteraction, { once: true });

    return () => {
      window.removeEventListener('click', requestPermissionOnInteraction);
    };
  }, []);

  async function loadData() {
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push('/');
        return;
      }

      // Get character
      const { data: characters, error } = await supabase
        .from('characters')
        .select('*')
        .eq('user_id', user.id)
        .limit(1);

      if (error || !characters || characters.length === 0) {
        router.push('/create');
        return;
      }

      const char = characters[0];
      setCharacter(char);

      // Load inventory
      const inv = await getCharacterInventory(char.id!);
      setInventory(inv);

      // Load trades
      const trades = await getCharacterTrades(char.id!);

      // Check for new incoming trades and notify
      const currentIncomingIds = new Set(incomingTrades.map((t) => t.id));
      trades.incoming.forEach((trade) => {
        if (!currentIncomingIds.has(trade.id)) {
          notifyTradeOffer(trade.id, trade.offererName, trade.offeredItem.name);
        }
      });

      setIncomingTrades(trades.incoming);
      setOutgoingTrades(trades.outgoing);

      // Load other characters
      const others = await getOtherCharacters(char.id!);
      setOtherCharacters(others);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }

  // Load recipient inventory when recipient changes
  useEffect(() => {
    if (selectedRecipient) {
      loadRecipientInventory(selectedRecipient);
    }
  }, [selectedRecipient]);

  async function loadRecipientInventory(recipientId: string) {
    const inv = await getCharacterInventory(recipientId);
    setRecipientInventory(inv);
  }

  // Handle equip/unequip
  async function handleToggleEquip(inventoryId: string) {
    if (!character) return;
    
    setActionLoading(inventoryId);
    const result = await toggleEquipItem(
      inventoryId,
      character.id!,
      character.stats
    );
    
    if (result.success) {
      // Reload inventory
      const inv = await getCharacterInventory(character.id!);
      setInventory(inv);
    } else {
      alert(result.error);
    }
    
    setActionLoading(null);
  }

  // Handle trade creation
  async function handleCreateTrade(e: React.FormEvent) {
    e.preventDefault();
    if (!character || !selectedRecipient || !selectedOfferItem || !selectedRequestItem) {
      alert('Please select all fields');
      return;
    }

    setActionLoading('create');
    const result = await createTradeOffer({
      offererId: character.id!,
      recipientId: selectedRecipient,
      offeredItemId: selectedOfferItem,
      requestedItemId: selectedRequestItem,
    });

    if (result.success) {
      alert('Trade offer created!');
      // Reset form
      setSelectedRecipient('');
      setSelectedOfferItem('');
      setSelectedRequestItem('');
      // Reload trades
      const trades = await getCharacterTrades(character.id!);
      setOutgoingTrades(trades.outgoing);
      setActiveTab('outgoing');
    } else {
      alert(result.error);
    }
    
    setActionLoading(null);
  }

  // Handle accept trade
  async function handleAcceptTrade(tradeId: string) {
    if (!character) return;
    
    setActionLoading(tradeId);
    const result = await acceptTrade(tradeId, character.id!);
    
    if (result.success) {
      alert('Trade accepted! Items have been exchanged.');
      // Reload data
      const inv = await getCharacterInventory(character.id!);
      setInventory(inv);
      const trades = await getCharacterTrades(character.id!);
      setIncomingTrades(trades.incoming);
    } else {
      alert(result.error);
    }
    
    setActionLoading(null);
  }

  // Handle reject trade
  async function handleRejectTrade(tradeId: string) {
    if (!character) return;
    
    setActionLoading(tradeId);
    const result = await rejectTrade(tradeId, character.id!);
    
    if (result.success) {
      alert('Trade rejected.');
      const trades = await getCharacterTrades(character.id!);
      setIncomingTrades(trades.incoming);
    } else {
      alert(result.error);
    }
    
    setActionLoading(null);
  }

  // Handle cancel trade
  async function handleCancelTrade(tradeId: string) {
    if (!character) return;
    
    setActionLoading(tradeId);
    const result = await cancelTrade(tradeId, character.id!);
    
    if (result.success) {
      alert('Trade cancelled.');
      const trades = await getCharacterTrades(character.id!);
      setOutgoingTrades(trades.outgoing);
    } else {
      alert(result.error);
    }
    
    setActionLoading(null);
  }

  // Get unequipped items for trading
  const tradeableItems = inventory.filter(i => !i.equipped);

  // Get equipped items
  const equippedItems = inventory.filter(i => i.equipped);

  // Calculate effective stats with bonuses
  function getEffectiveStats(): BaseStats {
    if (!character) return { STR: 0, DEX: 0, INT: 0, VIT: 0 };
    
    const bonuses: Partial<BaseStats> = {};
    for (const item of equippedItems) {
      for (const [stat, bonus] of Object.entries(item.item.statBonuses)) {
        if (bonus) {
          bonuses[stat as keyof BaseStats] = (bonuses[stat as keyof BaseStats] || 0) + bonus;
        }
      }
    }
    
    return {
      STR: character.stats.STR + (bonuses.STR || 0),
      DEX: character.stats.DEX + (bonuses.DEX || 0),
      INT: character.stats.INT + (bonuses.INT || 0),
      VIT: character.stats.VIT + (bonuses.VIT || 0),
    };
  }

  const effectiveStats = getEffectiveStats();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-gray-400">Loading Trading Post...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">🏪 Trading Post</h1>
              <p className="mt-2 text-gray-400">
                Trade items with other adventurers, {character?.name}
              </p>
            </div>
            {character && (
              <div className="text-right">
                <p className="text-sm text-gray-400">Character</p>
                <p className="font-semibold">{character.name}</p>
                <p className="text-sm text-blue-400">{character.class}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-1">
            {[
              { id: 'inventory', label: '🎒 My Inventory', count: inventory.length },
              { id: 'incoming', label: '📥 Incoming Trades', count: incomingTrades.length },
              { id: 'outgoing', label: '📤 My Offers', count: outgoingTrades.length },
              { id: 'create', label: '✨ Create Trade', count: null },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`px-4 py-3 font-medium transition-colors relative ${
                  activeTab === tab.id
                    ? 'text-blue-400 border-b-2 border-blue-400'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tab.label}
                {tab.count !== null && tab.count > 0 && (
                  <span className="ml-2 bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Inventory Tab */}
        {activeTab === 'inventory' && (
          <div>
            {/* Stats Display */}
            <div className="mb-8 p-4 bg-gray-800 rounded-lg">
              <h2 className="text-lg font-semibold mb-4">📊 Character Stats</h2>
              <div className="grid grid-cols-4 gap-4">
                {Object.entries(effectiveStats).map(([stat, value]) => {
                  const baseValue = character?.stats[stat as keyof BaseStats] || 0;
                  const bonus = value - baseValue;
                  return (
                    <div key={stat} className="text-center p-3 bg-gray-700 rounded-lg">
                      <p className="text-sm text-gray-400">{stat}</p>
                      <p className="text-xl font-bold">
                        {value}
                        {bonus > 0 && (
                          <span className="text-green-400 text-sm ml-1">+{bonus}</span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Equipped Items */}
            {equippedItems.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold mb-4">⚔️ Equipped Items</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {equippedItems.map((invItem) => (
                    <ItemCard
                      key={invItem.id}
                      item={invItem.item}
                      equipped={true}
                      onToggleEquip={() => handleToggleEquip(invItem.id)}
                      loading={actionLoading === invItem.id}
                      showEquipButton={true}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Unequipped Items */}
            <div>
              <h2 className="text-lg font-semibold mb-4">📦 Inventory ({tradeableItems.length} items available for trade)</h2>
              {tradeableItems.length === 0 ? (
                <div className="text-center py-12 bg-gray-800 rounded-lg">
                  <p className="text-4xl mb-4">📭</p>
                  <p className="text-gray-400">No items available for trade</p>
                  <p className="text-sm text-gray-500 mt-2">Complete quests to earn items!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {tradeableItems.map((invItem) => {
                    const { meets, missing } = meetsRequirements(invItem.item, effectiveStats);
                    return (
                      <ItemCard
                        key={invItem.id}
                        item={invItem.item}
                        equipped={false}
                        onToggleEquip={() => handleToggleEquip(invItem.id)}
                        loading={actionLoading === invItem.id}
                        showEquipButton={true}
                        canEquip={meets}
                        missingStats={missing}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Incoming Trades Tab */}
        {activeTab === 'incoming' && (
          <div>
            <h2 className="text-lg font-semibold mb-4">📥 Incoming Trade Offers</h2>
            {incomingTrades.length === 0 ? (
              <div className="text-center py-12 bg-gray-800 rounded-lg">
                <p className="text-4xl mb-4">📭</p>
                <p className="text-gray-400">No incoming trade offers</p>
              </div>
            ) : (
              <div className="space-y-4">
                {incomingTrades.map((trade) => (
                  <TradeCard
                    key={trade.id}
                    trade={trade}
                    type="incoming"
                    onAccept={() => handleAcceptTrade(trade.id)}
                    onReject={() => handleRejectTrade(trade.id)}
                    loading={actionLoading === trade.id}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Outgoing Trades Tab */}
        {activeTab === 'outgoing' && (
          <div>
            <h2 className="text-lg font-semibold mb-4">📤 Your Trade Offers</h2>
            {outgoingTrades.length === 0 ? (
              <div className="text-center py-12 bg-gray-800 rounded-lg">
                <p className="text-4xl mb-4">📭</p>
                <p className="text-gray-400">No outgoing trade offers</p>
                <button
                  onClick={() => setActiveTab('create')}
                  className="mt-4 px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Create a Trade
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {outgoingTrades.map((trade) => (
                  <TradeCard
                    key={trade.id}
                    trade={trade}
                    type="outgoing"
                    onCancel={() => handleCancelTrade(trade.id)}
                    loading={actionLoading === trade.id}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Create Trade Tab */}
        {activeTab === 'create' && (
          <div className="max-w-2xl mx-auto">
            <h2 className="text-lg font-semibold mb-4">✨ Create New Trade</h2>
            
            {otherCharacters.length === 0 ? (
              <div className="text-center py-12 bg-gray-800 rounded-lg">
                <p className="text-4xl mb-4">👤</p>
                <p className="text-gray-400">No other characters available for trading</p>
              </div>
            ) : tradeableItems.length === 0 ? (
              <div className="text-center py-12 bg-gray-800 rounded-lg">
                <p className="text-4xl mb-4">🎒</p>
                <p className="text-gray-400">You need items to trade!</p>
                <p className="text-sm text-gray-500 mt-2">Unequip items or complete quests to get more.</p>
              </div>
            ) : (
              <form onSubmit={handleCreateTrade} className="space-y-6 bg-gray-800 p-6 rounded-lg">
                {/* Select Recipient */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Trade with
                  </label>
                  <select
                    value={selectedRecipient}
                    onChange={(e) => setSelectedRecipient(e.target.value)}
                    className="w-full p-3 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    required
                  >
                    <option value="">Select a player...</option>
                    {otherCharacters.map((char) => (
                      <option key={char.id} value={char.id}>
                        {char.name} ({char.class})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Select Item to Offer */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    You offer
                  </label>
                  <select
                    value={selectedOfferItem}
                    onChange={(e) => setSelectedOfferItem(e.target.value)}
                    className="w-full p-3 bg-gray-700 border border-gray-600 rounded-lg text-white"
                    required
                  >
                    <option value="">Select an item...</option>
                    {tradeableItems.map((invItem) => (
                      <option key={invItem.id} value={invItem.itemId}>
                        {invItem.item.icon} {invItem.item.name} ({RARITY_LABELS[invItem.item.rarity]})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Select Item to Request */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    You request
                  </label>
                  {!selectedRecipient ? (
                    <p className="text-gray-500 p-3 bg-gray-700 rounded-lg">
                      Select a recipient first to see their inventory
                    </p>
                  ) : recipientInventory.length === 0 ? (
                    <p className="text-gray-500 p-3 bg-gray-700 rounded-lg">
                      This player has no items available for trade
                    </p>
                  ) : (
                    <select
                      value={selectedRequestItem}
                      onChange={(e) => setSelectedRequestItem(e.target.value)}
                      className="w-full p-3 bg-gray-700 border border-gray-600 rounded-lg text-white"
                      required
                    >
                      <option value="">Select an item...</option>
                      {recipientInventory
                        .filter(inv => !inv.equipped)
                        .map((invItem) => (
                          <option key={invItem.id} value={invItem.itemId}>
                            {invItem.item.icon} {invItem.item.name} ({RARITY_LABELS[invItem.item.rarity]})
                          </option>
                        ))}
                    </select>
                  )}
                </div>

                {/* Preview */}
                {(selectedOfferItem || selectedRequestItem) && (
                  <div className="p-4 bg-gray-700 rounded-lg">
                    <p className="text-sm text-gray-400 mb-2">Trade Preview</p>
                    <div className="flex items-center justify-center gap-4">
                      {selectedOfferItem && (
                        <div className="text-center">
                          <p className="text-2xl">{getItemById(selectedOfferItem)?.icon}</p>
                          <p className="text-sm">{getItemById(selectedOfferItem)?.name}</p>
                          <p className="text-xs text-gray-500">You give</p>
                        </div>
                      )}
                      <div className="text-2xl">⇄</div>
                      {selectedRequestItem && (
                        <div className="text-center">
                          <p className="text-2xl">{getItemById(selectedRequestItem)?.icon}</p>
                          <p className="text-sm">{getItemById(selectedRequestItem)?.name}</p>
                          <p className="text-xs text-gray-500">You get</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={actionLoading === 'create' || !selectedRecipient || !selectedOfferItem || !selectedRequestItem}
                  className="w-full py-3 bg-green-600 rounded-lg font-semibold hover:bg-green-700 disabled:bg-gray-700 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {actionLoading === 'create' ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Creating...
                    </>
                  ) : (
                    <>✨ Create Trade Offer</>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Item Card Component
function ItemCard({
  item,
  equipped,
  onToggleEquip,
  loading,
  showEquipButton,
  canEquip,
  missingStats,
}: {
  item: Item;
  equipped: boolean;
  onToggleEquip: () => void;
  loading: boolean;
  showEquipButton: boolean;
  canEquip?: boolean;
  missingStats?: string[];
}) {
  const colors = RARITY_COLORS[item.rarity];
  
  return (
    <div className={`rounded-lg border-2 ${colors.border} ${colors.bg} p-4 transition-all hover:shadow-lg ${colors.glow}`}>
      <div className="flex items-start justify-between mb-2">
        <span className="text-3xl">{item.icon}</span>
        <span className={`px-2 py-1 rounded text-xs font-semibold ${colors.text} bg-white/20`}>
          {RARITY_LABELS[item.rarity]}
        </span>
      </div>
      
      <h3 className={`font-bold ${colors.text} mb-1`}>{item.name}</h3>
      <p className="text-xs text-gray-500 mb-2">{ITEM_TYPE_ICONS[item.type]} {item.type}</p>
      
      <p className="text-sm text-gray-400 mb-3">{item.description}</p>
      
      {/* Stats */}
      <div className="space-y-1 text-sm mb-3">
        {Object.entries(item.statBonuses).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {Object.entries(item.statBonuses).map(([stat, bonus]) => (
              bonus > 0 && (
                <span key={stat} className="text-green-400 bg-green-900/30 px-2 py-0.5 rounded text-xs">
                  +{bonus} {stat}
                </span>
              )
            ))}
          </div>
        )}
      </div>
      
      {/* Requirements */}
      {Object.entries(item.statRequirements).length > 0 && (
        <div className="text-xs text-gray-500 mb-3">
          <p className="mb-1">Requires:</p>
          {Object.entries(item.statRequirements).map(([stat, req]) => (
            <span key={stat} className="inline-block mr-2">
              {stat}: {req}
            </span>
          ))}
        </div>
      )}
      
      {/* Cannot equip warning */}
      {missingStats && missingStats.length > 0 && (
        <div className="text-xs text-red-400 mb-2">
          Cannot equip: {missingStats.join(', ')}
        </div>
      )}
      
      {/* Equip Button */}
      {showEquipButton && (
        <button
          onClick={onToggleEquip}
          disabled={loading || (equipped === false && canEquip === false)}
          className={`w-full py-2 rounded text-sm font-medium transition-colors ${
            equipped
              ? 'bg-red-600 hover:bg-red-700'
              : canEquip === false
              ? 'bg-gray-600 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {loading ? (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mx-auto"></div>
          ) : equipped ? (
            'Unequip'
          ) : canEquip === false ? (
            'Requirements not met'
          ) : (
            'Equip'
          )}
        </button>
      )}
      
      {equipped && (
        <div className="mt-2 text-center text-xs text-green-400 font-semibold">
          ✓ Equipped
        </div>
      )}
    </div>
  );
}

// Trade Card Component
function TradeCard({
  trade,
  type,
  onAccept,
  onReject,
  onCancel,
  loading,
}: {
  trade: TradeOffer;
  type: 'incoming' | 'outgoing';
  onAccept?: () => void;
  onReject?: () => void;
  onCancel?: () => void;
  loading: boolean;
}) {
  const offeredColors = RARITY_COLORS[trade.offeredItem.rarity];
  const requestedColors = RARITY_COLORS[trade.requestedItem.rarity];
  
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm text-gray-400">
            {type === 'incoming' ? 'From' : 'To'}: {' '}
            <span className="text-white font-semibold">
              {type === 'incoming' ? trade.offererName : trade.recipientName}
            </span>
          </p>
          <p className="text-xs text-gray-500">
            {new Date(trade.createdAt).toLocaleString()}
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-yellow-900/50 text-yellow-400 border border-yellow-700">
          Pending
        </span>
      </div>
      
      <div className="flex items-center justify-center gap-6 mb-4">
        {/* Offered Item */}
        <div className={`p-3 rounded-lg border-2 ${offeredColors.border} ${offeredColors.bg} text-center min-w-[120px]`}>
          <p className="text-3xl mb-1">{trade.offeredItem.icon}</p>
          <p className={`font-semibold text-sm ${offeredColors.text}`}>{trade.offeredItem.name}</p>
          <p className="text-xs text-gray-500">{RARITY_LABELS[trade.offeredItem.rarity]}</p>
          <p className="text-xs text-gray-500 mt-1">
            {type === 'incoming' ? '(You receive)' : '(You give)'}
          </p>
        </div>
        
        <div className="text-2xl text-gray-500">⇄</div>
        
        {/* Requested Item */}
        <div className={`p-3 rounded-lg border-2 ${requestedColors.border} ${requestedColors.bg} text-center min-w-[120px]`}>
          <p className="text-3xl mb-1">{trade.requestedItem.icon}</p>
          <p className={`font-semibold text-sm ${requestedColors.text}`}>{trade.requestedItem.name}</p>
          <p className="text-xs text-gray-500">{RARITY_LABELS[trade.requestedItem.rarity]}</p>
          <p className="text-xs text-gray-500 mt-1">
            {type === 'incoming' ? '(You give)' : '(You receive)'}
          </p>
        </div>
      </div>
      
      {/* Actions */}
      <div className="flex gap-2">
        {type === 'incoming' ? (
          <>
            <button
              onClick={onAccept}
              disabled={loading}
              className="flex-1 py-2 bg-green-600 rounded-lg font-medium hover:bg-green-700 disabled:bg-gray-700 flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              ) : (
                <>✓ Accept</>
              )}
            </button>
            <button
              onClick={onReject}
              disabled={loading}
              className="flex-1 py-2 bg-red-600 rounded-lg font-medium hover:bg-red-700 disabled:bg-gray-700"
            >
              ✕ Reject
            </button>
          </>
        ) : (
          <button
            onClick={onCancel}
            disabled={loading}
            className="w-full py-2 bg-gray-700 rounded-lg font-medium hover:bg-gray-600 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            ) : (
              <>🗑 Cancel Offer</>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
