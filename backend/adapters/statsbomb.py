"""
StatsBomb JSON to Unified Schema Adapter

Converts StatsBomb open data JSON format to the unified event schema.
StatsBomb uses 120x80 coordinate system (same as our unified schema).

StatsBomb Open Data: https://github.com/statsbomb/open-data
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


class StatsBombAdapter:
    """Converts StatsBomb JSON events to unified schema"""

    # StatsBomb event type mappings
    EVENT_TYPE_MAP = {
        # Passes
        "Pass": EventType.PASS,

        # Shots
        "Shot": EventType.SHOT,

        # Ball carries
        "Carry": EventType.CARRY,

        # Dribbles
        "Dribble": EventType.DRIBBLE,

        # Ball receipt
        "Ball Receipt*": EventType.BALL_RECEIPT,
        "Ball Receipt": EventType.BALL_RECEIPT,

        # Defensive
        "Tackle": EventType.TACKLE,
        "Interception": EventType.INTERCEPTION,
        "Clearance": EventType.CLEARANCE,
        "Block": EventType.BLOCK,
        "Duel": EventType.GROUND_DUEL,
        "Pressure": EventType.PRESSURE,

        # Set pieces
        "Free Kick": EventType.FREE_KICK,
        "Corner": EventType.CORNER,
        "Throw-in": EventType.THROW_IN,
        "Penalty": EventType.PENALTY,
        "Goal Keeper": EventType.GOALKEEPER_SAVE,

        # Fouls
        "Foul Committed": EventType.FOUL_COMMITTED,
        "Foul Won": EventType.FOUL_WON,

        # Possession changes
        "Dispossessed": EventType.DISPOSSESSED,
        "Miscontrol": EventType.MISCONTROL,
        "Ball Recovery": EventType.BALL_RECOVERY,

        # Other
        "Offside": EventType.OFFSIDE,
        "Substitution": EventType.SUBSTITUTION,
        "Injury Stoppage": EventType.INJURY_STOPPAGE,
    }

    # StatsBomb outcome mappings
    OUTCOME_MAP = {
        "Complete": Outcome.SUCCESS,
        "Incomplete": Outcome.FAILURE,
        "Pass Offside": Outcome.FAILURE,
        "Out": Outcome.FAILURE,
        "Goal": Outcome.GOAL,
        "Saved": Outcome.SAVED,
        "Off T": Outcome.OFF_TARGET,
        "Blocked": Outcome.BLOCKED,
        "Post": Outcome.OFF_TARGET,
        "Wayward": Outcome.OFF_TARGET,
        "Won": Outcome.WON,
        "Lost": Outcome.LOST,
        "Success": Outcome.SUCCESS,
        "Success In Play": Outcome.SUCCESS,
        "Success Out": Outcome.SUCCESS,
    }

    # StatsBomb body part mappings
    BODY_PART_MAP = {
        "Right Foot": BodyPart.RIGHT_FOOT,
        "Left Foot": BodyPart.LEFT_FOOT,
        "Head": BodyPart.HEAD,
        "Chest": BodyPart.CHEST,
        "Both Hands": BodyPart.OTHER,
        "Keeper Arm": BodyPart.OTHER,
        "Drop Kick": BodyPart.OTHER,
    }

    @classmethod
    def convert_event(
        cls,
        event: dict,
        match_id: int,
        team_mapping: Optional[dict[int, str]] = None
    ) -> Optional[UnifiedEventCreate]:
        """
        Convert a single StatsBomb event to unified schema.

        Args:
            event: StatsBomb event dictionary
            match_id: Match ID for the unified event
            team_mapping: Optional mapping of StatsBomb team_id to team name

        Returns:
            UnifiedEventCreate or None if event type is not supported
        """
        # Get event type
        sb_type = event.get("type", {}).get("name")
        if not sb_type:
            return None

        event_type = cls.EVENT_TYPE_MAP.get(sb_type)
        if not event_type:
            # Try normalized mapping
            event_type = normalize_event_type(sb_type)
            if not event_type:
                return None

        # Check for goal (shot with goal outcome)
        if event_type == EventType.SHOT:
            shot_info = event.get("shot", {})
            outcome_name = shot_info.get("outcome", {}).get("name")
            if outcome_name == "Goal":
                event_type = EventType.GOAL

        # Get coordinates (StatsBomb already uses 120x80)
        location = event.get("location", [0, 0])
        x = location[0] if len(location) > 0 else 0
        y = location[1] if len(location) > 1 else 0

        # Get end location if available
        end_x, end_y = None, None

        # Different event types store end location differently
        if event_type == EventType.PASS:
            pass_info = event.get("pass", {})
            end_location = pass_info.get("end_location", [])
            if len(end_location) >= 2:
                end_x, end_y = end_location[0], end_location[1]

        elif event_type == EventType.CARRY:
            carry_info = event.get("carry", {})
            end_location = carry_info.get("end_location", [])
            if len(end_location) >= 2:
                end_x, end_y = end_location[0], end_location[1]

        elif event_type in (EventType.SHOT, EventType.GOAL):
            shot_info = event.get("shot", {})
            end_location = shot_info.get("end_location", [])
            if len(end_location) >= 2:
                end_x, end_y = end_location[0], end_location[1]
            # If no end location, default to goal center
            if end_x is None:
                end_x, end_y = 120.0, 40.0

        # Get timestamp
        minute = event.get("minute", 0)
        second = event.get("second", 0)
        timestamp = minute * 60 + second

        # Get period
        period = event.get("period", 1)

        # Get team
        team_info = event.get("team", {})
        team_id = team_info.get("id")
        team_name = team_info.get("name", "Unknown")
        if team_mapping and team_id in team_mapping:
            team_name = team_mapping[team_id]

        # Get player
        player_info = event.get("player", {})
        player_name = player_info.get("name")
        player_id = player_info.get("id")

        # Get outcome
        outcome = None
        outcome_info = cls._get_outcome_info(event, event_type)
        if outcome_info:
            outcome = cls.OUTCOME_MAP.get(outcome_info, None)

        # Get body part
        body_part = None
        body_part_info = cls._get_body_part_info(event, event_type)
        if body_part_info:
            body_part = cls.BODY_PART_MAP.get(body_part_info, BodyPart.OTHER)

        # Get xG for shots
        xg = None
        if event_type in (EventType.SHOT, EventType.GOAL, EventType.PENALTY):
            shot_info = event.get("shot", {})
            xg = shot_info.get("statsbomb_xg")

        # Get sub-type
        sub_type = cls._get_sub_type(event, event_type)

        # Calculate if progressive
        is_progressive = False
        if end_x is not None and end_y is not None:
            is_progressive = CoordinateConverter.is_progressive(x, y, end_x, end_y)

        try:
            return UnifiedEventCreate(
                match_id=match_id,
                timestamp=timestamp,
                period=period,
                team=team_name,
                event_type=event_type,
                x=x,
                y=y,
                source=DataSource.STATSBOMB,
                player_name=player_name,
                player_id=player_id,
                end_x=end_x,
                end_y=end_y,
                outcome=outcome,
                body_part=body_part,
                sub_type=sub_type,
                xg=xg,
                is_progressive=is_progressive,
                confidence=1.0,  # StatsBomb data is human-verified
                raw_source_data=event,
            )
        except Exception as e:
            print(f"Error converting StatsBomb event: {e}")
            return None

    @classmethod
    def _get_outcome_info(cls, event: dict, event_type: EventType) -> Optional[str]:
        """Extract outcome from event based on type"""
        if event_type == EventType.PASS:
            pass_info = event.get("pass", {})
            return pass_info.get("outcome", {}).get("name")

        elif event_type in (EventType.SHOT, EventType.GOAL):
            shot_info = event.get("shot", {})
            return shot_info.get("outcome", {}).get("name")

        elif event_type == EventType.DRIBBLE:
            dribble_info = event.get("dribble", {})
            return dribble_info.get("outcome", {}).get("name")

        elif event_type == EventType.TACKLE:
            # Duel info for tackles
            duel_info = event.get("duel", {})
            return duel_info.get("outcome", {}).get("name")

        elif event_type == EventType.GOALKEEPER_SAVE:
            gk_info = event.get("goalkeeper", {})
            return gk_info.get("outcome", {}).get("name")

        return None

    @classmethod
    def _get_body_part_info(cls, event: dict, event_type: EventType) -> Optional[str]:
        """Extract body part from event based on type"""
        if event_type == EventType.PASS:
            pass_info = event.get("pass", {})
            return pass_info.get("body_part", {}).get("name")

        elif event_type in (EventType.SHOT, EventType.GOAL):
            shot_info = event.get("shot", {})
            return shot_info.get("body_part", {}).get("name")

        return None

    @classmethod
    def _get_sub_type(cls, event: dict, event_type: EventType) -> Optional[str]:
        """Extract sub-type from event based on type"""
        if event_type == EventType.PASS:
            pass_info = event.get("pass", {})
            pass_type = pass_info.get("type", {}).get("name")
            height = pass_info.get("height", {}).get("name")
            if pass_type:
                return pass_type
            if height:
                return height

        elif event_type in (EventType.SHOT, EventType.GOAL):
            shot_info = event.get("shot", {})
            technique = shot_info.get("technique", {}).get("name")
            return technique

        elif event_type == EventType.DRIBBLE:
            dribble_info = event.get("dribble", {})
            return dribble_info.get("type", {}).get("name")

        return None

    @classmethod
    def convert_match(
        cls,
        events: list[dict],
        match_id: int,
        team_mapping: Optional[dict[int, str]] = None
    ) -> list[UnifiedEventCreate]:
        """
        Convert all events from a StatsBomb match.

        Args:
            events: List of StatsBomb event dictionaries
            match_id: Match ID for the unified events
            team_mapping: Optional mapping of StatsBomb team_id to team name

        Returns:
            List of UnifiedEventCreate objects
        """
        unified_events = []

        for event in events:
            converted = cls.convert_event(event, match_id, team_mapping)
            if converted:
                unified_events.append(converted)

        return unified_events

    @classmethod
    def load_match_json(cls, filepath: str, match_id: int) -> list[UnifiedEventCreate]:
        """
        Load and convert a StatsBomb match JSON file.

        Args:
            filepath: Path to the StatsBomb JSON file
            match_id: Match ID for the unified events

        Returns:
            List of UnifiedEventCreate objects
        """
        import json

        with open(filepath, 'r', encoding='utf-8') as f:
            events = json.load(f)

        return cls.convert_match(events, match_id)
