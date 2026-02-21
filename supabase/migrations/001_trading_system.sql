-- ============================================================================
-- AI Souls Trading System - Supabase Schema
-- ============================================================================

-- ============================================================================
-- Items Table (Master List)
-- ============================================================================
CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('weapon', 'armor', 'accessory')),
    rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
    description TEXT NOT NULL DEFAULT '',
    stat_requirements JSONB NOT NULL DEFAULT '{}',
    stat_bonuses JSONB NOT NULL DEFAULT '{}',
    value INTEGER NOT NULL DEFAULT 0,
    icon TEXT NOT NULL DEFAULT '❓',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add comment for documentation
COMMENT ON TABLE items IS 'Master list of all available items in the game';
COMMENT ON COLUMN items.stat_requirements IS 'JSON object with required stats, e.g., {"STR": 10, "DEX": 5}';
COMMENT ON COLUMN items.stat_bonuses IS 'JSON object with stat bonuses, e.g., {"STR": 2, "VIT": 1}';

-- ============================================================================
-- Inventory Table (Character-Item Association)
-- ============================================================================
CREATE TABLE IF NOT EXISTS inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    equipped BOOLEAN NOT NULL DEFAULT FALSE,
    acquired_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure a character can't have duplicate unequipped items tracked separately
    -- (Each inventory row represents one instance of an item)
    UNIQUE(character_id, item_id, equipped)
);

-- Index for faster inventory lookups
CREATE INDEX IF NOT EXISTS idx_inventory_character ON inventory(character_id);
CREATE INDEX IF NOT EXISTS idx_inventory_item ON inventory(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_equipped ON inventory(equipped) WHERE equipped = TRUE;

COMMENT ON TABLE inventory IS 'Links characters to their owned items';

-- ============================================================================
-- Trade Offers Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS trade_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offerer_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    offered_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    requested_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Prevent self-trading
    CONSTRAINT no_self_trade CHECK (offerer_id != recipient_id)
);

-- Indexes for trade lookups
CREATE INDEX IF NOT EXISTS idx_trade_offerer ON trade_offers(offerer_id);
CREATE INDEX IF NOT EXISTS idx_trade_recipient ON trade_offers(recipient_id);
CREATE INDEX IF NOT EXISTS idx_trade_status ON trade_offers(status);
CREATE INDEX IF NOT EXISTS idx_trade_pending ON trade_offers(status) WHERE status = 'pending';

COMMENT ON TABLE trade_offers IS 'Stores pending and completed trade offers between characters';

-- ============================================================================
-- Trigger to Update updated_at on Trade Status Change
-- ============================================================================
CREATE OR REPLACE FUNCTION update_trade_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_trade_updated_at ON trade_offers;
CREATE TRIGGER trigger_update_trade_updated_at
    BEFORE UPDATE ON trade_offers
    FOR EACH ROW
    EXECUTE FUNCTION update_trade_updated_at();

