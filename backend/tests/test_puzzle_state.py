"""Unit tests for backend.app.puzzle_state in-memory registry."""

from app import puzzle_state


def test_store_and_get_puzzle_round_trip():
    data = {"type": "classification", "attempts_used": 0}
    puzzle_state.store_puzzle("L1-cls-abc", data)
    assert puzzle_state.get_puzzle("L1-cls-abc") is data


def test_get_missing_puzzle_returns_none():
    assert puzzle_state.get_puzzle("does-not-exist") is None


def test_remove_puzzle_returns_and_deletes_entry():
    puzzle_state.store_puzzle("L2-reg-xyz", {"level": 2})
    removed = puzzle_state.remove_puzzle("L2-reg-xyz")
    assert removed == {"level": 2}
    assert puzzle_state.get_puzzle("L2-reg-xyz") is None
    assert puzzle_state.remove_puzzle("L2-reg-xyz") is None


def test_clear_puzzles_empties_registry():
    puzzle_state.store_puzzle("p1", {"level": 1})
    puzzle_state.store_puzzle("p2", {"level": 2})
    puzzle_state.clear_puzzles()
    assert puzzle_state.get_puzzle("p1") is None
    assert puzzle_state.get_puzzle("p2") is None
