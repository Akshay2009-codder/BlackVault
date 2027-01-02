"""Integration tests for door opening, unknown puzzle handling, and level progress."""

from app import store


def test_open_door_returns_tiered_puzzle_contract(api_client):
    res = api_client.post("/api/door/open", json={"level": 1, "door_type": "classification"})
    assert res.status_code == 200
    body = res.json()
    assert body["puzzle_id"].startswith("L1-classification-")
    assert body["level"] == 1
    assert body["current_step"] == 1
    assert body["total_steps"] == 3
    assert "clean_data" in body["starter_code"]
    assert len(body["dataset_preview"]["rows"]) == 15


def test_open_unknown_door_returns_400(api_client):
    res = api_client.post("/api/door/open", json={"level": 1, "door_type": "warp_gate"})
    assert res.status_code == 400


def test_submit_unknown_puzzle_returns_404(api_client):
    res = api_client.post(
        "/api/door/submit_code",
        json={"puzzle_id": "missing-id", "code": "pass", "time_remaining_seconds": 100, "step": 1},
    )
    assert res.status_code == 404


def test_level_progress_marks_complete_when_four_core_doors_cleared(api_client):
    for door in ("classification", "regression", "clustering"):
        store.save_door_result(1, door, stars=2, score=0.80, attempts_used=2)

    mid = api_client.get("/api/level/1/progress").json()
    assert mid["level_complete"] is False
    assert set(mid["doors_cleared"]) == {"classification", "regression", "clustering"}

    store.save_door_result(1, "anomaly", stars=3, score=0.92, attempts_used=1)
    done = api_client.get("/api/level/1/progress").json()
    assert done["level_complete"] is True
    assert done["stars_by_door"]["anomaly"] == 3
