'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Character } from '@/types/character';
import { getCharacterGuildMembership, GuildMember, ROLE_LABELS, ROLE_COLORS } from '@/services/guild';

export default function EstatePage() {
  const [character, setCharacter] = useState<Character | null>(null);
  const [guildMembership, setGuildMembership] = useState<GuildMember | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCharacter();
  }, []);

  async function loadCharacter() {
    try {
      // Load character
      const { data } = await supabase
        .from('characters')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      
      if (data) {
        setCharacter(data);
        
        // Check guild membership
        try {
          const membership = await getCharacterGuildMembership(data.id!);
          if (membership) {
            setGuildMembership(membership);
          }
        } catch (err) {
          console.error('Error loading guild membership:', err);
        }
      }
    } catch (err) {
      console.error('Error loading character:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="p-8 text-white">Loading...</div>;
  
  if (!character) {
    return (
      <div className="min-h-screen bg-gray-900 text-white p-8">
        <h1 className="text-3xl font-bold mb-4">Your Estate</h1>
        <p className="mb-4">No character found.</p>
        <Link href="/create" className="px-6 py-3 bg-blue-600 rounded-lg inline-block">
          Create Character
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-8">Your Estate</h1>
      
      {/* Character Card */}
      <div className="bg-gray-800 rounded-lg p-6 mb-6">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold">{character.name}</h2>
            <p className="text-gray-400">{character.class}</p>
            {guildMembership && (
              <Link 
                href={`/guild/${guildMembership.guild_id}`}
                className={`inline-flex items-center gap-2 mt-2 text-sm ${ROLE_COLORS[guildMembership.role]} hover:underline`}
              >
                <span>🏰</span>
                {ROLE_LABELS[guildMembership.role]}
              </Link>
            )}
          </div>
          <div className="text-right">
            <p className="text-yellow-400">{character.gold || 0} Gold</p>
            <p className="text-blue-400">{character.xp || 0} XP</p>
          </div>
        </div>
        
        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mt-4">
          {Object.entries(character.stats).map(([stat, value]) => (
            <div key={stat} className="bg-gray-700 rounded p-3 text-center">
              <div className="text-2xl font-bold">{value}</div>
              <div className="text-xs text-gray-400">{stat}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="grid grid-cols-2 gap-4">
        <Link href="/quest" className="bg-gray-800 p-6 rounded-lg hover:bg-gray-700">
          <h3 className="font-bold text-lg">Adventure Board</h3>
          <p className="text-gray-400 text-sm mt-2">Find quests and missions</p>
        </Link>

        <Link href="/trade" className="bg-gray-800 p-6 rounded-lg hover:bg-gray-700">
          <h3 className="font-bold text-lg">Trading Post</h3>
          <p className="text-gray-400 text-sm mt-2">Trade with other players</p>
        </Link>

        <Link href="/guild" className="bg-gray-800 p-6 rounded-lg hover:bg-gray-700">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-lg">Guild Hall</h3>
            {guildMembership && (
              <span className="bg-blue-600 text-xs px-2 py-0.5 rounded">Joined</span>
            )}
          </div>
          <p className="text-gray-400 text-sm mt-2">
            {guildMembership ? 'Visit your guild' : 'Join or create a guild'}
          </p>
        </Link>

        <Link href="/whisper" className="bg-gray-800 p-6 rounded-lg hover:bg-gray-700">
          <h3 className="font-bold text-lg">Whisper System</h3>
          <p className="text-gray-400 text-sm mt-2">Send secret messages</p>
        </Link>
      </div>
    </div>
  );
}