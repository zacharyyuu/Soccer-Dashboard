"""
Data source adapters for converting various formats to the unified event schema.

Supported sources:
- StatsBomb: JSON format from StatsBomb open data
- Metrica: CSV/XML format from Metrica Sports
- Legacy: Current 0-100 normalized coordinate format
- CV Pipeline: CSV files from the computer vision pipeline
"""

from .statsbomb import StatsBombAdapter
from .metrica import MetricaAdapter
from .legacy import LegacyAdapter
from .cv_pipeline import CVPipelineAdapter

__all__ = ['StatsBombAdapter', 'MetricaAdapter', 'LegacyAdapter', 'CVPipelineAdapter']
