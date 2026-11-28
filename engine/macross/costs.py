"""Transaction-cost model and presets.

Costs are proportional, quoted in basis points (1 bp = 0.01%) **per side**: every
buy and every sell is charged ``commission_bps + slippage_bps`` of the traded
notional. A round trip (buy then sell) therefore costs roughly twice that.

Preset reasoning (values as of late 2026; see docs/METHODOLOGY.md for sources):

* **US retail** – commission 0 bp: major US brokers (Schwab, Fidelity, Robinhood)
  charge $0 for online ETF/stock trades. Slippage 2 bp: SPY's quoted half-spread is
  well under 1 bp, but the open auction, less liquid tickers and the SEC section 31
  fee on sales push a realistic all-in figure to about 1–3 bp.
* **Japan retail** – commission 0 bp: SBI and Rakuten made domestic stock/ETF
  trading free in October 2023 (other brokers still charge ~5–10 bp; override if
  needed). Slippage 5 bp: TSE tick sizes and thinner ETF books make spreads wider
  than in the US.
* **Institutional** – commission 1 bp (negotiated agency rates), slippage 4 bp:
  commissions are tiny, but large orders pay market impact, so the all-in cost is
  *higher* than a small retail order in a liquid ETF.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CostModel:
    """Proportional transaction costs, in basis points per side."""

    commission_bps: float = 0.0
    slippage_bps: float = 0.0

    def __post_init__(self) -> None:
        if self.commission_bps < 0 or self.slippage_bps < 0:
            raise ValueError("Costs cannot be negative.")
        if self.commission_bps + self.slippage_bps >= 10_000:
            raise ValueError("Total cost per side must be below 10,000 bp (100%).")

    @property
    def per_side_bps(self) -> float:
        """Total cost per side in basis points."""
        return self.commission_bps + self.slippage_bps

    @property
    def rate(self) -> float:
        """Total cost per side as a fraction (e.g. 5 bp -> 0.0005)."""
        return self.per_side_bps / 10_000.0


COST_PRESETS: dict[str, dict[str, object]] = {
    "zero": {
        "label": "Frictionless",
        "model": CostModel(0.0, 0.0),
        "note": "No costs. Useful only as a reference point.",
    },
    "us_retail": {
        "label": "US retail",
        "model": CostModel(0.0, 2.0),
        "note": "$0 commission at major US brokers; ~2 bp spread, open-auction and SEC-fee slippage.",
    },
    "jp_retail": {
        "label": "Japan retail",
        "model": CostModel(0.0, 5.0),
        "note": "SBI/Rakuten charge ¥0 since Oct 2023; ~5 bp slippage from wider TSE spreads.",
    },
    "institutional": {
        "label": "Institutional",
        "model": CostModel(1.0, 4.0),
        "note": "~1 bp negotiated commission; ~4 bp market impact for size.",
    },
}


def preset(name: str) -> CostModel:
    """Return the :class:`CostModel` for a named preset.

    Raises:
        KeyError: if ``name`` is not a known preset.
    """
    return COST_PRESETS[name]["model"]  # type: ignore[return-value]
