"""
Validation functions for unified event data.

This module provides comprehensive validation for events from any data source,
ensuring data integrity before storage or visualization.
"""

from typing import Optional, Any
from dataclasses import dataclass
from unified_schema import (
    EventType, Outcome, BodyPart, DataSource,
    EVENTS_REQUIRING_END_LOCATION, EVENTS_WITH_XG,
    EVENT_CATEGORIES, CoordinateConverter
)


@dataclass
class ValidationError:
    """Represents a validation error"""
    field: str
    message: str
    value: Any = None


@dataclass
class ValidationResult:
    """Result of validation containing errors and warnings"""
    is_valid: bool
    errors: list[ValidationError]
    warnings: list[ValidationError]

    @classmethod
    def success(cls) -> "ValidationResult":
        return cls(is_valid=True, errors=[], warnings=[])

    @classmethod
    def failure(cls, errors: list[ValidationError]) -> "ValidationResult":
        return cls(is_valid=False, errors=errors, warnings=[])

    def add_error(self, field: str, message: str, value: Any = None):
        self.errors.append(ValidationError(field, message, value))
        self.is_valid = False

    def add_warning(self, field: str, message: str, value: Any = None):
        self.warnings.append(ValidationError(field, message, value))


class EventValidator:
    """Validates unified event data"""

    # Coordinate bounds (StatsBomb standard)
    X_MIN = 0.0
    X_MAX = 120.0
    Y_MIN = 0.0
    Y_MAX = 80.0

    # Timestamp bounds
    TIMESTAMP_MIN = 0.0
    TIMESTAMP_MAX = 8100.0  # ~135 minutes

    # Period bounds
    PERIOD_MIN = 1
    PERIOD_MAX = 5

    # xG bounds
    XG_MIN = 0.0
    XG_MAX = 1.0

    # Confidence bounds
    CONFIDENCE_MIN = 0.0
    CONFIDENCE_MAX = 1.0

    # Progressive action threshold (meters in StatsBomb coords)
    PROGRESSIVE_THRESHOLD = 10.0

    @classmethod
    def validate_event(cls, event_data: dict) -> ValidationResult:
        """
        Validate a single event dictionary.

        Args:
            event_data: Dictionary containing event fields

        Returns:
            ValidationResult with errors and warnings
        """
        result = ValidationResult.success()

        # Required field validation
        cls._validate_required_fields(event_data, result)

        # If required fields are missing, skip further validation
        if not result.is_valid:
            return result

        # Coordinate validation
        cls._validate_coordinates(event_data, result)

        # Timestamp validation
        cls._validate_timestamp(event_data, result)

        # Period validation
        cls._validate_period(event_data, result)

        # Event type specific validation
        cls._validate_event_type_requirements(event_data, result)

        # xG validation
        cls._validate_xg(event_data, result)

        # Confidence validation
        cls._validate_confidence(event_data, result)

        # Progressive action validation
        cls._validate_progressive(event_data, result)

        # Source validation
        cls._validate_source(event_data, result)

        return result

    @classmethod
    def _validate_required_fields(cls, data: dict, result: ValidationResult):
        """Check all required fields are present"""
        required_fields = [
            'match_id', 'timestamp', 'period', 'team',
            'event_type', 'x', 'y', 'source'
        ]

        for field in required_fields:
            if field not in data or data[field] is None:
                result.add_error(field, f"Required field '{field}' is missing")

    @classmethod
    def _validate_coordinates(cls, data: dict, result: ValidationResult):
        """Validate coordinate values"""
        # Start coordinates
        x = data.get('x')
        y = data.get('y')

        if x is not None:
            if not isinstance(x, (int, float)):
                result.add_error('x', f"x must be a number, got {type(x).__name__}", x)
            elif x < cls.X_MIN or x > cls.X_MAX:
                result.add_error('x', f"x must be between {cls.X_MIN} and {cls.X_MAX}", x)

        if y is not None:
            if not isinstance(y, (int, float)):
                result.add_error('y', f"y must be a number, got {type(y).__name__}", y)
            elif y < cls.Y_MIN or y > cls.Y_MAX:
                result.add_error('y', f"y must be between {cls.Y_MIN} and {cls.Y_MAX}", y)

        # End coordinates (if present)
        end_x = data.get('end_x')
        end_y = data.get('end_y')

        if end_x is not None:
            if not isinstance(end_x, (int, float)):
                result.add_error('end_x', f"end_x must be a number, got {type(end_x).__name__}", end_x)
            elif end_x < cls.X_MIN or end_x > cls.X_MAX:
                result.add_error('end_x', f"end_x must be between {cls.X_MIN} and {cls.X_MAX}", end_x)

        if end_y is not None:
            if not isinstance(end_y, (int, float)):
                result.add_error('end_y', f"end_y must be a number, got {type(end_y).__name__}", end_y)
            elif end_y < cls.Y_MIN or end_y > cls.Y_MAX:
                result.add_error('end_y', f"end_y must be between {cls.Y_MIN} and {cls.Y_MAX}", end_y)

    @classmethod
    def _validate_timestamp(cls, data: dict, result: ValidationResult):
        """Validate timestamp value"""
        timestamp = data.get('timestamp')

        if timestamp is not None:
            if not isinstance(timestamp, (int, float)):
                result.add_error(
                    'timestamp',
                    f"timestamp must be a number, got {type(timestamp).__name__}",
                    timestamp
                )
            elif timestamp < cls.TIMESTAMP_MIN or timestamp > cls.TIMESTAMP_MAX:
                result.add_error(
                    'timestamp',
                    f"timestamp must be between {cls.TIMESTAMP_MIN} and {cls.TIMESTAMP_MAX}",
                    timestamp
                )

    @classmethod
    def _validate_period(cls, data: dict, result: ValidationResult):
        """Validate period value"""
        period = data.get('period')

        if period is not None:
            if not isinstance(period, int):
                result.add_error(
                    'period',
                    f"period must be an integer, got {type(period).__name__}",
                    period
                )
            elif period < cls.PERIOD_MIN or period > cls.PERIOD_MAX:
                result.add_error(
                    'period',
                    f"period must be between {cls.PERIOD_MIN} and {cls.PERIOD_MAX}",
                    period
                )

    @classmethod
    def _validate_event_type_requirements(cls, data: dict, result: ValidationResult):
        """Validate event type specific requirements"""
        event_type_str = data.get('event_type')

        if event_type_str is None:
            return

        # Convert string to enum if necessary
        try:
            if isinstance(event_type_str, str):
                event_type = EventType(event_type_str)
            else:
                event_type = event_type_str
        except ValueError:
            result.add_error(
                'event_type',
                f"Invalid event type: {event_type_str}",
                event_type_str
            )
            return

        # Check if end location is required
        if event_type in EVENTS_REQUIRING_END_LOCATION:
            end_x = data.get('end_x')
            end_y = data.get('end_y')

            if end_x is None:
                result.add_error(
                    'end_x',
                    f"end_x is required for {event_type.value} events"
                )
            if end_y is None:
                result.add_error(
                    'end_y',
                    f"end_y is required for {event_type.value} events"
                )

    @classmethod
    def _validate_xg(cls, data: dict, result: ValidationResult):
        """Validate xG value"""
        xg = data.get('xg')
        event_type_str = data.get('event_type')

        if xg is None:
            return

        # Validate xG range
        if not isinstance(xg, (int, float)):
            result.add_error('xg', f"xG must be a number, got {type(xg).__name__}", xg)
            return

        if xg < cls.XG_MIN or xg > cls.XG_MAX:
            result.add_error('xg', f"xG must be between {cls.XG_MIN} and {cls.XG_MAX}", xg)

        # Validate xG only for appropriate events
        if event_type_str:
            try:
                if isinstance(event_type_str, str):
                    event_type = EventType(event_type_str)
                else:
                    event_type = event_type_str

                if event_type not in EVENTS_WITH_XG:
                    result.add_warning(
                        'xg',
                        f"xG is typically only used for shots, not {event_type.value}",
                        xg
                    )
            except ValueError:
                pass  # Event type validation handled elsewhere

    @classmethod
    def _validate_confidence(cls, data: dict, result: ValidationResult):
        """Validate confidence value"""
        confidence = data.get('confidence')

        if confidence is None:
            return

        if not isinstance(confidence, (int, float)):
            result.add_error(
                'confidence',
                f"confidence must be a number, got {type(confidence).__name__}",
                confidence
            )
        elif confidence < cls.CONFIDENCE_MIN or confidence > cls.CONFIDENCE_MAX:
            result.add_error(
                'confidence',
                f"confidence must be between {cls.CONFIDENCE_MIN} and {cls.CONFIDENCE_MAX}",
                confidence
            )

    @classmethod
    def _validate_progressive(cls, data: dict, result: ValidationResult):
        """Validate and compute is_progressive if needed"""
        is_progressive = data.get('is_progressive')
        x = data.get('x')
        end_x = data.get('end_x')

        # If is_progressive is set but end location is missing, warn
        if is_progressive and (end_x is None or x is None):
            result.add_warning(
                'is_progressive',
                "is_progressive is set but end coordinates are missing for verification"
            )

    @classmethod
    def _validate_source(cls, data: dict, result: ValidationResult):
        """Validate data source"""
        source = data.get('source')

        if source is None:
            return

        try:
            if isinstance(source, str):
                DataSource(source)
        except ValueError:
            result.add_error(
                'source',
                f"Invalid data source: {source}. Must be one of: {[s.value for s in DataSource]}",
                source
            )

    @classmethod
    def validate_batch(cls, events: list[dict]) -> tuple[list[dict], list[tuple[int, ValidationResult]]]:
        """
        Validate a batch of events.

        Args:
            events: List of event dictionaries

        Returns:
            Tuple of (valid_events, list of (index, validation_result) for invalid events)
        """
        valid_events = []
        invalid_events = []

        for i, event in enumerate(events):
            result = cls.validate_event(event)
            if result.is_valid:
                valid_events.append(event)
            else:
                invalid_events.append((i, result))

        return valid_events, invalid_events


