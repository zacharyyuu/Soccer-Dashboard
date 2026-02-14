"""
Data source adapters for converting various formats to the unified event schema.

Supported sources:
- StatsBomb: JSON format from StatsBomb open data
- Metrica: CSV/XML format from Metrica Sports
- Legacy: Current 0-100 normalized coordinate format
"""

from .statsbomb import StatsBombAdapter
from .metrica import MetricaAdapter
from .legacy import LegacyAdapter

__all__ = ['StatsBombAdapter', 'MetricaAdapter', 'LegacyAdapter']
