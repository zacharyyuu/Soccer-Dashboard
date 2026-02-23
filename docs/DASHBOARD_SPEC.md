# Youth Soccer Analytics Dashboard - Specification

**Target Users:** Teenage soccer players (14-18) playing for multiple teams
**Platform:** Mobile-first web application

---

## Implementation Status

### Phase 1 (MVP) - COMPLETED

#### 1. Home Tab - Team Snapshot
- [x] Last match result with score and opponent
- [x] Team performance metrics (Record, Goals, Pass Accuracy, Clean Sheets)
- [x] Recent form visualization (W/D/L badges)
- [x] Top contributors (scorers, assisters)
- [x] This Week's Team Focus with dynamic recommendations
- [x] Quick action buttons for common tasks
- [x] Team selector dropdown (School Varsity / Club U16 / First Team)

#### 2. Match Center - Quick Data Input
- [x] 3-step wizard flow (~3 min to complete)
- [x] Step 1: Game details (team, date, opponent, score)
- [x] Step 2: Player stats (goals, assists, passes, shots, tackles)
- [x] Step 3: Confirmation with summary
- [x] Touch-friendly +/- buttons for stats
- [x] Visual score input with result indicator

#### 3. Events Page
- [x] CSV import for tagged events
- [x] Event table with filters (team, player, event type)
- [x] Event stats breakdown
- [x] Format: Team, Player, Event, Mins, Secs, X, Y, X2, Y2

#### 4. Heat Map Visualization
- [x] Interactive soccer field canvas
- [x] Click to add position points
- [x] Heat map overlay with density visualization
- [x] Filter by player and match

#### 5. Coach AI
- [x] Chat interface for coaching advice
- [x] Player-specific recommendations based on stats
- [x] Suggested questions for quick start

---

## Phase 2 (Enhanced) - PLANNED

### My Performance Tab
- [ ] Game-by-game stats table
- [ ] Season totals by team
- [ ] Improvement trend charts (last 5 games)
- [ ] Position-specific role analysis
- [ ] Cross-team aggregate view

### Team Analytics Tab
- [ ] Passing network visualization
- [ ] Team playing style indicators
- [ ] Connection strength between players
- [ ] Positive leaderboards

### Enhanced Visualizations
- [ ] Radar charts for player comparison
- [ ] Game momentum timeline
- [ ] Position comparison across teams

---

## Phase 3 (Advanced) - PLANNED

### Development Zone
- [ ] Weekly training focus recommendations
- [ ] Role-specific drills
- [ ] Load management across teams
- [ ] Video example links

### Team Culture
- [ ] Team values display
- [ ] Appreciation wall
- [ ] Season goals tracker

### Advanced Features
- [ ] Video timestamp integration
- [ ] PDF export for recruiting
- [ ] Computer vision integration

---

## Data Structure

### Current Models

```
Players
  - id, name, number, position, photo_url

Matches
  - id, date, opponent, home_score, away_score, venue, notes

PlayerStats (per match)
  - player_id, match_id
  - minutes_played, goals, assists
  - shots, shots_on_target
  - passes_completed, passes_attempted
  - tackles, tackles_won
  - distance_covered, sprints

Events (from CV/tagging)
  - team, player, event_type
  - mins, secs, x, y, x2, y2

Positions (for heat maps)
  - player_id, match_id
  - timestamp, x, y
```

### Planned Additions

```
Teams
  - id, name, type (school/club/first)
  - season, competition_level

PlayerTeamAssignment
  - player_id, team_id
  - position, jersey_number

TrainingPlans
  - player_id, week_start
  - focus_areas, drills
  - completion_status
```

---

## Design Guidelines

### Mobile-First
- Minimum touch target: 44x44px
- Readable text: 16px minimum
- Vertical scrolling layout
- Fast loading (<3 seconds)

### Color Coding
- Green: Good / Wins / Positive
- Yellow: Average / Draws / Warning
- Red: Needs work / Losses / Negative
- Blue: Info / Assists / Secondary

### Navigation
- Sidebar on desktop
- Bottom tabs on mobile (future)
- Quick actions on home page

---

## Success Metrics

### For Players
- Log match in under 5 minutes ✓
- Identify improvement areas from dashboard ✓
- Access everything on phone ✓

### For Project
- Functional MVP with core features ✓
- Ready for science fair demo ✓
- Extensible for CV integration ✓

---

*Last updated: February 2026*
