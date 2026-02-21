# AI Souls

A mobile-first web-based idle RPG where players create and manage AI-driven characters that embark on real-time quests.

## Project Structure

```
/src
  /app           - Next.js routes (estate, quest, guild)
  /components    - React components
  /lib           - Firebase config, utilities
  /hooks         - Custom React hooks
  /types         - TypeScript interfaces
  /services      - API calls, game logic
```

## Routes

- `/` - Home/Landing
- `/estate` - Character management & estate hub
- `/quest` - Quest board & active quests
- `/guild` - Guild management

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure Firebase:
   - Copy `.env.example` to `.env.local`
   - Fill in your Firebase project credentials

3. Run development server:
```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000)

## Tech Stack

- Next.js 14 (App Router)
- TypeScript
- Supabase (Auth + PostgreSQL)
- Tailwind CSS

## Environment Variables

See `.env.example` for required Firebase configuration.
