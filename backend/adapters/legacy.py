"""
Legacy Format to Unified Schema Adapter

Converts the current 0-100 normalized coordinate format used by the
Soccer Dashboard to the unified event schema with StatsBomb 120x80 coordinates.

This adapter handles migration of existing event data.
"""

from typing import Optional, Any
from datetime import datetime
import uuid

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from unified_schema import (
    EventType, Outcome, BodyPart, DataSource,
    UnifiedEvent, UnifiedEventCreate, CoordinateConverter
)
from validators import normalize_event_type


class LegacyAdapter:
    """Converts legacy Soccer Dashboard events to unified schema"""

    # Legacy event type mappings (current format uses simple strings)
    EVENT_TYPE_MAP = {
        # Common types from CSV imports
        "Shot": EventType.SHOT,
        "Pass": EventType.PASS,
        "Goal": EventType.GOAL,
        "Cross": EventType.CROSS,
        "Dribble": EventType.DRIBBLE,
        "Tackle": EventType.TACKLE,
        "Interception": EventType.INTERCEPTION,
        "Clearance": EventType.CLEARANCE,
        "Block": EventType.BLOCK,
        "Foul": EventType.FOUL_COMMITTED,
        "Yellow Card": EventType.YELLOW_CARD,
        "Red Card": EventType.RED_CARD,
        "Free Kick": EventType.FREE_KICK,
        "Corner": EventType.CORNER,
        "Throw In": EventType.THROW_IN,
        "Penalty": EventType.PENALTY,
        "Save": EventType.GOALKEEPER_SAVE,
        "Header": EventType.AERIAL_DUEL,
        "Offside": EventType.OFFSIDE,
    }

    @classmethod
    def convert_event(
        cls,
        event: dict,
        match_id: Optional[int] = None
    ) -> Optional[UnifiedEventCreate]:
        """
        Convert a single legacy event to unified schema.

        Args:
            event: Legacy event dictionary (from existing Event table)
            match_id: Override match_id if not in event

        Returns:
            UnifiedEventCreate or None if conversion fails
        """
        # Get match_id from event or parameter
        final_match_id = event.get("match_id", match_id)
        if final_match_id is None:
            # Use a placeholder if no match_id
            final_match_id = 0

        # Get event type
        legacy_type = event.get("event_type", "")
        event_type = cls.EVENT_TYPE_MAP.get(legacy_type)

        if not event_type:
            # Try normalized mapping
            event_type = normalize_event_type(legacy_type)
            if not event_type:
                # Default to pass for unknown types with coordinates
                event_type = EventType.PASS

        # Get coordinates and convert from 0-100 to 120x80
        raw_x = float(event.get("x", 50))
        raw_y = float(event.get("y", 50))
        x, y = CoordinateConverter.from_normalized(raw_x, raw_y)

        # Get end location if available (x2, y2 in legacy format)
        end_x, end_y = None, None
        raw_x2 = event.get("x2")
        raw_y2 = event.get("y2")

        if raw_x2 is not None and raw_y2 is not None:
            try:
                end_x, end_y = CoordinateConverter.from_normalized(
                    float(raw_x2), float(raw_y2)
                )
            except (ValueError, TypeError):
                pass

        # Get timestamp from mins/secs
        mins = int(event.get("mins", 0))
        secs = int(event.get("secs", 0))
        timestamp = mins * 60 + secs

        # Determine period from timestamp (rough estimate)
        # First half: 0-45 min, Second half: 45-90 min
        period = 1 if mins < 45 else 2

        # Get team and player
        team = event.get("team", "Unknown")
        player_name = event.get("player")

        # Calculate if progressive
        is_progressive = False
        if end_x is not None and end_y is not None:
            is_progressive = CoordinateConverter.is_progressive(x, y, end_x, end_y)

        try:
            return UnifiedEventCreate(
                match_id=final_match_id,
                timestamp=timestamp,
                period=period,
                team=team,
                event_type=event_type,
                x=x,
                y=y,
                source=DataSource.MANUAL,
                player_name=player_name,
                player_id=None,  # Could be looked up later
                end_x=end_x,
                end_y=end_y,
                outcome=None,
                body_part=None,
                sub_type=None,
                xg=None,
                is_progressive=is_progressive,
                confidence=1.0,  # Manual data is assumed accurate
                raw_source_data=event,
            )
        except Exception as e:
            print(f"Error converting legacy event: {e}")
            return None

    @classmethod
    def convert_batch(
        cls,
        events: list[dict],
        match_id: Optional[int] = None
    ) -> list[UnifiedEventCreate]:
        """
        Convert multiple legacy events to unified schema.

        Args:
            events: List of legacy event dictionaries
            match_id: Override match_id for all events

        Returns:
            List of UnifiedEventCreate objects
        """
        unified_events = []

        for event in events:
            converted = cls.convert_event(event, match_id)
            if converted:
                unified_events.append(converted)

        return unified_events

    @classmethod
    def convert_from_csv_row(
        cls,
        row: dict,
        match_id: Optional[int] = None
    ) -> Optional[UnifiedEventCreate]:
        """
        Convert a CSV row to unified schema.

        Expected CSV columns: Team, Player, Event, Mins, Secs, X, Y, X2, Y2

        Args:
            row: CSV row dictionary
            match_id: Match ID for the event

        Returns:
            UnifiedEventCreate or None if conversion fails
        """
        # Map CSV columns to legacy format
        legacy_event = {
            "match_id": match_id,
            "team": row.get("Team", ""),
            "player": row.get("Player", ""),
            "event_type": row.get("Event", ""),
            "mins": int(row.get("Mins", 0)) if row.get("Mins", "-") != "-" else 0,
            "secs": int(row.get("Secs", 0)) if row.get("Secs", "-") != "-" else 0,
            "x": float(row.get("X", 50)) if row.get("X", "-") != "-" else 50,
            "y": float(row.get("Y", 50)) if row.get("Y", "-") != "-" else 50,
        }

        # Handle optional end coordinates
        x2 = row.get("X2", "-")
        y2 = row.get("Y2", "-")
        if x2 != "-" and x2:
            legacy_event["x2"] = float(x2)
        if y2 != "-" and y2:
            legacy_event["y2"] = float(y2)

        return cls.convert_event(legacy_event, match_id)

    @classmethod
    def load_csv(cls, filepath: str, match_id: Optional[int] = None) -> list[UnifiedEventCreate]:
        """
        Load and convert a legacy CSV file.

        Args:
            filepath: Path to the CSV file
            match_id: Match ID for all events

        Returns:
            List of UnifiedEventCreate objects
        """
        import csv

        events = []

        with open(filepath, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                converted = cls.convert_from_csv_row(row, match_id)
                if converted:
                    events.append(converted)

        return events

    @classmethod
    def migrate_from_database(cls, db_events: list, match_id: Optional[int] = None) -> list[UnifiedEventCreate]:
        """
        Migrate events from the existing Event SQLAlchemy model.

        Args:
            db_events: List of Event model instances
            match_id: Override match_id (if None, uses event.match_id)

        Returns:
            List of UnifiedEventCreate objects
        """
        unified_events = []

        for db_event in db_events:
            event_dict = {
                "id": db_event.id,
                "match_id": db_event.match_id,
                "team": db_event.team,
                "player": db_event.player,
                "event_type": db_event.event_type,
                "mins": db_event.mins,
                "secs": db_event.secs,
                "x": db_event.x,
                "y": db_event.y,
                "x2": db_event.x2,
                "y2": db_event.y2,
            }

            converted = cls.convert_event(event_dict, match_id or db_event.match_id)
            if converted:
                unified_events.append(converted)

        return unified_events


def convert_coordinates_only(x: float, y: float) -> tuple[float, float]:
    """
    Simple utility to convert 0-100 coordinates to 120x80.

    Args:
        x: X coordinate in 0-100 range
        y: Y coordinate in 0-100 range

    Returns:
        Tuple of (x, y) in StatsBomb 120x80 coordinates
    """
    return CoordinateConverter.from_normalized(x, y)


def convert_coordinates_back(x: float, y: float) -> tuple[float, float]:
    """
    Simple utility to convert 120x80 coordinates back to 0-100.

    Args:
        x: X coordinate in 0-120 range
        y: Y coordinate in 0-80 range

    Returns:
        Tuple of (x, y) in normalized 0-100 coordinates
    """
    return CoordinateConverter.to_normalized(x, y)
