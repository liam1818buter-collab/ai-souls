import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getQuestById, calculateQuestProgress, getRemainingMinutes } from '@/services/quest';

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

    // Get the quest definition
    const quest = getQuestById(activeQuest.quest_id);
    if (!quest) {
      return NextResponse.json(
        { error: 'Quest definition not found' },
        { status: 404 }
      );
    }

    // Calculate current progress
    const progress = calculateQuestProgress(
      activeQuest.start_time,
      quest.durationMinutes
    );

    // Calculate remaining time
    const remainingMinutes = getRemainingMinutes(
      activeQuest.start_time,
      quest.durationMinutes
    );

    // Check if quest should be marked as pending (ready to resolve)
    const isPending = progress >= 100;
    let newStatus = activeQuest.status;
    
    if (isPending && activeQuest.status === 'active') {
      newStatus = 'pending';
    }

    // Update the quest progress in database
    const { error: updateError } = await supabase
      .from('quests_active')
      .update({
        progress,
        status: newStatus,
      })
      .eq('id', activeQuestId);

    if (updateError) {
      console.error('Error updating quest progress:', updateError);
      return NextResponse.json(
        { error: 'Failed to update quest progress' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      progress,
      remainingMinutes,
      isPending,
      status: newStatus,
    });
  } catch (error) {
    console.error('Quest progress update error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
