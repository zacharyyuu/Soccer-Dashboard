# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Soccer Analytics Dashboard - A youth soccer analytics platform with player tracking, match statistics, heat maps, and AI coaching assistance. This is the **frontend** directory (Next.js).

## Development Commands

```bash
npm run dev       # Start dev server at http://localhost:3000
npm run build     # Production build
npm start         # Start production server
npm run lint      # Run ESLint
```

### Backend (separate directory)

```bash
cd ../backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
export ANTHROPIC_API_KEY=your_key  # For Coach AI feature
python main.py    # Runs at http://localhost:8000
```

## Architecture

### Tech Stack
- **Frontend**: Next.js 14, React 18, TypeScript, Tailwind CSS, Recharts
- **Backend**: Python FastAPI, SQLAlchemy, SQLite
- **AI**: Claude API for coaching recommendations

### Key Directories
- `src/pages/` - Next.js page routes (file-based routing)
- `src/components/Layout.tsx` - Sidebar navigation wrapper
- `src/lib/api.ts` - Centralized typed API client with all endpoints
- `src/styles/globals.css` - Global styles with custom Tailwind utilities

### API Layer Pattern (`src/lib/api.ts`)

All API calls go through typed client objects:
```typescript
export const playersAPI = { getAll, getOne, create, update, delete }
export const matchesAPI = { getAll, getOne, create, update, delete }
export const statsAPI = { getAll, create, update, delete }
export const positionsAPI = { getAll, create, createBulk }
export const teamAPI = { getSeasonStats }
export const coachAPI = { chat }
export const leagueAPI = { getTables, createTable, updateStandings, scrapeStandings }
```

Types are defined in the same file (e.g., `Player`, `Match`, `PlayerStats`, `PlayerCreate`).

### State Management

No Redux/Context - uses React useState with direct API calls. Common pattern:
```typescript
useEffect(() => {
  async function fetchData() {
    try {
      setLoading(true);
      const data = await apiMethod();
      setState(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }
  fetchData();
}, []);
```

### Page Structure Pattern

Pages typically have:
1. State declarations (useState)
2. Data fetching (useEffect)
3. Event handlers (handleSubmit, handleDelete)
4. Modal for add/edit operations
5. Loading spinner and empty states
6. Responsive grid layout

## Conventions

### Imports
Use path alias `@/` for imports (maps to `./src/*`):
```typescript
import { playersAPI, Player } from '@/lib/api';
```

### Color Theme
- Primary: Green (`green-600`, `green-50`)
- Success: `#22c55e` (green-500)
- Warning: `#eab308` (yellow-500)
- Error: `#ef4444` (red-500)

### Custom Tailwind Colors
- `pitch-green: #2d5016`
- `pitch-light: #4a7c23`

### Date Formatting
Avoid `toLocaleDateString()` - causes hydration errors. Use consistent formatting:
```typescript
function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
```

## Backend API Endpoints

Base URL: `http://localhost:8000` (or `NEXT_PUBLIC_API_URL` env var)

- `GET/POST /api/players` - Player CRUD
- `GET/POST /api/matches` - Match CRUD
- `GET/POST /api/stats` - Player statistics (filterable by player_id, match_id)
- `POST /api/positions/bulk` - Bulk position insert for heat maps
- `POST /api/coach-ai` - AI coaching chat
- `GET/POST /api/league-tables` - League standings management
