"""Unit tests for backend.app.guard WARDEN dialogue pools."""

import pytest

from app.guard import LINE_POOLS, get_guard_line


def test_all_pools_are_non_empty_strings():
    assert len(LINE_POOLS) >= 7
    for event, lines in LINE_POOLS.items():
        assert isinstance(event, str) and event
        assert len(lines) >= 2
        assert all(isinstance(line, str) and line.strip() for line in lines)


def test_get_guard_line_is_deterministic_with_seed():
    for event, pool in LINE_POOLS.items():
        first = get_guard_line(event, seed=1234)
        second = get_guard_line(event, seed=1234)
        assert first == second
        assert first in pool


def test_get_guard_line_raises_key_error_for_unknown_event():
    with pytest.raises(KeyError):
        get_guard_line("nonexistent_event_key")
