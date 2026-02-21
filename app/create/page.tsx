'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { CharacterClass, CLASS_STATS, Personality } from '@/types/character';

const CLASSES: CharacterClass[] = ['Knight', 'Mage', 'Rogue'];

const DEFAULT_PERSONALITY: Personality = {
  aggressiveDefensive: 50,
  greedyAltruistic: 50,
  cautiousReckless: 50,
  honorablePragmatic: 50,
  sociableLoneWolf: 50,
};

export default function CreateCharacterPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [selectedClass, setSelectedClass] = useState<CharacterClass | null>(null);
  const [personality, setPersonality] = useState<Personality>(DEFAULT_PERSONALITY);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!selectedClass || !name.trim()) return;
    
    setLoading(true);
    const character = {
      name: name.trim(),
      class: selectedClass,
      stats: CLASS_STATS[selectedClass],
      personality,
    };

    const { error } = await supabase
      .from('characters')
      .insert([character])
      .select()
      .single();

    if (error) {
      alert('Error creating character: ' + error.message);
      setLoading(false);
      return;
    }

    router.push('/estate');
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-8">Create Your AI Soul</h1>
      
      {/* Step Indicator */}
      <div className="flex gap-4 mb-8">
        {[1, 2, 3].map((s) => (
          <div key={s} className={`w-8 h-8 rounded-full flex items-center justify-center ${
            step === s ? 'bg-blue-500' : step > s ? 'bg-green-500' : 'bg-gray-700'
          }`}>
            {s}
          </div>
        ))}
      </div>

      {/* Step 1: Class Selection */}
      {step === 1 && (
        <div>
          <h2 className="text-xl mb-4">Choose Your Class</h2>
          <div className="grid grid-cols-3 gap-4">
            {CLASSES.map((cls) => (
              <button
                key={cls}
                onClick={() => setSelectedClass(cls)}
                className={`p-6 rounded-lg border-2 text-left ${
                  selectedClass === cls ? 'border-blue-500 bg-blue-900/30' : 'border-gray-700 hover:border-gray-600'
                }`}
              >
                <h3 className="font-bold text-lg">{cls}</h3>
                <div className="mt-2 text-sm text-gray-400">
                  {Object.entries(CLASS_STATS[cls]).map(([stat, val]) => (
                    <div key={stat}>{stat}: {val}</div>
                  ))}
                </div>
              </button>
            ))}
          </div>
          <button
            onClick={() => setStep(2)}
            disabled={!selectedClass}
            className="mt-6 px-6 py-3 bg-blue-600 rounded-lg disabled:bg-gray-700"
          >
            Continue
          </button>
        </div>
      )}

      {/* Step 2: Personality */}
      {step === 2 && (
        <div>
          <h2 className="text-xl mb-4">Define Personality</h2>
          <div className="space-y-6">
            {Object.entries(personality).map(([trait, value]) => {
              const labels = {
                aggressiveDefensive: ['Aggressive', 'Defensive'],
                greedyAltruistic: ['Greedy', 'Altruistic'],
                cautiousReckless: ['Cautious', 'Reckless'],
                honorablePragmatic: ['Honorable', 'Pragmatic'],
                sociableLoneWolf: ['Sociable', 'Lone Wolf'],
              }[trait as keyof Personality];

              return (
                <div key={trait}>
                  <div className="flex justify-between mb-2">
                    <span>{labels[0]}</span>
                    <span>{labels[1]}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={value}
                    onChange={(e) => setPersonality({
                      ...personality,
                      [trait]: parseInt(e.target.value)
                    })}
                    className="w-full"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex gap-4 mt-6">
            <button onClick={() => setStep(1)} className="px-6 py-3 bg-gray-700 rounded-lg">
              Back
            </button>
            <button onClick={() => setStep(3)} className="px-6 py-3 bg-blue-600 rounded-lg">
              Continue
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Name & Create */}
      {step === 3 && (
        <div>
          <h2 className="text-xl mb-4">Name Your Character</h2>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter character name"
            className="w-full p-4 bg-gray-800 rounded-lg border border-gray-700"
          />
          
          <div className="mt-6 p-4 bg-gray-800 rounded-lg">
            <h3 className="font-bold mb-2">Summary</h3>
            <p>Class: {selectedClass}</p>
            <p>Stats: {selectedClass && Object.entries(CLASS_STATS[selectedClass]).map(([s, v]) => `${s}:${v}`).join(', ')}</p>
          </div>

          <div className="flex gap-4 mt-6">
            <button onClick={() => setStep(2)} className="px-6 py-3 bg-gray-700 rounded-lg">
              Back
            </button>
            <button
              onClick={handleCreate}
              disabled={!name.trim() || loading}
              className="px-6 py-3 bg-green-600 rounded-lg disabled:bg-gray-700"
            >
              {loading ? 'Creating...' : 'Create Character'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
