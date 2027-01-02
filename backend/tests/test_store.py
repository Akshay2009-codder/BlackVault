"""Unit tests for backend.app.store SQLite persistence."""

from app import store


def test_empty_level_returns_no_rows(temp_db):
    assert temp_db.exists()
    assert store.get_level_progress(1) == []


def test_save_door_result_inserts_and_reads_back(temp_db):
    store.save_door_result(level=1, door_type="classification", stars=2, score=0.78, attempts_used=2)
    rows = store.get_level_progress(1)
    assert len(rows) == 1
    assert rows[0]["door_type"] == "classification"
    assert rows[0]["best_stars"] == 2
    assert rows[0]["best_score"] == 0.78
    assert rows[0]["attempts_used"] == 2


def test_save_door_result_keeps_higher_stars_and_updates_on_equal_or_better(temp_db):
    store.save_door_result(1, "clustering", stars=3, score=0.82, attempts_used=1)
    # Worse star run must not overwrite the 3-star record.
    store.save_door_result(1, "clustering", stars=1, score=0.45, attempts_used=5)
    row = store.get_level_progress(1)[0]
    assert row["best_stars"] == 3
    assert row["best_score"] == 0.82
    assert row["attempts_used"] == 1

    # Equal star run updates latest score/attempts metadata.
    store.save_door_result(1, "clustering", stars=3, score=0.91, attempts_used=1)
    row2 = store.get_level_progress(1)[0]
    assert row2["best_stars"] == 3
    assert row2["best_score"] == 0.91
