"""Unit tests for backend.app.corruption dataset mutation helpers."""

import random

import numpy as np
import pandas as pd

from app.corruption import (
    add_categorical_column,
    corrupt,
    inject_corruption,
    inject_corruption_no_target,
)


def _sample_df(rows: int = 80) -> pd.DataFrame:
    rng = np.random.RandomState(0)
    return pd.DataFrame(
        {
            "f1": rng.normal(0, 1, rows),
            "f2": rng.normal(5, 2, rows),
            "target": rng.randint(0, 2, rows),
        }
    )


def test_corrupt_with_zero_noise_returns_unchanged_copy():
    df = _sample_df(20)
    out, report = corrupt(df, noise_level=0.0, feature_cols=["f1", "f2"], seed=7)
    assert out is not df
    pd.testing.assert_frame_equal(out, df)
    assert report == {"missing": 0, "duplicates": 0, "outliers": 0}


def test_corrupt_injects_missing_dupes_and_outliers_without_nulling_target():
    df = _sample_df(120)
    out, report = corrupt(df, noise_level=0.35, feature_cols=["f1", "f2"], seed=42)
    assert report["missing"] > 0
    assert report["duplicates"] > 0
    assert report["outliers"] > 0
    assert out["target"].isna().sum() == 0
    assert len(out) == len(df) + report["duplicates"]


def test_add_categorical_column_adds_allowed_values():
    df = _sample_df(30)
    categories = ["alpha", "beta", "gamma"]
    out = add_categorical_column(df, "sector", categories, seed=9)
    assert "sector" not in df.columns
    assert set(out["sector"].unique()) <= set(categories)


def test_inject_corruption_variants():
    df = _sample_df(50)
    report, out = inject_corruption(df.copy(), random.Random(5))
    assert report["missing"] > 0
    assert report["duplicates"] >= 2
    assert len(out) == 50 + report["duplicates"]

    unsup_df = df.drop(columns=["target"])
    report2, out2 = inject_corruption_no_target(unsup_df, random.Random(5))
    assert "target" not in out2.columns
    assert report2["missing"] > 0
