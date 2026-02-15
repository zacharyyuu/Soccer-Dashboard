"""
CV Pipeline CSV to Unified Schema Adapter

Converts the three CSV files output by the CV pipeline (running on Google Colab)
into the dashboard's internal formats:
  - events.csv    → UnifiedEventCreate (for unified_events table)
  - tracking.csv  → Position dicts (for positions table, 0-100 coordinates)
  - summary.csv   → PlayerStats-compatible dicts (for player_stats table)

The pipeline outputs StatsBomb 120x80 coordinates. Events are stored as-is
(the dashboard uses 120x80 internally). Tracking data is converted to 0-100
for the legacy Position model.

Uses pipeline_schema.py for validation before conversion.
"""

from typing import Optional
import csv
import io
import uuid

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from unified_schema import (
    EventType, Outcome, BodyPart, DataSource,
    UnifiedEventCreate, CoordinateConverter
)
from pipeline_schema import (
    validate_events_csv, validate_tracking_csv, validate_summary_csv,
    EventRow, TrackingRow, SummaryRow, ValidationError,
)


class CVPipelineAdapter:
    """Converts CV pipeline CSV outputs to dashboard internal formats."""

    # =========================================================================
    # events.csv → UnifiedEventCreate
    # =========================================================================

    @classmethod
    def convert_events_csv(
        cls,
        csv_content: str,
        match_id: Optional[int] = None,
    ) -> tuple[list[UnifiedEventCreate], list[str]]:
        """
        Validate and convert a CV pipeline events.csv into UnifiedEventCreate objects.

        Args:
            csv_content: Raw CSV string
            match_id: Override match_id for all events (uses CSV value if None)

        Returns:
            (events, errors) — events is a list of UnifiedEventCreate,
            errors is a list of human-readable error strings.
        """
        valid_rows, validation_errors = validate_events_csv(csv_content)
        errors = [f"Row {e.row_number}, {e.column}: {e.message}" for e in validation_errors]

        events = []
        for row in valid_rows:
            converted = cls._event_row_to_unified(row, match_id)
            if converted:
                events.append(converted)

        return events, errors

    @classmethod
    def _event_row_to_unified(
        cls,
        row: EventRow,
        match_id_override: Optional[int] = None,
    ) -> Optional[UnifiedEventCreate]:
        """Convert a validated EventRow to UnifiedEventCreate."""
        try:
            # Map string event type to EventType enum
            event_type = EventType(row.event_type)

            # Map outcome string to Outcome enum
            outcome = None
            if row.outcome:
                try:
                    outcome = Outcome(row.outcome)
                except ValueError:
                    pass  # Unknown outcome — leave as None

            # Map body_part string to BodyPart enum
            body_part = None
            if row.body_part:
                try:
                    body_part = BodyPart(row.body_part)
                except ValueError:
                    pass

            # Map source string to DataSource enum
            source = DataSource(row.source)

            return UnifiedEventCreate(
                match_id=match_id_override or row.match_id,
                timestamp=row.timestamp,
                period=row.period,
                team=row.team,
                event_type=event_type,
                x=row.x,
                y=row.y,
                source=source,
                player_name=row.player_name,
                player_id=row.player_id,
                end_x=row.end_x,
                end_y=row.end_y,
                outcome=outcome,
                body_part=body_part,
                sub_type=row.sub_type,
                xg=row.xg,
                is_progressive=row.is_progressive,
                confidence=row.confidence,
                raw_source_data={"pipeline_id": row.id} if row.id else None,
            )
        except (ValueError, TypeError) as e:
            return None

    # =========================================================================
    # tracking.csv → Position dicts (0-100 coordinates)
    # =========================================================================

    @classmethod
    def convert_tracking_csv(
        cls,
        csv_content: str,
        match_id: int,
        tracker_to_player: Optional[dict[int, int]] = None,
        sample_rate: int = 25,
    ) -> tuple[list[dict], list[str]]:
        """
        Validate and convert CV pipeline tracking.csv into Position-compatible dicts.

        The Position model uses 0-100 normalized coordinates, so this method
        converts from the pipeline's 120x80 StatsBomb coordinates.

        At 25 FPS with 22 players, a 90-minute match has ~3M rows. The
        sample_rate parameter keeps every Nth frame to reduce database size.
        Default 25 means 1 position per second per player (~2000 rows/player).

        Args:
            csv_content: Raw CSV string
            match_id: Match ID for all positions
            tracker_to_player: Optional map of tracker_id → player_id
            sample_rate: Keep every Nth frame (default=25 for 1/sec at 25fps)

        Returns:
            (positions, errors) — positions is a list of dicts with keys:
            {player_id, match_id, timestamp, x, y}
        """
        valid_rows, validation_errors = validate_tracking_csv(csv_content)
        errors = [f"Row {e.row_number}, {e.column}: {e.message}" for e in validation_errors]

        positions = []
        for row in valid_rows:
            # Downsample: only keep every Nth frame
            if sample_rate > 1 and row.frame_id % sample_rate != 0:
                continue

            # Convert 120x80 → 0-100
            norm_x, norm_y = CoordinateConverter.to_normalized(row.x, row.y)

            # Resolve player_id from tracker mapping
            player_id = None
            if tracker_to_player and row.tracker_id in tracker_to_player:
                player_id = tracker_to_player[row.tracker_id]
            else:
                # Use negative tracker_id as placeholder (won't FK-match, but
                # preserves identity for grouping). The frontend can filter these.
                player_id = -row.tracker_id

            positions.append({
                "player_id": player_id,
                "match_id": match_id,
                "timestamp": row.timestamp,
                "x": round(norm_x, 2),
                "y": round(norm_y, 2),
            })

        return positions, errors

    # =========================================================================
    # summary.csv → PlayerStats-compatible dicts
    # =========================================================================

    @classmethod
    def convert_summary_csv(
        cls,
        csv_content: str,
        match_id: Optional[int] = None,
        tracker_to_player: Optional[dict[int, int]] = None,
    ) -> tuple[list[dict], list[str]]:
        """
        Validate and convert CV pipeline summary.csv into PlayerStats-compatible dicts.

        The returned dicts have keys matching the PlayerStats model columns.
        Fields the CV pipeline cannot provide (goals, assists, xG, etc.) are
        set to 0 — they should be filled from manual tagging or event data.

        Args:
            csv_content: Raw CSV string
            match_id: Override match_id (uses CSV value if None)
            tracker_to_player: Optional map of tracker_id → player_id

        Returns:
            (stats_list, errors) — stats_list is a list of dicts ready for
            PlayerStats model insertion.
        """
        valid_rows, validation_errors = validate_summary_csv(csv_content)
        errors = [f"Row {e.row_number}, {e.column}: {e.message}" for e in validation_errors]

        stats_list = []
        for row in valid_rows:
            # Resolve player_id
            player_id = row.player_id
            if player_id is None and tracker_to_player:
                player_id = tracker_to_player.get(row.tracker_id)

            if player_id is None:
                errors.append(
                    f"Tracker {row.tracker_id}: no player_id mapping, skipped"
                )
                continue

            stats_list.append({
                "player_id": player_id,
                "match_id": match_id or row.match_id,
                "half": row.period,  # PlayerStats uses "half" not "period"
                "minutes_played": int(row.minutes_played),
                "distance_covered": row.total_distance_m,
                "high_speed_distance": row.high_speed_running_m,
                "sprints": row.sprint_count,
                # Fields the CV pipeline cannot provide — set to 0
                "goals": 0,
                "assists": 0,
                "shots": 0,
                "shots_on_target": 0,
                "xg": 0.0,
                "passes_completed": 0,
                "passes_attempted": 0,
                "long_passes_completed": 0,
                "long_passes_attempted": 0,
                "dribbles_completed": 0,
                "dribbles_attempted": 0,
                "duels_won": 0,
                "duels_total": 0,
                "interceptions": 0,
                "clearances": 0,
                "tackles": 0,
                "tackles_won": 0,
                "fouls": 0,
                "fouls_suffered": 0,
                "yellow_cards": 0,
                "red_cards": 0,
            })

        return stats_list, errors

    # =========================================================================
    # Utility: load from file path
    # =========================================================================

    @classmethod
    def load_events_file(
        cls,
        filepath: str,
        match_id: Optional[int] = None,
    ) -> tuple[list[UnifiedEventCreate], list[str]]:
        """Load and convert an events.csv file from disk."""
        with open(filepath, "r", encoding="utf-8") as f:
            return cls.convert_events_csv(f.read(), match_id)

    @classmethod
    def load_tracking_file(
        cls,
        filepath: str,
        match_id: int,
        tracker_to_player: Optional[dict[int, int]] = None,
        sample_rate: int = 25,
    ) -> tuple[list[dict], list[str]]:
        """Load and convert a tracking.csv file from disk."""
        with open(filepath, "r", encoding="utf-8") as f:
            return cls.convert_tracking_csv(
                f.read(), match_id, tracker_to_player, sample_rate
            )

    @classmethod
    def load_summary_file(
        cls,
        filepath: str,
        match_id: Optional[int] = None,
        tracker_to_player: Optional[dict[int, int]] = None,
    ) -> tuple[list[dict], list[str]]:
        """Load and convert a summary.csv file from disk."""
        with open(filepath, "r", encoding="utf-8") as f:
            return cls.convert_summary_csv(
                f.read(), match_id, tracker_to_player
            )
