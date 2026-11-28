"""Signal timing: when a crossover is detected and when each mode trades."""

import numpy as np
import pandas as pd
import pytest

from macross import ExecutionMode, crossover_signal, segment_positions, sma, window_positions


def test_sma_needs_full_window():
    s = sma(pd.Series([1.0, 2, 3, 4]), 3)
    assert np.isnan(s.iloc[1]) and s.iloc[2] == 2 and s.iloc[3] == 3


def test_signal_flips_on_crossover_day():
    # falling then rising: short SMA crosses above long SMA at a known close
    close = pd.Series([5, 4, 3, 2, 1, 2, 3, 4, 5, 6], dtype=float)
    sig = crossover_signal(close, 2, 4)
    s2, s4 = sma(close, 2), sma(close, 4)
    first_long = int(np.argmax(sig.to_numpy()))
    assert s2.iloc[first_long] > s4.iloc[first_long]
    assert s2.iloc[first_long - 1] <= s4.iloc[first_long - 1]


def test_signal_zero_during_warmup():
    close = pd.Series(np.arange(1, 30, dtype=float))
    sig = crossover_signal(close, 5, 20)
    assert (sig.iloc[:19] == 0).all()
    assert (sig.iloc[19:] == 1).all()


def test_windows_validated():
    with pytest.raises(ValueError):
        crossover_signal(pd.Series([1.0, 2.0]), 10, 5)


SIG = np.array([0, 0, 1, 1, 1, 0, 0], dtype=np.int8)


@pytest.mark.parametrize(
    "mode, overnight, intraday",
    [
        (ExecutionMode.NEXT_OPEN, [0, 0, 0, 0, 1, 1, 1], [0, 0, 0, 1, 1, 1, 0]),
        (ExecutionMode.NEXT_CLOSE, [0, 0, 0, 0, 1, 1, 1], [0, 0, 0, 0, 1, 1, 1]),
        (ExecutionMode.SIGNAL_CLOSE, [0, 0, 0, 1, 1, 1, 0], [0, 0, 0, 1, 1, 1, 0]),
        (ExecutionMode.LOOKAHEAD, [0, 0, 1, 1, 1, 0, 0], [0, 0, 1, 1, 1, 0, 0]),
    ],
)
def test_execution_lags(mode, overnight, intraday):
    """Signal first long at the close of day 2.

    next_open: long from the open of day 3; next_close: from the close of day 3;
    lookahead: earns day 2's own return (impossible in reality).
    """
    a, b = segment_positions(SIG, mode)
    assert a.tolist() == overnight
    assert b.tolist() == intraday


def test_next_open_starts_in_cash():
    sig = np.ones(10, dtype=np.int8)
    a, b = window_positions(sig, ExecutionMode.NEXT_OPEN, start_pos=4)
    assert a[5] == 0 and b[5] == 1  # first fill is at the open after the start
