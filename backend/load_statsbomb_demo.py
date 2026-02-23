#!/usr/bin/env python3
"""
Download StatsBomb open data and load into the Soccer Dashboard database.

Downloads events for a specific match, converts via our StatsBomb adapter,
creates the match record, and inserts unified events directly into the DB.
Also exports a unified CSV file for testing the upload flow.

Usage:
    cd backend
    python load_statsbomb_demo.py

The default match is the 2018 World Cup Final (France 4-2 Croatia).
"""

import csv
import json
import os
import sys
import uuid
from datetime import datetime

import requests

# Add backend to path for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from adapters.statsbomb import StatsBombAdapter
from database import SessionLocal, engine
from unified_schema import EventType, Outcome, BodyPart, DataSource
import models

STATSBOMB_BASE = "https://raw.githubusercontent.com/statsbomb/open-data/master/data"

# 2018 World Cup: competition_id=43, season_id=3
COMPETITION_ID = 43
SEASON_ID = 3


def fetch_json(path: str) -> dict | list:
    """Fetch JSON from StatsBomb open data GitHub."""
    url = f"{STATSBOMB_BASE}/{path}"
    print(f"  GET {url}")
    resp = requests.get(url, timeout=30)
    resp.raise_for_status()
    return resp.json()


def list_matches():
    """List available matches for the competition."""
    matches = fetch_json(f"matches/{COMPETITION_ID}/{SEASON_ID}.json")
    print(f"\nFound {len(matches)} World Cup 2018 matches:\n")
    for m in sorted(matches, key=lambda x: x["match_date"]):
        home = m["home_team"]["home_team_name"]
        away = m["away_team"]["away_team_name"]
        score = f"{m['home_score']}-{m['away_score']}"
        stage = m.get("competition_stage", {}).get("name", "")
        print(f"  {m['match_id']:>5}  {home:>20} {score:^5} {away:<20}  {stage}")
    return matches


def download_and_convert(sb_match_id: int, dashboard_match_id: int):
    """Download StatsBomb events and convert to unified schema."""
    print(f"\nDownloading events for StatsBomb match {sb_match_id}...")
    raw_events = fetch_json(f"events/{sb_match_id}.json")
    print(f"  {len(raw_events)} raw events downloaded")

    adapter = StatsBombAdapter()
    unified = adapter.convert_match(raw_events, match_id=dashboard_match_id)
    print(f"  {len(unified)} events converted to unified schema")

    # Show breakdown
    type_counts: dict[str, int] = {}
    for e in unified:
        t = e.event_type.value
        type_counts[t] = type_counts.get(t, 0) + 1

    print(f"\n  Event breakdown:")
    for t, c in sorted(type_counts.items(), key=lambda x: -x[1]):
        print(f"    {t:<20} {c:>4}")

    # Show key stats
    goals = [e for e in unified if e.event_type == EventType.GOAL]
    shots = [e for e in unified if e.event_type in (EventType.SHOT, EventType.GOAL)]
    passes = [e for e in unified if e.event_type == EventType.PASS]
    progressive = [e for e in unified if e.is_progressive]

    print(f"\n  Key stats:")
    print(f"    Goals: {len(goals)}")
    print(f"    Shots: {len(shots)} (total xG: {sum(s.xg or 0 for s in shots):.2f})")
    print(f"    Passes: {len(passes)}")
    print(f"    Progressive actions: {len(progressive)}")

    # Check fields the frontend needs
    shots_with_xg = [s for s in shots if s.xg is not None]
    passes_with_end = [p for p in passes if p.end_x is not None]
    events_with_player = [e for e in unified if e.player_name]

    print(f"\n  Data completeness:")
    print(f"    Shots with xG: {len(shots_with_xg)}/{len(shots)}")
    print(f"    Passes with end coords: {len(passes_with_end)}/{len(passes)}")
    print(f"    Events with player name: {len(events_with_player)}/{len(unified)}")

    return unified


def create_match(db, match_info: dict) -> int:
    """Create a match record in the database. Returns the match ID."""
    home = match_info["home_team"]["home_team_name"]
    away = match_info["away_team"]["away_team_name"]
    home_score = match_info["home_score"]
    away_score = match_info["away_score"]
    match_date = datetime.strptime(match_info["match_date"], "%Y-%m-%d")
    stage = match_info.get("competition_stage", {}).get("name", "")
    stadium = match_info.get("stadium", {}).get("name", "")

    match = models.Match(
        date=match_date,
        opponent=away,
        team=home,
        home_score=home_score,
        away_score=away_score,
        venue=stadium,
        notes=f"FIFA World Cup 2018 {stage} — StatsBomb Open Data",
    )
    db.add(match)
    db.commit()
    db.refresh(match)
    print(f"\n  Created match: {home} {home_score}-{away_score} {away} (ID: {match.id})")
    return match.id


