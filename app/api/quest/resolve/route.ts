import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getQuestById, completeQuest, QuestOutcome } from '@/services/quest';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { characterId, activeQuestId } = body;

    if (!characterId || !activeQuestId) {
      return NextResponse.json(
        { error: 'Missing required fields: characterId, activeQuestId' },
        { status: 400 }
      );
    }

    // Get the active quest record
    const { data: activeQuest, error: questError } = await supabase
      .from('quests_active')
      .select('*')
      .eq('id', activeQuestId)
      .eq('character_id', characterId)
      .single();

    if (questError || !activeQuest) {
      return NextResponse.json(
        { error: 'Active quest not found' },
        { status: 404 }
      );
    }

    // Check if quest is already completed/failed
    if (activeQuest.status === 'completed' || activeQuest.status === 'failed') {
      return NextResponse.json(
        { error: 'Quest already resolved' },
        { status: 400 }
      );
    }

    // Get the quest definition
    const quest = getQuestById(activeQuest.quest_id);
    if (!quest) {
      return NextResponse.json(
        { error: 'Quest definition not found' },
        { status: 404 }
      );
    }

    // Get character stats
    const { data: character, error: charError } = await supabase
      .from('characters')
      .select('*')
      .eq('id', characterId)
      .single();

    if (charError || !character) {
      return NextResponse.json(
        { error: 'Character not found' },
        { status: 404 }
      );
    }

    // Simulate the quest encounters
    const outcome: QuestOutcome = completeQuest(quest, character.stats);

    // Update active quest record
    const { error: updateError } = await supabase
      .from('quests_active')
      .update({
        status: outcome.success ? 'completed' : 'failed',
        completed_at: new Date().toISOString(),
        rewards: outcome.rewards,
        progress: 100,
      })
      .eq('id', activeQuestId);

    if (updateError) {
      console.error('Error updating quest:', updateError);
      return NextResponse.json(
        { error: 'Failed to update quest status' },
        { status: 500 }
      );
    }

    // Award rewards to character (unless they died)
    if (!outcome.characterDied) {
      const newXp = (character.xp || 0) + outcome.rewards.xp;
      const newGold = (character.gold || 0) + outcome.rewards.gold;

      const { error: charUpdateError } = await supabase
        .from('characters')
        .update({
          xp: newXp,
          gold: newGold,
        })
        .eq('id', characterId);

      if (charUpdateError) {
        console.error('Error updating character:', charUpdateError);
        // Don't fail the request - quest is still resolved
      }
    } else {
      // Death penalty - reset unspent rewards (but keep gear/character)
      // In this simple version, we just don't award the quest rewards
      // Character keeps existing XP/Gold they had before
    }

    return NextResponse.json({
      success: true,
      outcome,
      rewards: outcome.rewards,
      characterDied: outcome.characterDied,
    });
  } catch (error) {
    console.error('Quest resolve error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
