from pathlib import Path

import numpy as np
import pandas as pd
import pytest

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def hand_prices() -> pd.DataFrame:
    df = pd.read_csv(FIXTURES / "hand_fixture.csv", index_col="date", parse_dates=True)
    df["open_valid"] = True
    return df


def synthetic_prices(n: int = 1500, seed: int = 7, drift: float = 0.0003, vol: float = 0.012) -> pd.DataFrame:
    """Random-walk OHLC series on business days, opens between closes."""
    rng = np.random.default_rng(seed)
    idx = pd.bdate_range("2000-01-03", periods=n)
    r = rng.normal(drift, vol, n)
    close = 100 * np.exp(np.cumsum(r))
    gap = rng.normal(0, vol / 3, n)
    prev = np.r_[100.0, close[:-1]]
    open_ = prev * np.exp(gap)
    return pd.DataFrame({"open": open_, "close": close, "open_valid": True}, index=idx)


@pytest.fixture
def prices() -> pd.DataFrame:
    return synthetic_prices()
