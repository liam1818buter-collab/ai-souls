'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
import {
  SEED_QUESTS,
  Quest,
  QuestType,
  QuestDifficulty,
  QUEST_TYPE_LABELS,
  QUEST_DIFFICULTY_LABELS,
} from '@/services/quest';

const TYPE_FILTERS: { value: QuestType | 'all'; label: string; icon: string }[] = [
  { value: 'all', label: 'All', icon: '⚔️' },
  { value: 'combat', label: 'Combat', icon: '⚔️' },
  { value: 'escort', label: 'Escort', icon: '🛡️' },
  { value: 'defense', label: 'Defense', icon: '🏰' },
];

const DIFFICULTY_COLORS: Record<QuestDifficulty, { bg: string; text: string; border: string; badge: string }> = {
  peaceful: {
    bg: 'bg-green-50 dark:bg-green-900/20',
    text: 'text-green-700 dark:text-green-300',
    border: 'border-green-200 dark:border-green-800',
    badge: 'bg-green-100 dark:bg-green-800 text-green-800 dark:text-green-200',
  },
  normal: {
    bg: 'bg-yellow-50 dark:bg-yellow-900/20',
    text: 'text-yellow-700 dark:text-yellow-300',
    border: 'border-yellow-200 dark:border-yellow-800',
    badge: 'bg-yellow-100 dark:bg-yellow-800 text-yellow-800 dark:text-yellow-200',
  },
  hard: {
    bg: 'bg-red-50 dark:bg-red-900/20',
    text: 'text-red-700 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800',
    badge: 'bg-red-100 dark:bg-red-800 text-red-800 dark:text-red-200',
  },
};

const TYPE_ICONS: Record<QuestType, string> = {
  combat: '⚔️',
  escort: '🛡️',
  defense: '🏰',
};