def insert_events(db, events, match_id: int) -> int:
    """Insert unified events into the database. Returns count inserted."""
    inserted = 0
    errors = 0

    for e in events:
        try:
            db_event = models.UnifiedEvent(
                id=str(uuid.uuid4()),
                match_id=match_id,
                timestamp=e.timestamp,
                period=e.period,
                team=e.team,
                event_type=e.event_type.value,
                x=e.x,
                y=e.y,
                source=e.source.value,
                player_name=e.player_name,
                player_id=None,  # Don't use StatsBomb player IDs as FK
                end_x=e.end_x,
                end_y=e.end_y,
                outcome=e.outcome.value if e.outcome else None,
                body_part=e.body_part.value if e.body_part else None,
                sub_type=e.sub_type,
                xg=e.xg,
                is_progressive=e.is_progressive,
                confidence=e.confidence,
            )
            db.add(db_event)
            inserted += 1
        except Exception as ex:
            errors += 1
            if errors <= 3:
                print(f"    Error on event: {ex}")

    db.commit()
    print(f"\n  Inserted {inserted} events into unified_events table")
    if errors:
        print(f"  {errors} errors (first 3 shown above)")
    return inserted


def export_csv(events, match_id: int, output_path: str):
    """Export unified events to CSV for testing the upload flow."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "id", "match_id", "timestamp", "period", "team",
            "player_name", "player_id", "event_type", "x", "y",
            "end_x", "end_y", "outcome", "body_part", "sub_type",
            "xg", "is_progressive", "confidence", "source",
        ])

        for e in events:
            writer.writerow([
                str(uuid.uuid4()),
                match_id,
                e.timestamp,
                e.period,
                e.team,
                e.player_name or "",
                "",  # player_id — skip StatsBomb IDs
                e.event_type.value,
                e.x,
                e.y,
                e.end_x if e.end_x is not None else "",
                e.end_y if e.end_y is not None else "",
                e.outcome.value if e.outcome else "",
                e.body_part.value if e.body_part else "",
                e.sub_type or "",
                e.xg if e.xg is not None else "",
                "true" if e.is_progressive else "false",
                e.confidence if e.confidence is not None else "",
                e.source.value,
            ])

    print(f"\n  Exported CSV: {output_path}")
    # Count lines
    with open(output_path) as f:
        line_count = sum(1 for _ in f) - 1  # minus header
    print(f"  {line_count} data rows")


def main():
    # --- Step 1: Find the match ---
    print("=" * 60)
    print("StatsBomb Open Data → Soccer Dashboard Loader")
    print("=" * 60)

    print("\nFetching World Cup 2018 match list...")
    matches = fetch_json(f"matches/{COMPETITION_ID}/{SEASON_ID}.json")

    # Default: World Cup Final (France vs Croatia)
    sb_match_id = 8658
    match_info = next((m for m in matches if m["match_id"] == sb_match_id), None)

    if not match_info:
        print(f"Match {sb_match_id} not found! Available matches:")
        list_matches()
        return

    home = match_info["home_team"]["home_team_name"]
    away = match_info["away_team"]["away_team_name"]
    stage = match_info.get("competition_stage", {}).get("name", "")
    print(f"\nSelected: {home} {match_info['home_score']}-{match_info['away_score']} {away}")
    print(f"  Stage: {stage}")
    print(f"  Date: {match_info['match_date']}")

    # --- Step 2: Create match in database ---
    print("\n" + "-" * 40)
    print("Creating match record...")
    db = SessionLocal()
    try:
        dashboard_match_id = create_match(db, match_info)

        # --- Step 3: Download and convert events ---
        print("\n" + "-" * 40)
        print("Downloading and converting events...")
        unified_events = download_and_convert(sb_match_id, dashboard_match_id)

        # --- Step 4: Insert into database ---
        print("\n" + "-" * 40)
        print("Inserting events into database...")
        insert_events(db, unified_events, dashboard_match_id)

        # --- Step 5: Export CSV for upload flow testing ---
        print("\n" + "-" * 40)
        print("Exporting CSV for upload flow testing...")
        csv_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "data", "statsbomb", "france_croatia_2018_unified.csv"
        )
        export_csv(unified_events, dashboard_match_id, csv_path)

        # --- Summary ---
        print("\n" + "=" * 60)
        print("DONE!")
        print("=" * 60)

        # Verify what's in the DB now
        total = db.query(models.UnifiedEvent).filter(
            models.UnifiedEvent.match_id == dashboard_match_id
        ).count()
        all_events = db.query(models.UnifiedEvent).count()
        all_matches = db.query(models.Match).count()

        print(f"\n  This match: {total} events (match_id={dashboard_match_id})")
        print(f"  Total events in DB: {all_events}")
        print(f"  Total matches in DB: {all_matches}")
        print(f"\n  CSV exported to: {csv_path}")
        print(f"  (Use this CSV to test the dashboard upload flow)")
        print(f"\nNext steps:")
        print(f"  1. Start the dashboard:  cd backend && python main.py")
        print(f"  2. Open http://localhost:3000/visuals")
        print(f"  3. Select match: {home} vs {away}")
        print(f"  4. All visualizations should populate!")

    finally:
        db.close()


if __name__ == "__main__":
    main()
