"""macross: a research-grade moving-average crossover backtesting engine.

Pure Python (pandas/numpy). No web code lives here; the FastAPI service in
``/api`` wraps these functions.
"""

from .backtest import BacktestConfig, BacktestRun, SimResult, fast_returns, prepare_frame, run_backtest, simulate, window_positions
from .costs import COST_PRESETS, CostModel, preset
from .metrics import Metrics, compute_metrics, xirr
from .rules import RULE_INFO, RULE_KINDS, Rule, rule_lines, rule_signal
from .signals import ExecutionMode, crossover_signal, segment_positions, sma

__all__ = [
    "BacktestConfig",
    "BacktestRun",
    "SimResult",
    "fast_returns",
    "prepare_frame",
    "run_backtest",
    "simulate",
    "window_positions",
    "COST_PRESETS",
    "CostModel",
    "preset",
    "Metrics",
    "compute_metrics",
    "xirr",
    "ExecutionMode",
    "crossover_signal",
    "segment_positions",
    "sma",
    "RULE_INFO",
    "RULE_KINDS",
    "Rule",
    "rule_lines",
    "rule_signal",
]

__version__ = "1.0.0"
