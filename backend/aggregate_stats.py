#!/usr/bin/env python3
"""
Aggregate unified_events into player_stats rows.

Computes per-player, per-match statistics from event-level data
and inserts into player_stats table. Auto-creates Player records
for new player names.

Usage:
    cd backend
    python aggregate_stats.py              # All matches with unified events
    python aggregate_stats.py --match 10   # Specific match only
"""

import argparse
import json
import math
import sys
import os
from collections import defaultdict
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import SessionLocal
import models


def get_or_create_player(db, name: str, team: str) -> int:
    """Find existing player by name or create a new one. Returns player_id."""
    player = db.query(models.Player).filter(models.Player.name == name).first()
    if player:
        return player.id

    player = models.Player(name=name, team=team)
    db.add(player)
    db.flush()  # Get the ID without committing
    return player.id


def compute_pass_distance_m(x1: float, y1: float, x2: float, y2: float) -> float:
    """Compute pass distance in meters from StatsBomb coordinates (120x80 → 105x68m)."""
    dx = (x2 - x1) * (105.0 / 120.0)
    dy = (y2 - y1) * (68.0 / 80.0)
    return math.sqrt(dx * dx + dy * dy)


def find_assists(events: list[models.UnifiedEvent]) -> dict[str, int]:
    """
    Find assists by matching passes to goals.

    Heuristic: for each goal, find the last completed pass by the same team
    within 15 seconds before the goal. Credit that passer with an assist.
    """
    assists: dict[str, int] = defaultdict(int)

    goals = [e for e in events if e.event_type == "Goal"]
    passes = [e for e in events if e.event_type == "Pass" and e.outcome != "Failure"]

    for goal in goals:
        # Find the last completed pass by the same team before this goal
        best_pass = None
        for p in passes:
            if (p.team == goal.team
                    and p.player_name != goal.player_name
                    and 0 < (goal.timestamp - p.timestamp) <= 15
                    and p.period == goal.period):
                if best_pass is None or p.timestamp > best_pass.timestamp:
                    best_pass = p

        if best_pass and best_pass.player_name:
            assists[best_pass.player_name] += 1

    return assists


def aggregate_match(db, match_id: int, dry_run: bool = False) -> dict:
    """
    Aggregate unified_events for a match into player_stats rows.

    Returns summary dict with counts.
    """
    # Fetch all events for this match
    events = (
        db.query(models.UnifiedEvent)
        .filter(models.UnifiedEvent.match_id == match_id)
        .order_by(models.UnifiedEvent.timestamp)
        .all()
    )

    if not events:
        return {"match_id": match_id, "error": "No unified events found"}

    # Get match info
    match = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not match:
        return {"match_id": match_id, "error": "Match not found"}

    # Find assists across the match
    assist_map = find_assists(events)

    # Group events by player
    player_events: dict[str, list[models.UnifiedEvent]] = defaultdict(list)
    for e in events:
        if e.player_name:
            player_events[e.player_name].append(e)

    # Determine teams in this match
    teams_in_match = set(e.team for e in events if e.team)

    print(f"\n  Match {match_id}: {match.team} vs {match.opponent}")
    print(f"  Teams in events: {', '.join(teams_in_match)}")
    print(f"  Players: {len(player_events)}")
    print(f"  Total events: {len(events)}")

    # Delete existing player_stats for this match to avoid duplicates
    existing = db.query(models.PlayerStats).filter(
        models.PlayerStats.match_id == match_id
    ).count()
    if existing > 0:
        print(f"  Replacing {existing} existing player_stats rows")
        db.query(models.PlayerStats).filter(
            models.PlayerStats.match_id == match_id
        ).delete()

    created_players = 0
    created_stats = 0

    for player_name, pevents in player_events.items():
        team = pevents[0].team

        # Get or create Player record
        player_id = get_or_create_player(db, player_name, team)
        if db.query(models.Player).filter(models.Player.id == player_id).first().created_at.date() == datetime.utcnow().date():
            created_players += 1

        # Compute stats
        stats = compute_player_stats(pevents, player_name, assist_map)

        # Create player_stats row (full match)
        ps = models.PlayerStats(
            player_id=player_id,
            match_id=match_id,
            half=None,  # Full match
            minutes_played=stats["minutes_played"],
            goals=stats["goals"],
            assists=stats["assists"],
            shots=stats["shots"],
            shots_on_target=stats["shots_on_target"],
            xg=stats["xg"],
            passes_completed=stats["passes_completed"],
            passes_attempted=stats["passes_attempted"],
            long_passes_completed=stats["long_passes_completed"],
            long_passes_attempted=stats["long_passes_attempted"],
            crosses_completed=stats["crosses_completed"],
            crosses_attempted=stats["crosses_attempted"],
            passes_final_third_completed=stats["passes_final_third_completed"],
            passes_final_third_attempted=stats["passes_final_third_attempted"],
            dribbles_completed=stats["dribbles_completed"],
            dribbles_attempted=stats["dribbles_attempted"],
            duels_won=stats["duels_won"],
            duels_total=stats["duels_total"],
            interceptions=stats["interceptions"],
            clearances=stats["clearances"],
            tackles=stats["tackles"],
            tackles_won=stats["tackles_won"],
            fouls=stats["fouls"],
            fouls_suffered=stats["fouls_suffered"],
            yellow_cards=stats["yellow_cards"],
            red_cards=stats["red_cards"],
            distance_covered=0.0,
            high_speed_distance=0.0,
            sprints=0,
        )

        if not dry_run:
            db.add(ps)
        created_stats += 1

    if not dry_run:
        db.commit()

    # Print top performers
    print(f"\n  Created: {created_players} new players, {created_stats} stat rows")
    print_top_performers(player_events, assist_map)

    return {
        "match_id": match_id,
        "players": len(player_events),
        "stats_created": created_stats,
        "players_created": created_players,
    }


