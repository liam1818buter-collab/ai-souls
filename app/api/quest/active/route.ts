import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getQuestById, calculateQuestProgress, getRemainingMinutes } from '@/services/quest';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const characterId = searchParams.get('characterId');

    if (!characterId) {
      return NextResponse.json(
        { error: 'Missing characterId parameter' },
        { status: 400 }
      );
    }

    // Get the active quest for this character
    const { data: activeQuest, error } = await supabase
      .from('quests_active')
      .select('*')
      .eq('character_id', characterId)
      .in('status', ['active', 'pending'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No active quest found
        return NextResponse.json({ activeQuest: null });
      }
      console.error('Error fetching active quest:', error);
      return NextResponse.json(
        { error: 'Failed to fetch active quest' },
        { status: 500 }
      );
    }

    if (!activeQuest) {
      return NextResponse.json({ activeQuest: null });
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

    // Update progress in database if it has changed significantly
    if (Math.abs(progress - (activeQuest.progress || 0)) > 1) {
      await supabase
        .from('quests_active')
        .update({ progress })
        .eq('id', activeQuest.id);
    }

    // Check if quest should be marked as pending (ready to resolve)
    const isPending = progress >= 100;
    if (isPending && activeQuest.status === 'active') {
      await supabase
        .from('quests_active')
        .update({ status: 'pending' })
        .eq('id', activeQuest.id);
      activeQuest.status = 'pending';
    }

    return NextResponse.json({
      activeQuest: {
        ...activeQuest,
        progress,
        remainingMinutes,
        isPending,
      },
      quest,
    });
  } catch (error) {
    console.error('Get active quest error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
