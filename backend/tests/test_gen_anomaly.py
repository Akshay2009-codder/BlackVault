"""Unit tests for the anomaly detection puzzle generator."""

from app.generators import anomaly


def test_anomaly_generator_injects_binary_outliers_and_contamination():
    puzzle = anomaly.generate(rows=150, noise_level=0.20, target_metric=0.60, seed=19)
    assert puzzle["type"] == "anomaly"
    assert puzzle["metric"] == "recall"
    assert puzzle["higher_is_better"] is True
    assert 0.05 < puzzle["contamination"] < 0.15
    targets = puzzle["dataframe"]["target"]
    assert set(targets.unique()) == {0, 1}
    assert targets.sum() >= 4
    assert len(puzzle["feature_cols"]) == 4
