'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
// Notifications temporarily disabled
// import {
//   initNotifications,
//   notifyQuestComplete,
//   notifyCharacterDeath,
//   getNotificationStatus,
// } from '@/lib/notifications';
import {
  Quest,
  QuestOutcome,
  calculateQuestProgress,
  getRemainingMinutes,
  QUEST_DIFFICULTY_LABELS,
} from '@/services/quest';

interface ActiveQuestData {
  id: string;
  quest_id: string;
  character_id: string;
  start_time: string;
  status: 'active' | 'pending' | 'completed' | 'failed';
  progress: number;
  completed_at?: string;
  rewards?: { xp: number; gold: number };
}

interface EncounterResult {
  encounterId: string;
  success: boolean;
  roll: number;
  statUsed: string;
}

const DIFFICULTY_COLORS: Record<string, { bg: string; text: string; border: string; badge: string; button: string }> = {
  peaceful: {
    bg: 'bg-green-50 dark:bg-green-900/20',
    text: 'text-green-700 dark:text-green-300',
    border: 'border-green-200 dark:border-green-800',
    badge: 'bg-green-100 dark:bg-green-800 text-green-800 dark:text-green-200',
    button: 'bg-green-600 hover:bg-green-700',
  },
  normal: {
    bg: 'bg-yellow-50 dark:bg-yellow-900/20',
    text: 'text-yellow-700 dark:text-yellow-300',
    border: 'border-yellow-200 dark:border-yellow-800',
    badge: 'bg-yellow-100 dark:bg-yellow-800 text-yellow-800 dark:text-yellow-200',
    button: 'bg-yellow-600 hover:bg-yellow-700',
  },
  hard: {
    bg: 'bg-red-50 dark:bg-red-900/20',
    text: 'text-red-700 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800',
    badge: 'bg-red-100 dark:bg-red-800 text-red-800 dark:text-red-200',
    button: 'bg-red-600 hover:bg-red-700',
  },
};

const TYPE_ICONS: Record<string, string> = {
  combat: '⚔️',
  escort: '🛡️',
  defense: '🏰',
};

