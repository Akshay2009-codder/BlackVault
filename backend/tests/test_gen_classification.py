"""Unit tests for the classification puzzle generator."""

from app.generators import classification


def test_classification_generator_contract_and_features():
    puzzle = classification.generate(rows=120, noise_level=0.15, target_metric=0.65, seed=11)
    assert puzzle["type"] == "classification"
    assert puzzle["metric"] == "f1"
    assert puzzle["threshold"] == 0.65
    assert puzzle["higher_is_better"] is True
    assert puzzle["target_col"] == "target"
    assert len(puzzle["feature_cols"]) == 6
    assert set(puzzle["dataframe"]["target"].unique()) <= {0, 1}
    preview = puzzle["dataset_preview"]
    assert len(preview["rows"]) == 15
    assert preview["target_col"] == "target"
    assert preview["total_rows"] == len(puzzle["dataframe"])