def compute_player_stats(
    events: list[models.UnifiedEvent],
    player_name: str,
    assist_map: dict[str, int],
) -> dict:
    """Compute all player stats from their events."""

    # Basic counts by event type
    goals = sum(1 for e in events if e.event_type == "Goal")

    shots_all = [e for e in events if e.event_type in ("Shot", "Goal")]
    shots = len(shots_all)
    shots_on_target = sum(
        1 for e in shots_all
        if e.outcome in ("Goal", "Saved", "On Target")
    )
    xg = sum(e.xg or 0 for e in shots_all)

    # Passes
    passes_all = [e for e in events if e.event_type == "Pass"]
    passes_attempted = len(passes_all)
    passes_failed = sum(1 for p in passes_all if p.outcome == "Failure")
    passes_completed = passes_attempted - passes_failed

    # Long passes (> 32m)
    long_passes_attempted = 0
    long_passes_completed = 0
    for p in passes_all:
        if p.end_x is not None and p.end_y is not None:
            dist = compute_pass_distance_m(p.x, p.y, p.end_x, p.end_y)
            if dist > 32:
                long_passes_attempted += 1
                if p.outcome != "Failure":
                    long_passes_completed += 1

    # Crosses (from raw StatsBomb data: pass.cross = true)
    crosses_attempted = 0
    crosses_completed = 0
    for p in passes_all:
        if p.raw_source_data:
            raw = p.raw_source_data if isinstance(p.raw_source_data, dict) else json.loads(p.raw_source_data) if isinstance(p.raw_source_data, str) else {}
            if raw.get("pass", {}).get("cross"):
                crosses_attempted += 1
                if p.outcome != "Failure":
                    crosses_completed += 1

    # Passes into the final third (end_x > 80 in StatsBomb 120x80 coords)
    passes_final_third_attempted = 0
    passes_final_third_completed = 0
    for p in passes_all:
        if p.end_x is not None and p.end_x > 80:
            passes_final_third_attempted += 1
            if p.outcome != "Failure":
                passes_final_third_completed += 1

    # Dribbles
    dribbles_all = [e for e in events if e.event_type == "Dribble"]
    dribbles_attempted = len(dribbles_all)
    dribbles_completed = sum(
        1 for d in dribbles_all if d.outcome not in ("Failure", "Lost")
    )

    # Duels (ground + aerial) — extract outcomes from raw StatsBomb data
    duels_all = [e for e in events if e.event_type in ("Ground Duel", "Aerial Duel")]
    duels_total = len(duels_all)
    duels_won = 0
    tackles = 0
    tackles_won = 0
    for d in duels_all:
        # Check unified event outcome first
        duel_outcome = d.outcome
        duel_type = None
        # Extract from raw StatsBomb data if available
        if d.raw_source_data:
            raw = d.raw_source_data if isinstance(d.raw_source_data, dict) else json.loads(d.raw_source_data) if isinstance(d.raw_source_data, str) else {}
            duel_data = raw.get("duel", {}) if raw else {}
            duel_type = duel_data.get("type", {}).get("name")
            if not duel_outcome:
                raw_outcome = duel_data.get("outcome", {}).get("name", "")
                if raw_outcome in ("Won", "Success In Play", "Success Out"):
                    duel_outcome = "Won"
        if duel_outcome == "Won":
            duels_won += 1
        # StatsBomb encodes tackles as duel.type.name == "Tackle"
        if duel_type == "Tackle":
            tackles += 1
            if duel_outcome == "Won":
                tackles_won += 1

    # Also count explicit Tackle events (non-StatsBomb sources)
    explicit_tackles = [e for e in events if e.event_type == "Tackle"]
    tackles += len(explicit_tackles)
    tackles_won += sum(1 for t in explicit_tackles if t.outcome == "Won")

    # Defensive
    interceptions = sum(1 for e in events if e.event_type == "Interception")
    clearances = sum(1 for e in events if e.event_type == "Clearance")

    # Fouls
    fouls = sum(1 for e in events if e.event_type == "Foul Committed")
    fouls_suffered = sum(1 for e in events if e.event_type == "Foul Won")

    # Cards — check both explicit card events and foul metadata
    yellow_cards = sum(1 for e in events if e.event_type == "Yellow Card")
    red_cards = sum(1 for e in events if e.event_type == "Red Card")
    # StatsBomb stores cards inside foul_committed raw data
    for e in events:
        if e.event_type == "Foul Committed" and e.raw_source_data:
            raw = e.raw_source_data if isinstance(e.raw_source_data, dict) else json.loads(e.raw_source_data) if isinstance(e.raw_source_data, str) else {}
            card_name = raw.get("foul_committed", {}).get("card", {}).get("name", "")
            if "Yellow" in card_name:
                yellow_cards += 1
            elif "Red" in card_name or "Second Yellow" in card_name:
                red_cards += 1

    # Minutes played estimate (from first to last event timestamp)
    timestamps = [e.timestamp for e in events]
    if timestamps:
        min_ts = min(timestamps)
        max_ts = max(timestamps)
        # Rough estimate: span of player's events, minimum 1 minute
        minutes_played = max(1, int((max_ts - min_ts) / 60))
    else:
        minutes_played = 0

    # Assists from assist map
    assists = assist_map.get(player_name, 0)

    return {
        "goals": goals,
        "assists": assists,
        "shots": shots,
        "shots_on_target": shots_on_target,
        "xg": round(xg, 4),
        "passes_completed": passes_completed,
        "passes_attempted": passes_attempted,
        "long_passes_completed": long_passes_completed,
        "long_passes_attempted": long_passes_attempted,
        "crosses_completed": crosses_completed,
        "crosses_attempted": crosses_attempted,
        "passes_final_third_completed": passes_final_third_completed,
        "passes_final_third_attempted": passes_final_third_attempted,
        "dribbles_completed": dribbles_completed,
        "dribbles_attempted": dribbles_attempted,
        "duels_won": duels_won,
        "duels_total": duels_total,
        "interceptions": interceptions,
        "clearances": clearances,
        "tackles": tackles,
        "tackles_won": tackles_won,
        "fouls": fouls,
        "fouls_suffered": fouls_suffered,
        "yellow_cards": yellow_cards,
        "red_cards": red_cards,
        "minutes_played": minutes_played,
    }