export default function ActiveQuestPage() {
  const router = useRouter();
  const [character, setCharacter] = useState<Character | null>(null);
  const [activeQuest, setActiveQuest] = useState<ActiveQuestData | null>(null);
  const [quest, setQuest] = useState<Quest | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [remainingMinutes, setRemainingMinutes] = useState(0);
  const [isResolving, setIsResolving] = useState(false);
  const [resolution, setResolution] = useState<{
    outcome: QuestOutcome;
    encounterResults: EncounterResult[];
  } | null>(null);
  const [showResolution, setShowResolution] = useState(false);

  // Initialize notifications on mount (temporarily disabled)
  useEffect(() => {
    // initNotifications();

    // Request notification permission after user interaction
    // const requestPermissionOnInteraction = () => {
    //   const status = getNotificationStatus();
    //   if (status.supported && status.permission === 'default') {
    //     import('@/lib/notifications').then((mod) => mod.requestPermission());
    //   }
    // };

    // window.addEventListener('click', requestPermissionOnInteraction, { once: true });
    // Notifications disabled for MVP
    return;

    return () => {
      window.removeEventListener('click', requestPermissionOnInteraction);
    };
  }, []);

  // Fetch character and active quest
  const loadData = useCallback(async () => {
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push('/');
        return;
      }

      // Get character
      const { data: characters, error: charError } = await supabase
        .from('characters')
        .select('*')
        .eq('user_id', user.id)
        .limit(1);

      if (charError || !characters || characters.length === 0) {
        router.push('/create');
        return;
      }

      const char = characters[0];
      setCharacter(char);

      // Get active quest from API
      const response = await fetch(`/api/quest/active?characterId=${char.id}`);
      const data = await response.json();

      if (!response.ok) {
        console.error('Error fetching active quest:', data.error);
        setLoading(false);
        return;
      }

      if (!data.activeQuest) {
        // No active quest, redirect to quest board
        router.push('/quest');
        return;
      }

      setActiveQuest(data.activeQuest);
      setQuest(data.quest);
      setProgress(data.activeQuest.progress);
      setRemainingMinutes(data.activeQuest.remainingMinutes);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time progress updates
  useEffect(() => {
    if (!activeQuest || !quest || activeQuest.status !== 'active') return;

    const interval = setInterval(() => {
      const newProgress = calculateQuestProgress(
        activeQuest.start_time,
        quest.durationMinutes
      );
      const newRemaining = getRemainingMinutes(
        activeQuest.start_time,
        quest.durationMinutes
      );

      setProgress(newProgress);
      setRemainingMinutes(newRemaining);

      // If quest completes, update status
      if (newProgress >= 100 && activeQuest.status === 'active') {
        setActiveQuest({ ...activeQuest, status: 'pending' });
        // Sync with server
        fetch('/api/quest/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            characterId: character?.id,
            activeQuestId: activeQuest.id,
          }),
        });
      }
    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, [activeQuest, quest, character]);

  // Format remaining time
  const formatRemainingTime = (minutes: number): string => {
    if (minutes <= 0) return 'Ready to resolve!';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const secs = Math.floor((minutes * 60) % 60);
    
    if (hours > 0) {
      return `${hours}h ${mins}m ${secs}s`;
    }
    return `${mins}m ${secs}s`;
  };

  // Handle quest resolution
  const handleResolve = async () => {
    if (!character || !activeQuest) return;

    setIsResolving(true);

    try {
      const response = await fetch('/api/quest/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId: character.id,
          activeQuestId: activeQuest.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('Error resolving quest:', data.error);
        alert('Failed to resolve quest. Please try again.');
        return;
      }

      setResolution({
        outcome: data.outcome,
        encounterResults: data.outcome.success
          ? data.outcome.successfulEncounters
          : [],
      });
      setShowResolution(true);

      // Update local state
      setActiveQuest({
        ...activeQuest,
        status: data.outcome.success ? 'completed' : 'failed',
        rewards: data.rewards,
      });

      // Trigger notifications based on quest outcome (temporarily disabled)
      // if (data.outcome.characterDied) {
      //   notifyCharacterDeath(character.id || '', character.name);
      // } else {
      //   notifyQuestComplete(
      //     activeQuest.quest_id,
      //     quest?.name || 'Unknown Quest',
      //     data.outcome.success
      //   );
      // }

      // Refresh character data
      const { data: charData } = await supabase
        .from('characters')
        .select('*')
        .eq('id', character.id)
        .single();
      
      if (charData) {
        setCharacter(charData);
      }
    } catch (error) {
      console.error('Error resolving quest:', error);
      alert('An error occurred. Please try again.');
    } finally {
      setIsResolving(false);
    }
  };

  // Get encounter status
  const getEncounterStatus = (index: number): 'completed' | 'current' | 'pending' => {
    if (!quest) return 'pending';
    
    const encounterProgress = (index + 1) / quest.encounters.length * 100;
    
    if (progress >= encounterProgress) return 'completed';
    if (progress >= (index / quest.encounters.length * 100)) return 'current';
    return 'pending';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading quest...</p>
        </div>
      </div>
    );
  }

  if (!quest || !activeQuest) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-4xl mb-4">🗺️</p>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            No Active Quest
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            You don&apos;t have an active quest.
          </p>
          <Link
            href="/quest"
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Find a Quest
          </Link>
        </div>
      </div>
    );
  }

  const colors = DIFFICULTY_COLORS[quest.difficulty];
  const isComplete = progress >= 100;
  const canResolve = activeQuest.status === 'pending' || isComplete;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <Link
                href="/estate"
                className="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-2 inline-block"
              >
                ← Back to Estate
              </Link>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                Active Quest
              </h1>
            </div>
            {character && (
              <div className="text-right hidden sm:block">
                <p className="text-sm text-gray-500 dark:text-gray-400">Character</p>
                <p className="font-semibold text-gray-900 dark:text-white">{character.name}</p>
                <div className="flex gap-3 text-sm mt-1">
                  <span className="text-yellow-600 dark:text-yellow-400">💰 {character.gold || 0}</span>
                  <span className="text-purple-600 dark:text-purple-400">✨ {character.xp || 0} XP</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Quest Card */}
        <div className={`rounded-xl border-2 ${colors.border} ${colors.bg} overflow-hidden mb-8`}>
          <div className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <span className="text-4xl">{TYPE_ICONS[quest.type]}</span>
                <div>
                  <h2 className={`text-2xl font-bold ${colors.text}`}>{quest.name}</h2>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{quest.description}</p>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-sm font-semibold ${colors.badge}`}>
                {QUEST_DIFFICULTY_LABELS[quest.difficulty]}
              </span>
            </div>

            {/* Progress Section */}
            <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-4 mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Quest Progress
                </span>
                <span className="text-sm font-bold text-gray-900 dark:text-white">
                  {Math.floor(progress)}%
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-4 overflow-hidden">
                <div
                  className={`h-full transition-all duration-1000 ${
                    isComplete
                      ? 'bg-green-500'
                      : quest.difficulty === 'hard'
                      ? 'bg-red-500'
                      : quest.difficulty === 'normal'
                      ? 'bg-yellow-500'
                      : 'bg-green-500'
                  }`}
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>
              <div className="mt-2 text-center">
                <span className="text-lg font-mono font-semibold text-gray-700 dark:text-gray-300">
                  {formatRemainingTime(remainingMinutes)}
                </span>
              </div>
            </div>

            {/* Resolve Button */}
            {canResolve && !showResolution && (
              <button
                onClick={handleResolve}
                disabled={isResolving}
                className={`w-full py-4 px-6 rounded-lg font-bold text-white text-lg transition-all duration-200 ${colors.button} disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
              >
                {isResolving ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    Resolving Quest...
                  </>
                ) : (
                  <>
                    <span>🎲</span>
                    Resolve Quest
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Encounters List */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
            Encounters ({quest.encounters.length})
          </h3>
          <div className="space-y-4">
            {quest.encounters.map((encounter, index) => {
              const status = getEncounterStatus(index);
              
              return (
                <div
                  key={encounter.id}
                  className={`flex items-center gap-4 p-4 rounded-lg border ${
                    status === 'completed'
                      ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                      : status === 'current'
                      ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-700 animate-pulse'
                      : 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                    status === 'completed'
                      ? 'bg-green-500 text-white'
                      : status === 'current'
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-300 dark:bg-gray-600 text-gray-600 dark:text-gray-400'
                  }`}>
                    {status === 'completed' ? '✓' : index + 1}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900 dark:text-white">
                      {encounter.name}
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      {encounter.description}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      status === 'completed'
                        ? 'text-green-700 dark:text-green-300'
                        : status === 'current'
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}>
                      {status === 'completed' ? 'Completed' : status === 'current' ? 'In Progress' : 'Pending'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rewards Preview */}
        <div className="mt-6 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
            Potential Rewards
          </h3>
          <div className="flex gap-6">
            <div className="flex items-center gap-2">
              <span className="text-2xl">💰</span>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Gold</p>
                <p className="font-bold text-gray-900 dark:text-white">{quest.baseRewards.gold}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">✨</span>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">XP</p>
                <p className="font-bold text-gray-900 dark:text-white">{quest.baseRewards.xp}</p>
              </div>
            </div>
          </div>
          {quest.difficulty !== 'peaceful' && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">
              ⚠️ Death penalty applies on hard failure. You will lose unspent rewards.
            </p>
          )}
        </div>
      </div>

      {/* Resolution Modal */}
      {showResolution && resolution && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <h2 className={`text-2xl font-bold mb-4 ${
              resolution.outcome.characterDied
                ? 'text-red-600'
                : resolution.outcome.success
                ? 'text-green-600'
                : 'text-yellow-600'
            }`}>
              {resolution.outcome.characterDied
                ? '💀 Quest Failed - Character Died'
                : resolution.outcome.success
                ? '🎉 Quest Complete!'
                : '❌ Quest Failed'}
            </h2>

            <p className="text-gray-700 dark:text-gray-300 mb-6">
              {resolution.outcome.message}
            </p>

            {/* Encounter Results */}
            <div className="mb-6">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                Encounter Results ({resolution.outcome.successfulEncounters}/{resolution.outcome.totalEncounters} succeeded)
              </h3>
              <div className="space-y-2">
                {quest.encounters.map((encounter, index) => {
                  // Simulate encounter results based on overall outcome
                  const encounterSuccess = index < resolution.outcome.successfulEncounters;
                  
                  return (
                    <div
                      key={encounter.id}
                      className={`flex items-center gap-3 p-3 rounded-lg ${
                        encounterSuccess
                          ? 'bg-green-50 dark:bg-green-900/20'
                          : 'bg-red-50 dark:bg-red-900/20'
                      }`}
                    >
                      <span className={encounterSuccess ? 'text-green-500' : 'text-red-500'}>
                        {encounterSuccess ? '✓' : '✗'}
                      </span>
                      <span className="text-gray-700 dark:text-gray-300">{encounter.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rewards */}
            {!resolution.outcome.characterDied && (
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 mb-6">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Rewards Earned</h3>
                <div className="flex gap-6">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">💰</span>
                    <span className="font-bold text-gray-900 dark:text-white">
                      +{resolution.outcome.rewards.gold} Gold
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">✨</span>
                    <span className="font-bold text-gray-900 dark:text-white">
                      +{resolution.outcome.rewards.xp} XP
                    </span>
                  </div>
                </div>
              </div>
            )}

            {resolution.outcome.characterDied && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
                <p className="text-red-700 dark:text-red-300 text-sm">
                  💀 Death Penalty: All unspent quest rewards have been lost. Your character and gear are preserved.
                </p>
              </div>
            )}

            <button
              onClick={() => router.push('/estate')}
              className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
            >
              Return to Estate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
