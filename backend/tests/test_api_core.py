"""Integration tests for health and WARDEN guard API endpoints."""

from app.guard import LINE_POOLS


def test_health_endpoint_returns_ok(api_client):
    res = api_client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_guard_line_endpoint_returns_known_pool_line(api_client):
    res = api_client.get("/api/guard/line/door_opened")
    assert res.status_code == 200
    assert res.json()["line"] in LINE_POOLS["door_opened"]


def test_guard_line_endpoint_returns_404_for_unknown_event(api_client):
    res = api_client.get("/api/guard/line/invalid_event")
    assert res.status_code == 404
