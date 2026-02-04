# Soccer Analytics Dashboard - Project Plan

## Project Overview

A soccer analytics dashboard for youth soccer teams featuring:
- Performance metrics and game statistics
- Visual analytics (heat maps, Voronoi diagrams, passing networks)
- Computer vision for automated player tracking
- Coach AI for feedback and training recommendations

---

## What Computer Vision Can Provide

### Detection & Tracking
- Player positions (x,y coordinates per frame)
- Ball position and trajectory
- Jersey color/number identification (team differentiation)
- Pose estimation (body positioning)

### Derived Metrics from CV
- Distance covered per player
- Sprint counts and speeds
- Player formations and spacing
- Ball possession zones
- Pass completion (with some manual tagging help)

---

## Metrics & Visualizations

### Player Performance

| Metric | Visualization | CV Difficulty |
|--------|---------------|---------------|
| Distance covered | Bar chart | Medium |
| Sprint count/speed | Line graph | Medium |
| Heat map (positions) | 2D field overlay | Easy once tracking works |
| Time in zones | Pie chart | Easy |

### Team Tactics

| Metric | Visualization | CV Difficulty |
|--------|---------------|---------------|
| Formation shape | Voronoi diagram | Medium |
| Passing networks | Node graph | Hard (needs event tagging) |
| Defensive line height | Time series | Medium |
| Team compactness | Area chart | Medium |

### Game Events (harder - often need manual assist)
- Goals, shots, passes, tackles
- Set pieces
- Turnovers

---

## Development Phases

### Phase 1: Dashboard MVP (2-3 months)

Build the dashboard with **manually entered data** or CSV imports:

- [ ] Web app with React or Next.js
- [ ] Charts using Recharts or Chart.js
- [ ] Field visualizations with canvas/SVG
- [ ] Basic Coach AI using an LLM API for feedback
- [ ] Player and match management

**Goal:** Learn full-stack skills, have something working fast, demo-ready.

### Phase 2: Semi-Automated Tracking (3-6 months)

Use **existing tools** rather than building CV from scratch:

- [ ] Integrate Roboflow or YOLO for object detection
- [ ] OpenCV for video processing
- [ ] Upload game footage, extract position data
- [ ] Generate heat maps from real footage

### Phase 3: Advanced Analytics (ongoing)

- [ ] Train custom models on team footage
- [ ] Pose estimation for technique analysis
- [ ] Automated event detection (passes, shots, tackles)
- [ ] Real-time analysis capabilities

---

## Technology Stack

```
Frontend:     React / Next.js
Backend:      Python FastAPI
Database:     SQLite (start) → PostgreSQL (scale)
Charts:       Recharts, D3.js, or Plotly
CV Pipeline:  Python + YOLOv8 + OpenCV
Coach AI:     Claude API or OpenAI API
Hosting:      Vercel (frontend) + Railway/Render (backend)
```

---

## MVP Feature List (Phase 1)

### Core Features
1. **Match entry form** - date, opponent, score, basic stats
2. **Player profiles** - name, position, number, photo
3. **Manual stat entry** - goals, assists, minutes played
4. **Simple visualizations** - bar charts, season trends
5. **Field heat map** - manually plotted initially
6. **Coach AI chat** - paste stats, get training suggestions

### Data Model (Initial)

```
Players
  - id, name, number, position, photo_url

Matches
  - id, date, opponent, home_score, away_score, notes

PlayerStats (per match)
  - id, player_id, match_id
  - minutes_played, goals, assists, shots
  - passes_completed, passes_attempted
  - distance_covered, sprints

Positions (for heat maps)
  - id, player_id, match_id
  - timestamp, x, y
```

---

## Time Management

### Constraints
- 10th grade school schedule
- Soccer training and games
- Realistic: **2-3 hours/week**

### Approach
- Use weekends for bigger features
- Set monthly milestones, not weekly
- Phase 1 MVP: ~8-12 weeks at this pace

### Monthly Milestones (Phase 1)

**Month 1:**
- [ ] Project setup (React + FastAPI)
- [ ] Database schema
- [ ] Player CRUD operations
- [ ] Basic UI layout

**Month 2:**
- [ ] Match entry and listing
- [ ] Player stats per match
- [ ] First charts (goals, assists over time)

**Month 3:**
- [ ] Heat map visualization (manual data)
- [ ] Coach AI integration
- [ ] Polish and deploy MVP

---

## Resources & Tools

### Learning Resources
- React: [react.dev](https://react.dev)
- FastAPI: [fastapi.tiangolo.com](https://fastapi.tiangolo.com)
- D3.js: [d3js.org](https://d3js.org)

### CV Resources
- YOLOv8: [ultralytics.com](https://ultralytics.com)
- Roboflow: [roboflow.com](https://roboflow.com)
- OpenCV: [opencv.org](https://opencv.org)

### Soccer Analytics Inspiration
- StatsBomb Open Data
- Friends of Tracking (YouTube)
- Soccermatics book by David Sumpter

---

## Next Steps

1. [ ] Set up development environment
2. [ ] Initialize React frontend project
3. [ ] Initialize Python backend project
4. [ ] Create database schema
5. [ ] Build first page: Player list

---

*Last updated: February 2026*
