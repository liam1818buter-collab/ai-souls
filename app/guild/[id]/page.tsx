'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
import {
  getGuildById,
  getGuildMembers,
  getGuildChatMessages,
  sendChatMessage,
  subscribeToGuildChat,
  leaveGuild,
  kickMember,
  promoteMember,
  demoteMember,
  getCharacterGuildMembership,
  getGuildExpeditions,
  createGuildExpedition,
  joinGuildExpedition,
  GuildWithMemberCount,
  GuildMember,
  GuildChatMessage,
  GuildExpedition,
  GuildRole,
  ROLE_LABELS,
  ROLE_COLORS,
  canManageMembers,
  canKick,
  canPromote,
} from '@/services/guild';
import { SEED_QUESTS, Quest, QUEST_DIFFICULTY_LABELS, QUEST_TYPE_LABELS } from '@/services/quest';

export default function GuildDetailPage() {
  const params = useParams();
  const router = useRouter();
  const guildId = params.id as string;
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [character, setCharacter] = useState<Character | null>(null);
  const [guild, setGuild] = useState<GuildWithMemberCount | null>(null);
  const [members, setMembers] = useState<GuildMember[]>([]);
  const [messages, setMessages] = useState<GuildChatMessage[]>([]);
  const [expeditions, setExpeditions] = useState<GuildExpedition[]>([]);
  const [myMembership, setMyMembership] = useState<GuildMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'members' | 'expeditions'>('chat');

  // Chat input
  const [newMessage, setNewMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Expedition creation
  const [showExpeditionModal, setShowExpeditionModal] = useState(false);
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);

  useEffect(() => {
    loadInitialData();
  }, [guildId]);

  useEffect(() => {
    if (!guildId) return;

    // Subscribe to real-time chat
    const subscription = subscribeToGuildChat(guildId, (newMsg) => {
      setMessages((prev) => {
        // Avoid duplicates
        if (prev.find((m) => m.id === newMsg.id)) return prev;
        return [...prev.slice(-49), newMsg];
      });
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [guildId]);

  useEffect(() => {
    // Scroll to bottom when new messages arrive
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function loadInitialData() {
    if (!guildId) return;

    try {
      setLoading(true);

      // Load character
      const { data: charData } = await supabase
        .from('characters')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (charData) {
        setCharacter(charData);

        // Check if character is in this guild
        const membership = await getCharacterGuildMembership(charData.id!);
        if (membership && membership.guild_id === guildId) {
          setMyMembership(membership);
        }
      }

      // Load guild data
      const [guildData, membersData, chatData, expeditionsData] = await Promise.all([
        getGuildById(guildId),
        getGuildMembers(guildId),
        getGuildChatMessages(guildId, 50),
        getGuildExpeditions(guildId),
      ]);

      setGuild(guildData);
      setMembers(membersData);
      setMessages(chatData);
      setExpeditions(expeditionsData);
    } catch (err) {
      console.error('Error loading guild:', err);
      setError('Failed to load guild data');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!newMessage.trim() || !character?.id || !myMembership || sendingMessage) return;

    setSendingMessage(true);
    try {
      await sendChatMessage(guildId, character.id, newMessage.trim());
      setNewMessage('');
    } catch (err) {
      setError('Failed to send message');
    } finally {
      setSendingMessage(false);
    }
  }

  async function handleLeaveGuild() {
    if (!character?.id || !myMembership) return;

    if (!confirm('Are you sure you want to leave this guild?')) return;

    try {
      await leaveGuild(guildId, character.id);
      router.push('/guild');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to leave guild';
      setError(message);
    }
  }

  async function handleKickMember(targetId: string, targetRole: GuildRole) {
    if (!myMembership || !canKick(myMembership.role, targetRole)) return;

    if (!confirm('Are you sure you want to kick this member?')) return;

    try {
      await kickMember(guildId, targetId, myMembership.role);
      await loadInitialData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to kick member';
      setError(message);
    }
  }

  async function handlePromoteMember(targetId: string) {
    if (!myMembership || !canPromote(myMembership.role)) return;

    try {
      await promoteMember(guildId, targetId, myMembership.role);
      await loadInitialData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to promote member';
      setError(message);
    }
  }

  async function handleDemoteMember(targetId: string) {
    if (!myMembership || !canPromote(myMembership.role)) return;

    try {
      await demoteMember(guildId, targetId, myMembership.role);
      await loadInitialData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to demote member';
      setError(message);
    }
  }

  async function handleCreateExpedition() {
    if (!selectedQuest || !character?.id || !myMembership) return;

    try {
      await createGuildExpedition(guildId, selectedQuest.id, character.id);
      setShowExpeditionModal(false);
      setSelectedQuest(null);
      await loadInitialData();
      setActiveTab('expeditions');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create expedition';
      setError(message);
    }
  }

  async function handleJoinExpedition(expeditionId: string) {
    if (!character?.id) return;

    try {
      await joinGuildExpedition(expeditionId, character.id);
      await loadInitialData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to join expedition';
      setError(message);
    }
  }

  function getExpeditionQuest(questId: string): Quest | undefined {
    return SEED_QUESTS.find((q) => q.id === questId);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white p-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-gray-400">Loading guild...</div>
        </div>
      </div>
    );
  }

  if (!guild) {
    return (
      <div className="min-h-screen bg-gray-900 text-white p-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-red-400">Guild not found</div>
          <Link href="/guild" className="text-blue-400 hover:text-blue-300 mt-4 inline-block">
            ← Back to Guild Hall
          </Link>
        </div>
      </div>
    );
  }

  const isMember = myMembership?.guild_id === guildId;

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <Link href="/guild" className="text-gray-400 hover:text-white text-sm">
              ← Back to Guild Hall
            </Link>
            <h1 className="text-3xl font-bold mt-2">{guild.name}</h1>
            {guild.description && (
              <p className="text-gray-400 mt-2">{guild.description}</p>
            )}
            <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
              <span>👥 {guild.member_count} / {guild.max_members} members</span>
              <span>•</span>
              <span>Founded {new Date(guild.created_at).toLocaleDateString()}</span>
              {myMembership && (
                <>
                  <span>•</span>
                  <span className={ROLE_COLORS[myMembership.role]}>
                    {ROLE_LABELS[myMembership.role]}
                  </span>
                </>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            {isMember ? (
              <button
                onClick={handleLeaveGuild}
                className="bg-red-600/50 hover:bg-red-600 px-4 py-2 rounded-lg transition-colors"
              >
                Leave Guild
              </button>
            ) : (
              character && (
                <button
                  onClick={() => router.push('/guild')}
                  className="bg-green-600 hover:bg-green-500 px-4 py-2 rounded-lg transition-colors"
                >
                  Join Guild
                </button>
              )
            )}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="bg-red-900/50 border border-red-500 rounded-lg p-4 mb-6 flex justify-between items-center">
            <span className="text-red-200">{error}</span>
            <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
              ×
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-gray-700 mb-6">
          {(['chat', 'members', 'expeditions'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-3 capitalize transition-colors ${
                activeTab === tab
                  ? 'border-b-2 border-blue-500 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {tab === 'expeditions' ? 'Expedition Board' : tab}
            </button>
          ))}
        </div>

        {/* Chat Tab */}
        {activeTab === 'chat' && (
          <div className="bg-gray-800 rounded-lg border border-gray-700 flex flex-col h-[500px]">
            {isMember ? (
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="text-center text-gray-500 py-8">
                      No messages yet. Start the conversation!
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id} className="flex gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-sm">
                          {msg.character?.name?.[0] || '?'}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">
                              {msg.character?.name || 'Unknown'}
                            </span>
                            <span className="text-xs text-gray-500">
                              {new Date(msg.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-gray-300">{msg.message}</p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Input */}
                <form onSubmit={handleSendMessage} className="p-4 border-t border-gray-700">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type a message..."
                      className="flex-1 bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                      maxLength={500}
                    />
                    <button
                      type="submit"
                      disabled={!newMessage.trim() || sendingMessage}
                      className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 px-6 py-2 rounded-lg transition-colors"
                    >
                      Send
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center text-gray-500">
                  <p className="mb-2">Join this guild to participate in chat</p>
                  <Link
                    href="/guild"
                    className="text-blue-400 hover:text-blue-300"
                  >
                    Go to Guild Hall to Join
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Members Tab */}
        {activeTab === 'members' && (
          <div className="bg-gray-800 rounded-lg border border-gray-700">
            <div className="divide-y divide-gray-700">
              {members.map((member) => (
                <div key={member.id} className="p-4 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center">
                      {member.character?.name?.[0] || '?'}
                    </div>
                    <div>
                      <div className="font-semibold">{member.character?.name || 'Unknown'}</div>
                      <div className="text-sm text-gray-400">
                        {member.character?.class} •
                        <span className={ROLE_COLORS[member.role]}>
                          {' '}{ROLE_LABELS[member.role]}
                        </span>
                      </div>
                    </div>
                  </div>
                  {myMembership &&
                    member.character_id !== character?.id &&
                    canManageMembers(myMembership.role) && (
                      <div className="flex gap-2">
                        {canPromote(myMembership.role) && member.role !== 'leader' && (
                          <>
                            {member.role === 'member' ? (
                              <button
                                onClick={() => handlePromoteMember(member.character_id)}
                                className="text-xs bg-blue-600/50 hover:bg-blue-600 px-3 py-1 rounded"
                              >
                                Promote
                              </button>
                            ) : (
                              <button
                                onClick={() => handleDemoteMember(member.character_id)}
                                className="text-xs bg-yellow-600/50 hover:bg-yellow-600 px-3 py-1 rounded"
                              >
                                Demote
                              </button>
                            )}
                          </>
                        )}
                        {canKick(myMembership.role, member.role) && (
                          <button
                            onClick={() => handleKickMember(member.character_id, member.role)}
                            className="text-xs bg-red-600/50 hover:bg-red-600 px-3 py-1 rounded"
                          >
                            Kick
                          </button>
                        )}
                      </div>
                    )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expeditions Tab */}
        {activeTab === 'expeditions' && (
          <div>
            {/* Create Expedition Button */}
            {isMember && (
              <div className="mb-6">
                <button
                  onClick={() => setShowExpeditionModal(true)}
                  className="bg-blue-600 hover:bg-blue-500 px-6 py-3 rounded-lg transition-colors flex items-center gap-2"
                >
                  <span>+</span>
                  Start New Expedition
                </button>
              </div>
            )}

            {/* Expeditions List */}
            {expeditions.length === 0 ? (
              <div className="bg-gray-800 rounded-lg p-12 text-center">
                <div className="text-6xl mb-4">🗺️</div>
                <h3 className="text-xl font-bold mb-2">No Active Expeditions</h3>
                <p className="text-gray-400">
                  {isMember
                    ? 'Start a new expedition for your guild!'
                    : 'Join this guild to participate in expeditions'}
                </p>
              </div>
            ) : (
              <div className="grid gap-4">
                {expeditions.map((expedition) => {
                  const quest = getExpeditionQuest(expedition.quest_id);
                  if (!quest) return null;

                  const isInExpedition = expedition.party_size > 0; // Simplified check
                  const canJoin =
                    expedition.status === 'recruiting' &&
                    isMember &&
                    expedition.party_size < expedition.max_party_size;

                  return (
                    <div
                      key={expedition.id}
                      className="bg-gray-800 rounded-lg p-6 border border-gray-700"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-bold">{quest.name}</h3>
                            <span
                              className={`text-xs px-2 py-1 rounded ${
                                expedition.status === 'recruiting'
                                  ? 'bg-green-600/50 text-green-200'
                                  : expedition.status === 'active'
                                  ? 'bg-blue-600/50 text-blue-200'
                                  : expedition.status === 'completed'
                                  ? 'bg-gray-600/50 text-gray-200'
                                  : 'bg-red-600/50 text-red-200'
                              }`}
                            >
                              {expedition.status.charAt(0).toUpperCase() +
                                expedition.status.slice(1)}
                            </span>
                          </div>
                          <p className="text-gray-400 text-sm mb-2">{quest.description}</p>
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            <span>{QUEST_TYPE_LABELS[quest.type]}</span>
                            <span>•</span>
                            <span>{QUEST_DIFFICULTY_LABELS[quest.difficulty]}</span>
                            <span>•</span>
                            <span>⏱️ {quest.durationMinutes} min</span>
                            <span>•</span>
                            <span>
                              👥 {expedition.party_size} / {expedition.max_party_size}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-4 text-sm">
                            <span className="text-yellow-400">{quest.baseRewards.gold} Gold</span>
                            <span className="text-blue-400">{quest.baseRewards.xp} XP</span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          {expedition.status === 'recruiting' && (
                            <>
                              {canJoin && (
                                <button
                                  onClick={() => handleJoinExpedition(expedition.id)}
                                  className="bg-green-600 hover:bg-green-500 px-4 py-2 rounded-lg transition-colors"
                                >
                                  Join
                                </button>
                              )}
                              <div className="text-xs text-gray-500 text-center">
                                Recruiting
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Expedition Creation Modal */}
        {showExpeditionModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
            <div className="bg-gray-800 rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
              <h2 className="text-xl font-bold mb-4">Start New Expedition</h2>
              <p className="text-gray-400 mb-4">Select a quest for your guild expedition:</p>

              <div className="grid gap-3 mb-6">
                {SEED_QUESTS.map((quest) => (
                  <button
                    key={quest.id}
                    onClick={() => setSelectedQuest(quest)}
                    className={`p-4 rounded-lg border text-left transition-colors ${
                      selectedQuest?.id === quest.id
                        ? 'border-blue-500 bg-blue-600/20'
                        : 'border-gray-700 hover:border-gray-600'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-bold">{quest.name}</h3>
                        <p className="text-sm text-gray-400">{quest.description}</p>
                      </div>
                      <div className="text-right text-sm">
                        <div className="text-yellow-400">{quest.baseRewards.gold}g</div>
                        <div className="text-blue-400">{quest.baseRewards.xp}xp</div>
                      </div>
                    </div>
                    <div className="flex gap-3 mt-2 text-xs text-gray-500">
                      <span>{QUEST_TYPE_LABELS[quest.type]}</span>
                      <span>•</span>
                      <span>{QUEST_DIFFICULTY_LABELS[quest.difficulty]}</span>
                      <span>•</span>
                      <span>{quest.durationMinutes} min</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleCreateExpedition}
                  disabled={!selectedQuest}
                  className="bg-green-600 hover:bg-green-500 disabled:bg-gray-700 disabled:text-gray-500 px-6 py-2 rounded-lg transition-colors"
                >
                  Start Expedition
                </button>
                <button
                  onClick={() => {
                    setShowExpeditionModal(false);
                    setSelectedQuest(null);
                  }}
                  className="bg-gray-600 hover:bg-gray-500 px-6 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}