# Soccer Analytics Dashboard

A youth soccer analytics dashboard with player tracking, match statistics, heat maps, and AI coaching assistance.

## Features

- **Player Management**: Add, edit, and track players
- **Match Recording**: Log match results and details
- **Statistics Tracking**: Record detailed per-match player statistics
- **Heat Map Visualization**: Plot player positions on an interactive field
- **Coach AI**: Get AI-powered coaching recommendations based on player stats

## Tech Stack

- **Frontend**: Next.js, React, TypeScript, Tailwind CSS, Recharts
- **Backend**: Python FastAPI, SQLAlchemy, SQLite
- **AI**: Claude API (optional)

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.9+
- pip

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# (Optional) Set API key for Coach AI
export ANTHROPIC_API_KEY=your_api_key_here

# Run the server
python main.py
```

The API will be available at `http://localhost:8000`

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Run development server
npm run dev
```

The dashboard will be available at `http://localhost:3000`

## Project Structure

```
Soccer Dashboard/
├── backend/
│   ├── main.py          # FastAPI application
│   ├── models.py        # SQLAlchemy models
│   ├── schemas.py       # Pydantic schemas
│   ├── database.py      # Database configuration
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/       # Next.js pages
│   │   ├── components/  # React components
│   │   ├── lib/         # API utilities
│   │   └── styles/      # CSS styles
│   └── package.json
└── docs/
    ├── PROJECT_PLAN.md
    └── CV_METRICS_AND_ROADMAP.md
```

## API Endpoints

### Players
- `GET /api/players` - List all players
- `POST /api/players` - Create a player
- `PUT /api/players/{id}` - Update a player
- `DELETE /api/players/{id}` - Delete a player

### Matches
- `GET /api/matches` - List all matches
- `POST /api/matches` - Create a match
- `PUT /api/matches/{id}` - Update a match
- `DELETE /api/matches/{id}` - Delete a match

### Stats
- `GET /api/stats` - List all stats (filterable by player_id, match_id)
- `POST /api/stats` - Create stats entry

### Positions (Heat Map)
- `GET /api/positions` - Get positions
- `POST /api/positions` - Add a position
- `POST /api/positions/bulk` - Add multiple positions

### Coach AI
- `POST /api/coach-ai` - Get AI coaching feedback

## Development Roadmap

See `docs/PROJECT_PLAN.md` for the full development roadmap.

### Phase 1 (Current)
- [x] Basic dashboard with manual data entry
- [x] Player and match management
- [x] Statistics visualization
- [x] Heat map feature
- [x] Coach AI chat

### Phase 2 (Planned)
- [ ] Computer vision integration
- [ ] Automated player tracking
- [ ] Video upload and processing

### Phase 3 (Future)
- [ ] Advanced analytics (xG, xT)
- [ ] Training plan generation
- [ ] Mobile app
