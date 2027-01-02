"""Unit tests for the regression puzzle generator."""

from app.generators import regression


def test_regression_generator_maps_legacy_rmse_threshold_to_r2():
    puzzle = regression.generate(rows=120, noise_level=0.10, target_metric=5000.0, seed=13)
    assert puzzle["type"] == "regression"
    assert puzzle["metric"] == "r2"
    assert puzzle["threshold"] == 0.70
    assert puzzle["higher_is_better"] is True
    assert len(puzzle["feature_cols"]) == 5


def test_regression_generator_preserves_explicit_r2_threshold():
    puzzle = regression.generate(rows=100, noise_level=0.10, target_metric=0.82, seed=13)
    assert puzzle["threshold"] == 0.82
    assert puzzle["dataset_preview"]["target_col"] == "target"
