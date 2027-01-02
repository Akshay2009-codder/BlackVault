"""Unit tests for backend.app.config constants."""

from app.config import BOSS_DOOR_TYPE, CORS_ORIGINS, DB_PATH, DOOR_TYPES


def test_door_types_contract():
    assert DOOR_TYPES == ["classification", "regression", "clustering", "anomaly"]
    assert BOSS_DOOR_TYPE == "mystery"
    assert BOSS_DOOR_TYPE not in DOOR_TYPES


def test_default_db_and_cors_config():
    assert DB_PATH.endswith(".db")
    assert isinstance(CORS_ORIGINS, list) and len(CORS_ORIGINS) >= 1
