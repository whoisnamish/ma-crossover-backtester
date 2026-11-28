"""Metric definitions checked against hand-computable cases."""

import numpy as np
import pandas as pd
import pytest

from macross.metrics import cagr, drawdown_series, max_drawdown_info, periods_per_year, sharpe_ratio, sortino_ratio, xirr


def test_cagr_doubling_over_two_years():
    dates = pd.DatetimeIndex(["2020-01-01", "2022-01-01"])
    years = (dates[1] - dates[0]).days / 365.25
    r = np.array([0.0, 1.0])
    assert cagr(r, dates) == pytest.approx(2 ** (1 / years) - 1)


def test_drawdown_and_duration():
    dates = pd.bdate_range("2020-01-01", periods=6)
    # index: 1, 1.1, 0.88, 0.99, 1.1, 1.21  -> max DD = -20% from 1.1
    r = np.array([0, 0.10, -0.20, 0.125, 1.1 / 0.99 - 1, 0.10])
    dd = drawdown_series(r)
    assert dd.min() == pytest.approx(-0.2)
    mdd, days, peak, trough = max_drawdown_info(r, dates)
    assert mdd == pytest.approx(-0.2)
    assert peak == str(dates[1].date()) and trough == str(dates[2].date())
    assert days == (dates[4] - dates[1]).days  # recovered on day 4


def test_unrecovered_drawdown_runs_to_end():
    dates = pd.bdate_range("2020-01-01", periods=4)
    r = np.array([0, 0.1, -0.5, 0.1])
    _, days, _, _ = max_drawdown_info(r, dates)
    assert days == (dates[3] - dates[1]).days


def test_sharpe_by_hand():
    r = np.array([0.0, 0.01, -0.005, 0.02, 0.0])
    rf = np.array([0.0, 0.001, 0.001, 0.001, 0.001])
    ex = np.array([0.009, -0.006, 0.019, -0.001])
    expected = ex.mean() / ex.std(ddof=1) * np.sqrt(252)
    assert sharpe_ratio(r, rf, 252) == pytest.approx(expected)


def test_sortino_by_hand():
    r = np.array([0.0, 0.01, -0.02, 0.03, -0.01])
    rf = np.zeros(5)
    ex = r[1:]
    dd = np.sqrt(np.mean(np.minimum(ex, 0) ** 2))
    assert sortino_ratio(r, rf, 252) == pytest.approx(ex.mean() / dd * np.sqrt(252))


def test_xirr_simple():
    d = [pd.Timestamp("2020-01-01"), pd.Timestamp("2021-01-01")]
    # 366 days (leap year) with a 365-day convention
    assert xirr([-100, 110], d) == pytest.approx(1.1 ** (365 / 366) - 1, abs=1e-8)


def test_xirr_two_deposits():
    d = [pd.Timestamp("2020-01-01"), pd.Timestamp("2020-12-31"), pd.Timestamp("2021-12-31")]
    r = xirr([-100, -100, 231], d)
    t1, t2 = 365 / 365, 730 / 365
    assert -100 - 100 / (1 + r) ** t1 + 231 / (1 + r) ** t2 == pytest.approx(0, abs=1e-6)


def test_periods_per_year():
    dates = pd.bdate_range("2020-01-01", "2021-01-01")
    assert 255 < periods_per_year(dates) < 265
