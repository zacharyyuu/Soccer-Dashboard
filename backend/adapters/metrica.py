"""
Metrica Sports CSV/XML to Unified Schema Adapter

Converts Metrica Sports data formats to the unified event schema.
Metrica uses 0-1 normalized coordinates which need conversion to 120x80.

Metrica Sports Open Data: https://github.com/metrica-sports/sample-data
"""

from typing import Optional, Any
from datetime import datetime
import csv
import xml.etree.ElementTree as ET
import uuid

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from unified_schema import (
    EventType, Outcome, BodyPart, DataSource,
    UnifiedEvent, UnifiedEventCreate, CoordinateConverter
)
from validators import normalize_event_type


class MetricaAdapter:
    """Converts Metrica Sports events to unified schema"""

    # Metrica event type mappings
    EVENT_TYPE_MAP = {
        "PASS": EventType.PASS,
        "BALL LOST": EventType.DISPOSSESSED,
        "BALL OUT": EventType.MISCONTROL,
        "CHALLENGE": EventType.GROUND_DUEL,
        "RECOVERY": EventType.BALL_RECOVERY,
        "SHOT": EventType.SHOT,
        "SAVE ATTEMPT": EventType.GOALKEEPER_SAVE,
        "SAVE": EventType.GOALKEEPER_SAVE,
        "CARRY": EventType.CARRY,
        "FAULT RECEIVED": EventType.FOUL_WON,
        "OFFSIDE": EventType.OFFSIDE,
        "CARD": EventType.YELLOW_CARD,
        "SET PIECE": EventType.FREE_KICK,
        "AERIAL": EventType.AERIAL_DUEL,
        "TACKLE": EventType.TACKLE,
        "CLEARANCE": EventType.CLEARANCE,
        "INTERCEPTION": EventType.INTERCEPTION,
    }

    # Metrica subtype mappings for set pieces
    SET_PIECE_TYPE_MAP = {
        "FREE KICK": EventType.FREE_KICK,
        "GOAL KICK": EventType.GOAL_KICK,
        "CORNER KICK": EventType.CORNER,
        "THROW IN": EventType.THROW_IN,
        "KICK OFF": EventType.PASS,
        "PENALTY": EventType.PENALTY,
    }

    @classmethod
    def convert_event(
        cls,
        event: dict,
        match_id: int,
        frame_rate: float = 25.0
    ) -> Optional[UnifiedEventCreate]:
        """
        Convert a single Metrica event to unified schema.

        Args:
            event: Metrica event dictionary
            match_id: Match ID for the unified event
            frame_rate: Video frame rate for timestamp calculation

        Returns:
            UnifiedEventCreate or None if event type is not supported
        """
        # Get event type
        metrica_type = event.get("Type", event.get("type", "")).upper()

        event_type = cls.EVENT_TYPE_MAP.get(metrica_type)

        # Handle set pieces specially
        if event_type == EventType.FREE_KICK:
            subtype = event.get("Subtype", event.get("subtype", "")).upper()
            if subtype in cls.SET_PIECE_TYPE_MAP:
                event_type = cls.SET_PIECE_TYPE_MAP[subtype]

        if not event_type:
            # Try normalized mapping
            event_type = normalize_event_type(metrica_type)
            if not event_type:
                return None

        # Check for goal
        if event_type == EventType.SHOT:
            subtype = event.get("Subtype", event.get("subtype", "")).upper()
            if "-GOAL" in subtype or subtype == "GOAL":
                event_type = EventType.GOAL

        # Get coordinates and convert from 0-1 to 120x80
        start_x = float(event.get("Start X", event.get("start_x", 0.5)))
        start_y = float(event.get("Start Y", event.get("start_y", 0.5)))
        x, y = CoordinateConverter.from_metrica(start_x, start_y)

        # Get end location if available
        end_x, end_y = None, None
        raw_end_x = event.get("End X", event.get("end_x"))
        raw_end_y = event.get("End Y", event.get("end_y"))

        if raw_end_x is not None and raw_end_y is not None:
            try:
                end_x, end_y = CoordinateConverter.from_metrica(
                    float(raw_end_x), float(raw_end_y)
                )
            except (ValueError, TypeError):
                pass

        # Get timestamp from frame or time
        timestamp = 0.0
        if "Start Frame" in event or "start_frame" in event:
            frame = int(event.get("Start Frame", event.get("start_frame", 0)))
            timestamp = frame / frame_rate
        elif "Start Time [s]" in event:
            timestamp = float(event.get("Start Time [s]", 0))
        elif "start_time" in event:
            timestamp = float(event.get("start_time", 0))

        # Get period
        period = 1
        period_val = event.get("Period", event.get("period", 1))
        try:
            period = int(period_val)
        except (ValueError, TypeError):
            period = 1

        # Get team
        team = event.get("Team", event.get("team", "Unknown"))

        # Get player
        player_name = event.get("From", event.get("from", event.get("Player", event.get("player"))))
        player_id = None  # Metrica doesn't typically provide numeric IDs

        # Get outcome from subtype
        outcome = cls._parse_outcome(event, event_type)

        # Get sub-type
        sub_type = event.get("Subtype", event.get("subtype"))

        # Calculate if progressive
        is_progressive = False
        if end_x is not None and end_y is not None:
            is_progressive = CoordinateConverter.is_progressive(x, y, end_x, end_y)

        try:
            return UnifiedEventCreate(
                match_id=match_id,
                timestamp=timestamp,
                period=period,
                team=team,
                event_type=event_type,
                x=x,
                y=y,
                source=DataSource.METRICA,
                player_name=player_name,
                player_id=player_id,
                end_x=end_x,
                end_y=end_y,
                outcome=outcome,
                body_part=None,  # Metrica doesn't typically provide this
                sub_type=sub_type,
                xg=None,  # Metrica doesn't typically provide xG
                is_progressive=is_progressive,
                confidence=1.0,  # Metrica data is tracking-based
                raw_source_data=event,
            )
        except Exception as e:
            print(f"Error converting Metrica event: {e}")
            return None

    @classmethod
    def _parse_outcome(cls, event: dict, event_type: EventType) -> Optional[Outcome]:
        """Parse outcome from Metrica event"""
        subtype = event.get("Subtype", event.get("subtype", "")).upper()

        # Check for common outcome indicators
        if "WON" in subtype:
            return Outcome.WON
        if "LOST" in subtype:
            return Outcome.LOST
        if "GOAL" in subtype:
            return Outcome.GOAL
        if "SAVED" in subtype or "SAVE" in subtype:
            return Outcome.SAVED
        if "BLOCKED" in subtype:
            return Outcome.BLOCKED
        if "OFF TARGET" in subtype or "MISS" in subtype:
            return Outcome.OFF_TARGET
        if "ON TARGET" in subtype:
            return Outcome.ON_TARGET

        # For passes, check if there's an end location (implies success)
        if event_type == EventType.PASS:
            end_x = event.get("End X", event.get("end_x"))
            if end_x is not None:
                return Outcome.SUCCESS

        return None

    @classmethod
    def convert_match_csv(
        cls,
        events: list[dict],
        match_id: int,
        frame_rate: float = 25.0
    ) -> list[UnifiedEventCreate]:
        """
        Convert all events from a Metrica CSV.

        Args:
            events: List of Metrica event dictionaries
            match_id: Match ID for the unified events
            frame_rate: Video frame rate

        Returns:
            List of UnifiedEventCreate objects
        """
        unified_events = []

        for event in events:
            converted = cls.convert_event(event, match_id, frame_rate)
            if converted:
                unified_events.append(converted)

        return unified_events

    @classmethod
    def load_csv(cls, filepath: str, match_id: int, frame_rate: float = 25.0) -> list[UnifiedEventCreate]:
        """
        Load and convert a Metrica CSV file.

        Args:
            filepath: Path to the Metrica CSV file
            match_id: Match ID for the unified events
            frame_rate: Video frame rate

        Returns:
            List of UnifiedEventCreate objects
        """
        events = []

        with open(filepath, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                events.append(row)

        return cls.convert_match_csv(events, match_id, frame_rate)

    @classmethod
    def load_xml(cls, filepath: str, match_id: int) -> list[UnifiedEventCreate]:
        """
        Load and convert a Metrica XML file.

        Args:
            filepath: Path to the Metrica XML file
            match_id: Match ID for the unified events

        Returns:
            List of UnifiedEventCreate objects
        """
        tree = ET.parse(filepath)
        root = tree.getroot()

        events = []

        # Parse XML structure (varies by Metrica version)
        for event_elem in root.findall(".//Event"):
            event = {}
            for child in event_elem:
                event[child.tag] = child.text
            events.append(event)

        return cls.convert_match_csv(events, match_id)

    @classmethod
    def convert_tracking_to_positions(
        cls,
        tracking_data: list[dict],
        match_id: int,
        frame_rate: float = 25.0
    ) -> list[dict]:
        """
        Convert Metrica tracking data to position records (for heatmaps).

        This doesn't create unified events but position data for heatmap visualization.

        Args:
            tracking_data: List of tracking frame dictionaries
            match_id: Match ID
            frame_rate: Video frame rate

        Returns:
            List of position dictionaries with player_id, timestamp, x, y
        """
        positions = []

        for frame in tracking_data:
            frame_num = int(frame.get("Frame", frame.get("frame", 0)))
            timestamp = frame_num / frame_rate
            period = int(frame.get("Period", frame.get("period", 1)))

            # Parse player columns (format: "Home_1_x", "Home_1_y", "Away_3_x", etc.)
            for key, value in frame.items():
                if "_x" in key.lower() and value:
                    try:
                        player_key = key.replace("_x", "").replace("_X", "")
                        y_key = key.replace("_x", "_y").replace("_X", "_Y")

                        raw_x = float(value)
                        raw_y = float(frame.get(y_key, 0.5))

                        # Convert from Metrica 0-1 to StatsBomb 120x80
                        x, y = CoordinateConverter.from_metrica(raw_x, raw_y)

                        positions.append({
                            "player_id": player_key,
                            "match_id": match_id,
                            "timestamp": timestamp,
                            "period": period,
                            "x": x,
                            "y": y,
                        })
                    except (ValueError, TypeError):
                        continue

        return positions