-- ============================================================================
-- Function: Execute Trade (Atomic Transaction)
-- ============================================================================
-- This function performs the atomic item exchange
CREATE OR REPLACE FUNCTION execute_trade(
    p_trade_id UUID,
    p_recipient_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_trade RECORD;
    v_offerer_item UUID;
    v_recipient_item UUID;
BEGIN
    -- Get trade details and lock the row
    SELECT * INTO v_trade
    FROM trade_offers
    WHERE id = p_trade_id
    AND status = 'pending'
    AND recipient_id = p_recipient_id
    FOR UPDATE;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Trade not found, already processed, or not authorized';
    END IF;
    
    -- Verify offerer still has the item (not equipped)
    SELECT id INTO v_offerer_item
    FROM inventory
    WHERE character_id = v_trade.offerer_id
    AND item_id = v_trade.offered_item_id
    AND equipped = FALSE;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Offerer no longer has the offered item or it is equipped';
    END IF;
    
    -- Verify recipient still has the requested item (not equipped)
    SELECT id INTO v_recipient_item
    FROM inventory
    WHERE character_id = v_trade.recipient_id
    AND item_id = v_trade.requested_item_id
    AND equipped = FALSE;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recipient no longer has the requested item or it is equipped';
    END IF;
    
    -- Remove offered item from offerer
    DELETE FROM inventory
    WHERE id = v_offerer_item;
    
    -- Remove requested item from recipient
    DELETE FROM inventory
    WHERE id = v_recipient_item;
    
    -- Give offered item to recipient
    INSERT INTO inventory (character_id, item_id, equipped)
    VALUES (v_trade.recipient_id, v_trade.offered_item_id, FALSE);
    
    -- Give requested item to offerer
    INSERT INTO inventory (character_id, item_id, equipped)
    VALUES (v_trade.offerer_id, v_trade.requested_item_id, FALSE);
    
    -- Update trade status
    UPDATE trade_offers
    SET status = 'accepted',
        updated_at = NOW()
    WHERE id = p_trade_id;
    
    RETURN TRUE;
    
EXCEPTION
    WHEN OTHERS THEN
        -- Transaction will automatically rollback
        RAISE;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION execute_trade IS 'Atomically executes a trade between two characters';

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on tables
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_offers ENABLE ROW LEVEL SECURITY;

-- Items: Everyone can read (master list)
CREATE POLICY items_select_all ON items
    FOR SELECT USING (TRUE);

-- Inventory: Characters can only see their own inventory
CREATE POLICY inventory_select_own ON inventory
    FOR SELECT USING (
        character_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

-- Inventory: Can only modify own inventory
CREATE POLICY inventory_insert_own ON inventory
    FOR INSERT WITH CHECK (
        character_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

CREATE POLICY inventory_update_own ON inventory
    FOR UPDATE USING (
        character_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

CREATE POLICY inventory_delete_own ON inventory
    FOR DELETE USING (
        character_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

-- Trade Offers: Can see trades you're involved in
CREATE POLICY trade_select_involved ON trade_offers
    FOR SELECT USING (
        offerer_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
        OR
        recipient_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

-- Trade Offers: Can only create offers as offerer
CREATE POLICY trade_insert_offerer ON trade_offers
    FOR INSERT WITH CHECK (
        offerer_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

-- Trade Offers: Can only update own trades (accept/reject/cancel)
CREATE POLICY trade_update_involved ON trade_offers
    FOR UPDATE USING (
        offerer_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
        OR
        recipient_id IN (
            SELECT id FROM characters WHERE user_id = auth.uid()
        )
    );

-- ============================================================================
-- Seed Items Data (20 Items)
-- ============================================================================

-- Common Items (8)
INSERT INTO items (id, name, type, rarity, description, stat_requirements, stat_bonuses, value, icon) VALUES
('rusty-dagger', 'Rusty Dagger', 'weapon', 'common', 'An old dagger that has seen better days.', '{"STR": 5, "DEX": 5}', '{"STR": 1, "DEX": 2}', 15, '🗡️'),
('wooden-staff', 'Wooden Staff', 'weapon', 'common', 'A simple staff carved from oak.', '{"INT": 5}', '{"INT": 2}', 12, '🪄'),
('practice-sword', 'Practice Sword', 'weapon', 'common', 'A blunt training sword. Good for beginners.', '{"STR": 8}', '{"STR": 2}', 20, '⚔️'),
('worn-leather', 'Worn Leather Armor', 'armor', 'common', 'Tattered leather armor, patched many times.', '{"VIT": 5}', '{"VIT": 2}', 18, '🦺'),
('cloth-robe', 'Apprentice Robe', 'armor', 'common', 'Standard robes for magic students.', '{"INT": 3}', '{"INT": 1, "VIT": 1}', 10, '👘'),
('wooden-shield', 'Wooden Shield', 'armor', 'common', 'A basic wooden shield. Provides minimal protection.', '{"STR": 5, "VIT": 5}', '{"VIT": 3}', 15, '🛡️'),
('copper-ring', 'Copper Ring', 'accessory', 'common', 'A simple copper band.', '{}', '{"INT": 1}', 8, '💍'),
('leather-belt', 'Leather Belt', 'accessory', 'common', 'A sturdy belt for holding equipment.', '{"STR": 3}', '{"STR": 1}', 10, '🎽')
ON CONFLICT (id) DO NOTHING;

-- Rare Items (7)
INSERT INTO items (id, name, type, rarity, description, stat_requirements, stat_bonuses, value, icon) VALUES
('fine-steel-sword', 'Fine Steel Sword', 'weapon', 'rare', 'A well-crafted sword forged from quality steel.', '{"STR": 12, "DEX": 8}', '{"STR": 4, "DEX": 2}', 150, '⚔️'),
('hunter-bow', 'Hunter''s Bow', 'weapon', 'rare', 'A reliable bow used by skilled hunters.', '{"DEX": 15}', '{"DEX": 5}', 140, '🏹'),
('mystic-wand', 'Mystic Wand', 'weapon', 'rare', 'A wand infused with minor magical properties.', '{"INT": 12}', '{"INT": 4}', 160, '🪄'),
('chainmail', 'Chainmail Vest', 'armor', 'rare', 'Interlocking metal rings provide solid protection.', '{"STR": 10, "VIT": 10}', '{"VIT": 5, "STR": 1}', 180, '🦺'),
('mage-robe', 'Mage''s Embroidered Robe', 'armor', 'rare', 'Robes woven with enchanted thread.', '{"INT": 10, "VIT": 5}', '{"INT": 3, "VIT": 2}', 150, '👘'),
('silver-amulet', 'Silver Amulet', 'accessory', 'rare', 'An amulet blessed with protective magic.', '{"VIT": 8}', '{"VIT": 3, "STR": 1}', 120, '📿'),
('agile-boots', 'Boots of Swiftness', 'accessory', 'rare', 'Light boots that enhance movement.', '{"DEX": 10}', '{"DEX": 4}', 130, '👢')
ON CONFLICT (id) DO NOTHING;

-- Epic Items (4)
INSERT INTO items (id, name, type, rarity, description, stat_requirements, stat_bonuses, value, icon) VALUES
('flame-tongue', 'Flame Tongue', 'weapon', 'epic', 'A blade that burns with eternal fire.', '{"STR": 18, "DEX": 12}', '{"STR": 6, "DEX": 3, "INT": 2}', 800, '🔥'),
('frost-staff', 'Staff of Eternal Frost', 'weapon', 'epic', 'Freezes the air around it with magical cold.', '{"INT": 20}', '{"INT": 8, "DEX": 2}', 850, '❄️'),
('dragon-scale', 'Dragon Scale Armor', 'armor', 'epic', 'Crafted from the scales of an ancient dragon.', '{"STR": 15, "VIT": 20}', '{"VIT": 8, "STR": 3, "DEX": 1}', 900, '🐉'),
('philosopher-stone', 'Philosopher''s Stone', 'accessory', 'epic', 'An alchemical wonder that enhances all abilities.', '{"INT": 15, "VIT": 10}', '{"STR": 2, "DEX": 2, "INT": 3, "VIT": 3}', 750, '💎')
ON CONFLICT (id) DO NOTHING;

-- Legendary Item (1)
INSERT INTO items (id, name, type, rarity, description, stat_requirements, stat_bonuses, value, icon) VALUES
('excalibur', 'Excalibur', 'weapon', 'legendary', 'The legendary sword of kings. Grants immense power to the worthy.', '{"STR": 25, "DEX": 20, "VIT": 20, "INT": 15}', '{"STR": 10, "DEX": 8, "INT": 5, "VIT": 7}', 5000, '👑')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Views for Convenience
-- ============================================================================

-- View: Character Inventory with Item Details
CREATE OR REPLACE VIEW character_inventory_view AS
SELECT 
    i.id AS inventory_id,
    i.character_id,
    i.equipped,
    i.acquired_at,
    it.id AS item_id,
    it.name AS item_name,
    it.type AS item_type,
    it.rarity,
    it.description,
    it.stat_requirements,
    it.stat_bonuses,
    it.value,
    it.icon
FROM inventory i
JOIN items it ON i.item_id = it.id;

-- View: Active Trades with Details
CREATE OR REPLACE VIEW active_trades_view AS
SELECT 
    t.id AS trade_id,
    t.status,
    t.created_at,
    t.updated_at,
    o.id AS offerer_id,
    o.name AS offerer_name,
    r.id AS recipient_id,
    r.name AS recipient_name,
    oi.id AS offered_item_id,
    oi.name AS offered_item_name,
    oi.rarity AS offered_item_rarity,
    oi.icon AS offered_item_icon,
    ri.id AS requested_item_id,
    ri.name AS requested_item_name,
    ri.rarity AS requested_item_rarity,
    ri.icon AS requested_item_icon
FROM trade_offers t
JOIN characters o ON t.offerer_id = o.id
JOIN characters r ON t.recipient_id = r.id
JOIN items oi ON t.offered_item_id = oi.id
JOIN items ri ON t.requested_item_id = ri.id
WHERE t.status = 'pending';