def print_top_performers(
    player_events: dict[str, list],
    assist_map: dict[str, int],
):
    """Print a summary of top performers."""
    # Compute quick stats for printing
    player_stats = {}
    for name, evts in player_events.items():
        goals = sum(1 for e in evts if e.event_type == "Goal")
        assists = assist_map.get(name, 0)
        passes = sum(1 for e in evts if e.event_type == "Pass")
        shots = sum(1 for e in evts if e.event_type in ("Shot", "Goal"))
        xg = sum(e.xg or 0 for e in evts if e.event_type in ("Shot", "Goal"))
        tackles = sum(1 for e in evts if e.event_type == "Tackle")
        player_stats[name] = {
            "goals": goals, "assists": assists, "passes": passes,
            "shots": shots, "xg": xg, "tackles": tackles,
            "total": len(evts),
        }

    # Top scorers
    scorers = [(n, s) for n, s in player_stats.items() if s["goals"] > 0]
    if scorers:
        print("\n  Top scorers:")
        for name, s in sorted(scorers, key=lambda x: -x[1]["goals"]):
            print(f"    {name:25}: {s['goals']}G {s['assists']}A ({s['xg']:.2f} xG)")

    # Top passers
    passers = sorted(player_stats.items(), key=lambda x: -x[1]["passes"])[:5]
    print("\n  Top passers:")
    for name, s in passers:
        print(f"    {name:25}: {s['passes']} passes")


def main():
    parser = argparse.ArgumentParser(description="Aggregate unified events into player stats")
    parser.add_argument("--match", type=int, help="Specific match_id to aggregate")
    parser.add_argument("--dry-run", action="store_true", help="Don't write to database")
    args = parser.parse_args()

    print("=" * 60)
    print("Aggregate Unified Events → Player Stats")
    print("=" * 60)

    db = SessionLocal()
    try:
        if args.match:
            # Specific match
            result = aggregate_match(db, args.match, dry_run=args.dry_run)
            results = [result]
        else:
            # All matches that have unified events
            match_ids = (
                db.query(models.UnifiedEvent.match_id)
                .distinct()
                .all()
            )
            match_ids = [m[0] for m in match_ids]
            print(f"\nFound {len(match_ids)} matches with unified events: {match_ids}")

            results = []
            for mid in sorted(match_ids):
                result = aggregate_match(db, mid, dry_run=args.dry_run)
                results.append(result)

        # Summary
        print("\n" + "=" * 60)
        print("SUMMARY")
        print("=" * 60)
        total_stats = sum(r.get("stats_created", 0) for r in results)
        total_players = sum(r.get("players_created", 0) for r in results)
        print(f"  Matches processed: {len(results)}")
        print(f"  Player stats created: {total_stats}")
        print(f"  New players created: {total_players}")
        if args.dry_run:
            print("  (DRY RUN — nothing written to database)")

        # Verify
        if not args.dry_run:
            total_in_db = db.query(models.PlayerStats).count()
            total_players_in_db = db.query(models.Player).count()
            print(f"\n  Total player_stats in DB: {total_in_db}")
            print(f"  Total players in DB: {total_players_in_db}")

    finally:
        db.close()


if __name__ == "__main__":
    main()