export default function QuestPage() {
  const router = useRouter();
  const [character, setCharacter] = useState<Character | null>(null);
  const [hasActiveQuest, setHasActiveQuest] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<QuestType | 'all'>('all');
  const [embarkingQuestId, setEmbarkingQuestId] = useState<string | null>(null);

  // Check for character and active quest on mount
  useEffect(() => {
    async function checkCharacter() {
      try {
        // Get current user
        const { data: { user } } = await supabase.auth.getUser();
        
        if (!user) {
          // No user, redirect to home
          router.push('/');
          return;
        }

        // Check if user has a character
        const { data: characters, error } = await supabase
          .from('characters')
          .select('*')
          .eq('user_id', user.id)
          .limit(1);

        if (error) {
          console.error('Error fetching character:', error);
          setLoading(false);
          return;
        }

        if (!characters || characters.length === 0) {
          // No character, redirect to create
          router.push('/create');
          return;
        }

        const char = characters[0];
        setCharacter(char);

        // Check for active quest
        const { data: activeQuests, error: questError } = await supabase
          .from('quests_active')
          .select('id')
          .eq('character_id', char.id)
          .in('status', ['active', 'pending'])
          .limit(1);

        if (!questError && activeQuests && activeQuests.length > 0) {
          setHasActiveQuest(true);
        }
      } catch (error) {
        console.error('Error checking character:', error);
      } finally {
        setLoading(false);
      }
    }

    checkCharacter();
  }, [router]);

  // Filter quests
  const filteredQuests = SEED_QUESTS.filter((quest) => {
    if (filterType === 'all') return true;
    return quest.type === filterType;
  });

  // Handle embark
  const handleEmbark = async (quest: Quest) => {
    if (!character) {
      router.push('/create');
      return;
    }

    if (hasActiveQuest) {
      alert('You already have an active quest! Complete it before embarking on a new one.');
      return;
    }

    setEmbarkingQuestId(quest.id);

    try {
      // Create active quest record
      const { error } = await supabase.from('quests_active').insert({
        character_id: character.id,
        quest_id: quest.id,
        start_time: new Date().toISOString(),
        status: 'active',
        progress: 0,
      });

      if (error) {
        console.error('Error starting quest:', error);
        alert('Failed to start quest. Please try again.');
        return;
      }

      // Redirect to active quest page to track progress
      router.push('/quest/active');
    } catch (error) {
      console.error('Error embarking on quest:', error);
      alert('An error occurred. Please try again.');
    } finally {
      setEmbarkingQuestId(null);
    }
  };

  // Format duration
  const formatDuration = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                🗺️ Quest Board
              </h1>
              <p className="mt-2 text-gray-600 dark:text-gray-400">
                Choose your adventure wisely, {character?.name || 'Adventurer'}
              </p>
            </div>
            {character && (
              <div className="text-right hidden sm:block">
                <p className="text-sm text-gray-500 dark:text-gray-400">Character</p>
                <p className="font-semibold text-gray-900 dark:text-white">{character.name}</p>
                <p className="text-sm text-blue-600 dark:text-blue-400">{character.class}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Active Quest Warning */}
        {hasActiveQuest && (
          <div className="mb-8 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl">⚠️</span>
              <div>
                <h3 className="font-semibold text-yellow-800 dark:text-yellow-200">
                  You have an active quest!
                </h3>
                <p className="text-sm text-yellow-700 dark:text-yellow-300">
                  Complete your current quest before embarking on a new one.
                </p>
              </div>
              <Link
                href="/quest/active"
                className="ml-auto px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm font-medium"
              >
                View Active Quest →
              </Link>
            </div>
          </div>
        )}

        {/* Type Filters */}
        <div className="mb-8">
          <h2 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Filter by Type
          </h2>
          <div className="flex flex-wrap gap-2">
            {TYPE_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setFilterType(filter.value)}
                disabled={hasActiveQuest}
                className={`px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center gap-2 ${
                  filterType === filter.value
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                } ${hasActiveQuest ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <span>{filter.icon}</span>
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quests Grid */}
        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${hasActiveQuest ? 'opacity-50 pointer-events-none' : ''}`}>
          {filteredQuests.map((quest) => {
            const colors = DIFFICULTY_COLORS[quest.difficulty];
            const isEmbarking = embarkingQuestId === quest.id;

            return (
              <div
                key={quest.id}
                className={`rounded-xl border-2 ${colors.border} ${colors.bg} overflow-hidden transition-all duration-200 hover:shadow-lg hover:scale-[1.02]`}
              >
                {/* Quest Header */}
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-3xl">{TYPE_ICONS[quest.type]}</span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${colors.badge}`}
                    >
                      {QUEST_DIFFICULTY_LABELS[quest.difficulty]}
                    </span>
                  </div>

                  <h3 className={`text-xl font-bold ${colors.text} mb-2`}>
                    {quest.name}
                  </h3>

                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                    {quest.description}
                  </p>

                  {/* Quest Stats */}
                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-2 text-center">
                      <p className="text-xs text-gray-500 dark:text-gray-400">Type</p>
                      <p className="font-semibold text-gray-900 dark:text-white text-sm">
                        {QUEST_TYPE_LABELS[quest.type]}
                      </p>
                    </div>
                    <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-2 text-center">
                      <p className="text-xs text-gray-500 dark:text-gray-400">Duration</p>
                      <p className="font-semibold text-gray-900 dark:text-white text-sm">
                        {formatDuration(quest.durationMinutes)}
                      </p>
                    </div>
                    <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-2 text-center">
                      <p className="text-xs text-gray-500 dark:text-gray-400">Encounters</p>
                      <p className="font-semibold text-gray-900 dark:text-white text-sm">
                        {quest.encounters.length}
                      </p>
                    </div>
                  </div>

                  {/* Rewards */}
                  <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-3 mb-4">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Rewards</p>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1">
                        <span className="text-yellow-500">💰</span>
                        <span className="font-semibold text-gray-900 dark:text-white">
                          {quest.baseRewards.gold}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-purple-500">✨</span>
                        <span className="font-semibold text-gray-900 dark:text-white">
                          {quest.baseRewards.xp} XP
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Embark Button */}
                  <button
                    onClick={() => handleEmbark(quest)}
                    disabled={isEmbarking || hasActiveQuest}
                    className={`w-full py-3 px-4 rounded-lg font-semibold transition-all duration-200 ${
                      quest.difficulty === 'hard'
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : quest.difficulty === 'normal'
                        ? 'bg-yellow-600 hover:bg-yellow-700 text-white'
                        : 'bg-green-600 hover:bg-green-700 text-white'
                    } disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
                  >
                    {isEmbarking ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Embarking...
                      </>
                    ) : hasActiveQuest ? (
                      <>
                        <span>🔒</span>
                        Quest in Progress
                      </>
                    ) : (
                      <>
                        <span>🚀</span>
                        Embark
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty State */}
        {filteredQuests.length === 0 && (
          <div className="text-center py-16">
            <p className="text-4xl mb-4">📭</p>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
              No quests found
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              Try changing your filter to see more quests.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
