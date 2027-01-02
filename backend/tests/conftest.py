"""Shared pytest fixtures for the BlackVault backend test suite."""

import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import puzzle_state, store  # noqa: E402


@pytest.fixture
def temp_db(tmp_path, monkeypatch):
    """Redirect SQLite persistence to an isolated per-test database file."""
    db_file = tmp_path / "test_blackvault.db"
    monkeypatch.setattr(store, "DB_PATH", str(db_file))
    store.init_db()
    return db_file


@pytest.fixture(autouse=True)
def clean_puzzle_registry():
    """Ensure in-memory puzzle state does not leak between tests."""
    puzzle_state.clear_puzzles()
    yield
    puzzle_state.clear_puzzles()


@pytest.fixture
def api_client(temp_db):
    """FastAPI TestClient backed by an isolated temporary SQLite database."""
    from fastapi.testclient import TestClient
    import main as backend_main

    with TestClient(backend_main.app) as client:
        yield client