def compute_is_progressive(
    start_x: float,
    start_y: float,
    end_x: float,
    end_y: float,
    threshold: float = 10.0
) -> bool:
    """
    Compute whether an action is progressive.

    An action is progressive if it moves the ball at least `threshold` units
    closer to the opponent's goal (in StatsBomb coordinates, goal at x=120).

    Args:
        start_x: Starting x coordinate
        start_y: Starting y coordinate
        end_x: Ending x coordinate
        end_y: Ending y coordinate
        threshold: Minimum forward movement to be considered progressive

    Returns:
        True if the action is progressive
    """
    return CoordinateConverter.is_progressive(start_x, start_y, end_x, end_y, threshold)


def validate_for_visualization(
    event: dict,
    visualization_type: str
) -> ValidationResult:
    """
    Validate that an event has all required fields for a specific visualization.

    Args:
        event: Event dictionary
        visualization_type: One of 'shot_map', 'pass_map', 'heat_map', etc.

    Returns:
        ValidationResult indicating if event can be used for visualization
    """
    from unified_schema import VISUALIZATION_REQUIREMENTS

    result = ValidationResult.success()

    if visualization_type not in VISUALIZATION_REQUIREMENTS:
        result.add_error(
            'visualization_type',
            f"Unknown visualization type: {visualization_type}"
        )
        return result

    requirements = VISUALIZATION_REQUIREMENTS[visualization_type]
    required_fields = requirements.get('required_fields', [])
    allowed_types = requirements.get('event_types')
    filters = requirements.get('filter', {})

    # Check required fields
    for field in required_fields:
        if field not in event or event[field] is None:
            result.add_error(field, f"Field '{field}' required for {visualization_type}")

    # Check event type if restricted
    if allowed_types:
        event_type_str = event.get('event_type')
        if event_type_str:
            try:
                event_type = EventType(event_type_str) if isinstance(event_type_str, str) else event_type_str
                if event_type not in allowed_types:
                    result.add_error(
                        'event_type',
                        f"Event type {event_type.value} not valid for {visualization_type}"
                    )
            except ValueError:
                result.add_error('event_type', f"Invalid event type: {event_type_str}")

    # Check additional filters
    for field, expected_value in filters.items():
        actual_value = event.get(field)
        if actual_value != expected_value:
            result.add_warning(
                field,
                f"Expected {field}={expected_value} for {visualization_type}, got {actual_value}"
            )

    return result


