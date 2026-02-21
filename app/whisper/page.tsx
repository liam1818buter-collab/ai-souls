'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
import {
  Whisper,
  WhisperHistoryResponse,
  sendWhisper,
  getWhisperHistory,
  formatCooldown,
  calculateWhisperBonusXP,
} from '@/services';

export default function WhisperPage() {
  const router = useRouter();
  const [character, setCharacter] = useState<Character | null>(null);
  const [history, setHistory] = useState<WhisperHistoryResponse | null>(null);
  const [whisperText, setWhisperText] = useState('');
  const [previewBonus, setPreviewBonus] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  // Load character and whisper history
  useEffect(() => {
    loadData();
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

      // Load whisper history
      const whisperData = await getWhisperHistory(char.id!);
      setHistory(whisperData);
      setCountdown(whisperData.cooldownRemaining);
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Failed to load whisper data');
    } finally {
      setLoading(false);
    }
  }

  // Countdown timer effect
  useEffect(() => {
    if (countdown <= 0) return;

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          // Refresh data when cooldown ends
          if (history && !history.canSendWhisper) {
            loadData();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [countdown, history]);

  // Calculate XP bonus preview as user types
  useEffect(() => {
    if (!character || !whisperText.trim()) {
      setPreviewBonus(0);
      return;
    }

    const bonus = calculateWhisperBonusXP(whisperText, {
      aggressiveDefensive: character.personality.aggressiveDefensive,
      honorablePragmatic: character.personality.honorablePragmatic,
      cautiousReckless: character.personality.cautiousReckless,
    });
    setPreviewBonus(bonus);
  }, [whisperText, character]);

  // Handle sending whisper
  async function handleSendWhisper(e: React.FormEvent) {
    e.preventDefault();
    if (!character || !whisperText.trim()) return;

    setSending(true);
    setError(null);
    setSuccess(null);

    const result = await sendWhisper(character.id!, whisperText.trim(), {
      aggressiveDefensive: character.personality.aggressiveDefensive,
      honorablePragmatic: character.personality.honorablePragmatic,
      cautiousReckless: character.personality.cautiousReckless,
    });

    if (result.success) {
      setSuccess(`Whisper sent! +${result.whisper?.xp_bonus || 0} XP bonus`);
      setWhisperText('');
      // Refresh history
      const whisperData = await getWhisperHistory(character.id!);
      setHistory(whisperData);
      setCountdown(whisperData.cooldownRemaining);
    } else {
      setError(result.error || 'Failed to send whisper');
      if (result.cooldownRemaining) {
        setCountdown(result.cooldownRemaining);
      }
    }

    setSending(false);
  }

  // Format date for display
  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // Get bonus color based on amount
  function getBonusColor(bonus: number): string {
    if (bonus >= 75) return 'text-purple-400';
    if (bonus >= 50) return 'text-blue-400';
    if (bonus >= 25) return 'text-green-400';
    return 'text-gray-400';
  }

  // Get bonus label
  function getBonusLabel(bonus: number): string {
    if (bonus >= 75) return 'Legendary';
    if (bonus >= 50) return 'Epic';
    if (bonus >= 25) return 'Rare';
    if (bonus > 0) return 'Common';
    return 'No Conflict';
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500 mx-auto"></div>
          <p className="mt-4 text-gray-400">Connecting to the ethereal realm...</p>
        </div>
      </div>
    );
  }

  const canSend = history?.canSendWhisper ?? true;
  const charCount = whisperText.length;
  const maxChars = 280;

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">💨 The Whispering Void</h1>
              <p className="mt-2 text-gray-400">
                Send cryptic whispers to {character?.name}&apos;s soul
              </p>
            </div>
            {character && (
              <div className="text-right">
                <p className="text-sm text-gray-400">Character</p>
                <p className="font-semibold">{character.name}</p>
                <p className="text-sm text-purple-400">{character.class}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Cooldown Banner */}
        {!canSend && countdown > 0 && (
          <div className="mb-6 p-4 bg-amber-900/30 border border-amber-700 rounded-lg">
            <div className="flex items-center gap-3">
              <span className="text-2xl">⏳</span>
              <div>
                <p className="font-semibold text-amber-400">Whisper Cooldown Active</p>
                <p className="text-sm text-amber-300/80">
                  You must wait <span className="font-mono font-bold">{formatCooldown(countdown)}</span> before sending another whisper
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Ready Banner */}
        {canSend && (
          <div className="mb-6 p-4 bg-green-900/30 border border-green-700 rounded-lg">
            <div className="flex items-center gap-3">
              <span className="text-2xl">✨</span>
              <div>
                <p className="font-semibold text-green-400">The Void Listens</p>
                <p className="text-sm text-green-300/80">
                  You may send a whisper to your character&apos;s soul
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Send Whisper Form */}
        <div className="bg-gray-800 rounded-lg p-6 mb-8 border border-gray-700">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <span>🌑</span>
            Send a Whisper
          </h2>

          <form onSubmit={handleSendWhisper} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Your whisper to {character?.name}
              </label>
              <textarea
                value={whisperText}
                onChange={(e) => setWhisperText(e.target.value.slice(0, maxChars))}
                disabled={!canSend || sending}
                placeholder={canSend 
                  ? "Speak into the void... What guidance or temptation do you offer?" 
                  : "The void is not yet ready to hear you again..."
                }
                className="w-full p-4 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-600 resize-none focus:outline-none focus:border-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                rows={4}
              />
              <div className="flex justify-between mt-2 text-sm">
                <span className={`${charCount > maxChars * 0.8 ? 'text-amber-400' : 'text-gray-500'}`}>
                  {charCount}/{maxChars} characters
                </span>
                {charCount > 0 && charCount < 50 && (
                  <span className="text-purple-400">+10 XP bonus for cryptic brevity</span>
                )}
              </div>
            </div>

            {/* XP Bonus Preview */}
            {whisperText.trim() && canSend && (
              <div className="p-4 bg-gray-900 rounded-lg border border-gray-700">
                <p className="text-sm text-gray-400 mb-2">XP Bonus Preview</p>
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          previewBonus >= 75 ? 'bg-purple-500' :
                          previewBonus >= 50 ? 'bg-blue-500' :
                          previewBonus >= 25 ? 'bg-green-500' :
                          'bg-gray-500'
                        }`}
                        style={{ width: `${previewBonus}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`text-2xl font-bold ${getBonusColor(previewBonus)}`}>
                      +{previewBonus}
                    </span>
                    <span className="text-xs text-gray-500 ml-2">XP</span>
                  </div>
                </div>
                <p className={`text-sm mt-2 ${getBonusColor(previewBonus)}`}>
                  {getBonusLabel(previewBonus)}
                  {previewBonus > 0 && ' - Your words challenge their nature'}
                </p>
              </div>
            )}

            {/* Personality Hints */}
            {character && (
              <div className="p-3 bg-gray-900/50 rounded-lg text-xs text-gray-500">
                <p className="mb-1">💡 Whisper keywords that conflict with {character.name}&apos;s personality grant bonus XP:</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {character.personality.aggressiveDefensive > 60 ? (
                    <span className="px-2 py-1 bg-red-900/30 rounded">Aggressive soul - try &quot;defend&quot;, &quot;protect&quot;, &quot;retreat&quot;</span>
                  ) : (
                    <span className="px-2 py-1 bg-blue-900/30 rounded">Defensive soul - try &quot;attack&quot;, &quot;fight&quot;, &quot;charge&quot;</span>
                  )}
                  {character.personality.honorablePragmatic > 60 ? (
                    <span className="px-2 py-1 bg-yellow-900/30 rounded">Pragmatic soul - try &quot;honor&quot;, &quot;fair&quot;, &quot;dignity&quot;</span>
                  ) : (
                    <span className="px-2 py-1 bg-green-900/30 rounded">Honorable soul - try &quot;sneak&quot;, &quot;trick&quot;, &quot;ambush&quot;</span>
                  )}
                  {character.personality.cautiousReckless > 60 ? (
                    <span className="px-2 py-1 bg-purple-900/30 rounded">Reckless soul - try &quot;wait&quot;, &quot;plan&quot;, &quot;scout&quot;</span>
                  ) : (
                    <span className="px-2 py-1 bg-orange-900/30 rounded">Cautious soul - try &quot;rush&quot;, &quot;risk&quot;, &quot;gamble&quot;</span>
                  )}
                </div>
              </div>
            )}

            {/* Error/Success Messages */}
            {error && (
              <div className="p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-400 text-sm">
                {error}
              </div>
            )}
            {success && (
              <div className="p-3 bg-green-900/30 border border-green-700 rounded-lg text-green-400 text-sm">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={!canSend || sending || !whisperText.trim()}
              className="w-full py-3 bg-purple-600 rounded-lg font-semibold hover:bg-purple-700 disabled:bg-gray-700 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {sending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Sending to the void...
                </>
              ) : (
                <>
                  <span>💨</span>
                  Send Whisper
                </>
              )}
            </button>
          </form>
        </div>

        {/* Whisper History */}
        <div>
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <span>📜</span>
            Whisper History
            {history && history.whispers.length > 0 && (
              <span className="text-sm font-normal text-gray-500">
                ({history.whispers.length} whispers)
              </span>
            )}
          </h2>

          {!history || history.whispers.length === 0 ? (
            <div className="text-center py-12 bg-gray-800 rounded-lg border border-gray-700">
              <p className="text-4xl mb-4">🌫️</p>
              <p className="text-gray-400">No whispers have been spoken</p>
              <p className="text-sm text-gray-500 mt-2">
                Your first whisper awaits in the silence...
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {history.whispers.map((whisper, index) => (
                <WhisperCard
                  key={whisper.id}
                  whisper={whisper}
                  index={index}
                  formatDate={formatDate}
                  getBonusColor={getBonusColor}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Whisper Card Component
function WhisperCard({
  whisper,
  index,
  formatDate,
  getBonusColor,
}: {
  whisper: Whisper;
  index: number;
  formatDate: (date: string) => string;
  getBonusColor: (bonus: number) => string;
}) {
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700 hover:border-gray-600 transition-colors">
      <div className="flex items-start gap-4">
        {/* Whisper Number */}
        <div className="flex-shrink-0 w-8 h-8 bg-gray-700 rounded-full flex items-center justify-center text-sm text-gray-400">
          #{index + 1}
        </div>

        {/* Whisper Content */}
        <div className="flex-1 min-w-0">
          <p className="text-white whitespace-pre-wrap break-words italic">
            &ldquo;{whisper.text}&rdquo;
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
            {/* Timestamp */}
            <span className="text-gray-500">
              {formatDate(whisper.created_at)}
            </span>

            {/* XP Bonus */}
            {whisper.xp_bonus > 0 && (
              <span className={`${getBonusColor(whisper.xp_bonus)} font-semibold`}>
                +{whisper.xp_bonus} XP
              </span>
            )}

            {/* Status Badge */}
            {whisper.used_in_quest ? (
              <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs border border-green-700">
                ✓ Used in Quest
              </span>
            ) : (
              <span className="px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">
                Pending
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
