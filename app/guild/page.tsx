'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
import {
  initNotifications,
  notifyGuildInvite,
  getNotificationStatus,
} from '@/lib/notifications';
import {
  getGuildsWithMemberCount,
  searchGuilds,
  createGuild,
  getCharacterGuildMembership,
  joinGuild,
  GuildWithMemberCount,
  GuildMember,
  GUILD_CREATION_COST,
} from '@/services/guild';

export default function GuildListPage() {
  const router = useRouter();
  const [character, setCharacter] = useState<Character | null>(null);
  const [guilds, setGuilds] = useState<GuildWithMemberCount[]>([]);
  const [myMembership, setMyMembership] = useState<GuildMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create guild form state
  const [newGuildName, setNewGuildName] = useState('');
  const [newGuildDescription, setNewGuildDescription] = useState('');

  useEffect(() => {
    loadInitialData();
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

  async function loadInitialData() {
    try {
      // Load character
      const { data: charData } = await supabase
        .from('characters')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (charData) {
        setCharacter(charData);

        // Check guild membership
        const prevMembership = myMembership;
        const membership = await getCharacterGuildMembership(charData.id!);
        setMyMembership(membership);

        // Notify if newly joined a guild
        if (!prevMembership && membership) {
          const guild = guilds.find((g) => g.id === membership.guild_id);
          if (guild) {
            notifyGuildInvite(guild.id, guild.name, 'Guild System');
          }
        }
      }

      // Load guilds
      const guildsData = await getGuildsWithMemberCount();
      setGuilds(guildsData);
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load guilds');
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (searchQuery.trim()) {
        const results = await searchGuilds(searchQuery);
        setGuilds(results);
      } else {
        const allGuilds = await getGuildsWithMemberCount();
        setGuilds(allGuilds);
      }
    } catch (err) {
      console.error('Error searching:', err);
      setError('Search failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateGuild(e: React.FormEvent) {
    e.preventDefault();
    if (!character?.id) return;

    setError(null);
    setSuccess(null);

    if (!newGuildName.trim()) {
      setError('Guild name is required');
      return;
    }

    if (newGuildName.length < 3) {
      setError('Guild name must be at least 3 characters');
      return;
    }

    if (newGuildName.length > 30) {
      setError('Guild name must be 30 characters or less');
      return;
    }

    if ((character.gold || 0) < GUILD_CREATION_COST) {
      setError(`Not enough gold. Guild creation costs ${GUILD_CREATION_COST} gold.`);
      return;
    }

    try {
      const guild = await createGuild({
        name: newGuildName.trim(),
        description: newGuildDescription.trim(),
        creatorCharacterId: character.id,
      });

      setSuccess(`Guild "${guild.name}" created successfully!`);
      setIsCreating(false);
      setNewGuildName('');
      setNewGuildDescription('');
      
      // Refresh data
      await loadInitialData();
      
      // Redirect to the new guild
      router.push(`/guild/${guild.id}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create guild';
      setError(message);
    }
  }

  async function handleJoinGuild(guildId: string) {
    if (!character?.id) return;

    setError(null);
    try {
      await joinGuild(guildId, character.id);

      // Find guild info for notification
      const guild = guilds.find((g) => g.id === guildId);
      if (guild) {
        notifyGuildInvite(guild.id, guild.name, 'Guild System');
      }

      setSuccess('Successfully joined the guild!');
      await loadInitialData();
      router.push(`/guild/${guildId}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to join guild';
      setError(message);
    }
  }

  function clearMessages() {
    setError(null);
    setSuccess(null);
  }

  if (loading && guilds.length === 0) {
    return (
      <div className="min-h-screen bg-gray-900 text-white p-8">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold mb-8">Guild Hall</h1>
          <div className="text-gray-400">Loading guilds...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-start mb-8">
          <div>
            <h1 className="text-3xl font-bold">Guild Hall</h1>
            <p className="text-gray-400 mt-2">Join a guild or create your own</p>
          </div>
          <div className="text-right">
            {character && (
              <div className="text-yellow-400">
                {character.gold || 0} Gold
              </div>
            )}
            {myMembership && (
              <Link
                href={`/guild/${myMembership.guild_id}`}
                className="text-blue-400 hover:text-blue-300 text-sm mt-1 block"
              >
                View My Guild →
              </Link>
            )}
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="bg-red-900/50 border border-red-500 rounded-lg p-4 mb-6 flex justify-between items-center">
            <span className="text-red-200">{error}</span>
            <button onClick={clearMessages} className="text-red-400 hover:text-red-300">×</button>
          </div>
        )}
        {success && (
          <div className="bg-green-900/50 border border-green-500 rounded-lg p-4 mb-6 flex justify-between items-center">
            <span className="text-green-200">{success}</span>
            <button onClick={clearMessages} className="text-green-400 hover:text-green-300">×</button>
          </div>
        )}

        {/* Actions Bar */}
        <div className="flex flex-col sm:flex-row gap-4 mb-8">
          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Search guilds..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded-lg transition-colors"
              >
                Search
              </button>
            </div>
          </form>

          {/* Create Guild Button */}
          <button
            onClick={() => {
              setIsCreating(!isCreating);
              clearMessages();
            }}
            className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg transition-colors flex items-center gap-2"
          >
            <span>+</span>
            Create Guild
            <span className="text-blue-200 text-sm">({GUILD_CREATION_COST}g)</span>
          </button>
        </div>

        {/* Create Guild Form */}
        {isCreating && (
          <div className="bg-gray-800 rounded-lg p-6 mb-8 border border-gray-700">
            <h2 className="text-xl font-bold mb-4">Create New Guild</h2>
            <form onSubmit={handleCreateGuild} className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Guild Name *</label>
                <input
                  type="text"
                  value={newGuildName}
                  onChange={(e) => setNewGuildName(e.target.value)}
                  placeholder="Enter guild name"
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  maxLength={30}
                />
                <p className="text-xs text-gray-500 mt-1">3-30 characters</p>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Description</label>
                <textarea
                  value={newGuildDescription}
                  onChange={(e) => setNewGuildDescription(e.target.value)}
                  placeholder="Describe your guild..."
                  rows={3}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none"
                  maxLength={200}
                />
                <p className="text-xs text-gray-500 mt-1">Max 200 characters</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="bg-green-600 hover:bg-green-500 px-6 py-2 rounded-lg transition-colors"
                >
                  Create for {GUILD_CREATION_COST} Gold
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="bg-gray-600 hover:bg-gray-500 px-6 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Guilds List */}
        {guilds.length === 0 ? (
          <div className="bg-gray-800 rounded-lg p-12 text-center">
            <div className="text-6xl mb-4">🏰</div>
            <h3 className="text-xl font-bold mb-2">No Guilds Found</h3>
            <p className="text-gray-400 mb-4">
              {searchQuery ? 'Try a different search term' : 'Be the first to create a guild!'}
            </p>
            {!isCreating && (
              <button
                onClick={() => setIsCreating(true)}
                className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg transition-colors"
              >
                Create Guild
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            {guilds.map((guild) => (
              <div
                key={guild.id}
                className="bg-gray-800 rounded-lg p-6 border border-gray-700 hover:border-gray-600 transition-colors"
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <h3 className="text-xl font-bold">{guild.name}</h3>
                      {myMembership?.guild_id === guild.id && (
                        <span className="bg-blue-600 text-xs px-2 py-1 rounded">
                          Your Guild
                        </span>
                      )}
                    </div>
                    {guild.description && (
                      <p className="text-gray-400 mt-2">{guild.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                      <span>👥 {guild.member_count} / {guild.max_members} members</span>
                      <span>•</span>
                      <span>Created {new Date(guild.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/guild/${guild.id}`}
                      className="bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded-lg transition-colors"
                    >
                      View
                    </Link>
                    {myMembership?.guild_id !== guild.id && character && (
                      <button
                        onClick={() => handleJoinGuild(guild.id)}
                        disabled={guild.member_count >= guild.max_members}
                        className={`px-4 py-2 rounded-lg transition-colors ${
                          guild.member_count >= guild.max_members
                            ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                            : 'bg-green-600 hover:bg-green-500'
                        }`}
                      >
                        {guild.member_count >= guild.max_members ? 'Full' : 'Join'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Back to Estate */}
        <div className="mt-8">
          <Link href="/estate" className="text-gray-400 hover:text-white">
            ← Back to Estate
          </Link>
        </div>
      </div>
    </div>
  );
}