def normalize_event_type(event_type_str: str) -> Optional[EventType]:
    """
    Normalize various event type strings to the unified EventType enum.

    Handles common variations from different data sources.

    Args:
        event_type_str: Raw event type string

    Returns:
        Normalized EventType or None if unrecognized
    """
    # Direct match
    try:
        return EventType(event_type_str)
    except ValueError:
        pass

    # Case-insensitive match
    normalized = event_type_str.strip().lower()

    mappings = {
        # Common variations
        'passes': EventType.PASS,
        'successful pass': EventType.PASS,
        'pass completed': EventType.PASS,
        'shots': EventType.SHOT,
        'shot attempt': EventType.SHOT,
        'goals': EventType.GOAL,
        'goal scored': EventType.GOAL,
        'crosses': EventType.CROSS,
        'cross attempt': EventType.CROSS,
        'dribbles': EventType.DRIBBLE,
        'dribble attempt': EventType.DRIBBLE,
        'take-on': EventType.DRIBBLE,
        'take on': EventType.DRIBBLE,
        'tackles': EventType.TACKLE,
        'tackle attempt': EventType.TACKLE,
        'interceptions': EventType.INTERCEPTION,
        'clearances': EventType.CLEARANCE,
        'blocks': EventType.BLOCK,
        'shot block': EventType.BLOCK,
        'aerial': EventType.AERIAL_DUEL,
        'aerial duel': EventType.AERIAL_DUEL,
        'header': EventType.AERIAL_DUEL,
        'duel': EventType.GROUND_DUEL,
        'ground duel': EventType.GROUND_DUEL,
        'foul': EventType.FOUL_COMMITTED,
        'fouls': EventType.FOUL_COMMITTED,
        'yellow': EventType.YELLOW_CARD,
        'yellow card': EventType.YELLOW_CARD,
        'booking': EventType.YELLOW_CARD,
        'red': EventType.RED_CARD,
        'red card': EventType.RED_CARD,
        'sending off': EventType.RED_CARD,
        'save': EventType.GOALKEEPER_SAVE,
        'gk save': EventType.GOALKEEPER_SAVE,
        'keeper save': EventType.GOALKEEPER_SAVE,
        'punch': EventType.GOALKEEPER_PUNCH,
        'claim': EventType.GOALKEEPER_CLAIM,
        'free kick': EventType.FREE_KICK,
        'freekick': EventType.FREE_KICK,
        'fk': EventType.FREE_KICK,
        'corner kick': EventType.CORNER,
        'corners': EventType.CORNER,
        'throw-in': EventType.THROW_IN,
        'throw in': EventType.THROW_IN,
        'throwin': EventType.THROW_IN,
        'penalty kick': EventType.PENALTY,
        'pk': EventType.PENALTY,
        'pen': EventType.PENALTY,
        'goal kick': EventType.GOAL_KICK,
        'goalkick': EventType.GOAL_KICK,
        'dispossession': EventType.DISPOSSESSED,
        'lost possession': EventType.DISPOSSESSED,
        'bad touch': EventType.MISCONTROL,
        'miscontrol': EventType.MISCONTROL,
        'recovery': EventType.BALL_RECOVERY,
        'ball recovery': EventType.BALL_RECOVERY,
        'won possession': EventType.BALL_RECOVERY,
        'offside': EventType.OFFSIDE,
        'sub': EventType.SUBSTITUTION,
        'subs': EventType.SUBSTITUTION,
        'substitution': EventType.SUBSTITUTION,
        'injury': EventType.INJURY_STOPPAGE,
        'injury time': EventType.INJURY_STOPPAGE,
    }

    return mappings.get(normalized)
