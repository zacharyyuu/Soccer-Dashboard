from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    number = Column(Integer)
    position = Column(String(50))
    photo_url = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)

    stats = relationship("PlayerStats", back_populates="player")
    positions = relationship("Position", back_populates="player")


class Match(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(DateTime, nullable=False)
    opponent = Column(String(100), nullable=False)
    home_score = Column(Integer, default=0)
    away_score = Column(Integer, default=0)
    venue = Column(String(100))
    notes = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    player_stats = relationship("PlayerStats", back_populates="match")
    positions = relationship("Position", back_populates="match")


class PlayerStats(Base):
    __tablename__ = "player_stats"

    id = Column(Integer, primary_key=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False)
    minutes_played = Column(Integer, default=0)
    goals = Column(Integer, default=0)
    assists = Column(Integer, default=0)
    shots = Column(Integer, default=0)
    shots_on_target = Column(Integer, default=0)
    passes_completed = Column(Integer, default=0)
    passes_attempted = Column(Integer, default=0)
    tackles = Column(Integer, default=0)
    tackles_won = Column(Integer, default=0)
    distance_covered = Column(Float, default=0.0)  # in km
    sprints = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    player = relationship("Player", back_populates="stats")
    match = relationship("Match", back_populates="player_stats")


class Position(Base):
    __tablename__ = "positions"

    id = Column(Integer, primary_key=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False)
    timestamp = Column(Float)  # seconds into match
    x = Column(Float, nullable=False)  # 0-100 (percentage of field width)
    y = Column(Float, nullable=False)  # 0-100 (percentage of field length)

    player = relationship("Player", back_populates="positions")
    match = relationship("Match", back_populates="positions")
