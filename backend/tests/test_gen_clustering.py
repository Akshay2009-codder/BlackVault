"""Unit tests for the clustering puzzle generator."""

from app.generators import clustering


def test_clustering_generator_produces_unlabeled_spatial_data():
    puzzle = clustering.generate(rows=120, noise_level=0.15, target_metric=0.40, seed=17)
    assert puzzle["type"] == "clustering"
    assert puzzle["metric"] == "silhouette"
    assert puzzle["target_col"] is None
    assert puzzle["higher_is_better"] is True
    assert "target" not in puzzle["dataframe"].columns
    assert len(puzzle["feature_cols"]) == 4
    assert puzzle["dataset_preview"]["target_col"] is None
