"""Unit tests for backend.app.stars composite star rating formula."""

from app.stars import StarInput, compute_stars


def test_perfect_higher_is_better_awards_three_stars():
    inp = StarInput(
        score=1.0,
        target=0.65,
        higher_is_better=True,
        attempts_used=1,
        max_attempts=5,
        time_remaining_seconds=360,
        time_limit_seconds=360,
    )
    assert compute_stars(inp) == 3


def test_barely_passing_with_last_attempt_and_no_time_awards_one_star():
    inp = StarInput(
        score=0.65,
        target=0.65,
        higher_is_better=True,
        attempts_used=5,
        max_attempts=5,
        time_remaining_seconds=0,
        time_limit_seconds=360,
    )
    assert compute_stars(inp) == 1


def test_moderate_clear_awards_two_stars():
    inp = StarInput(
        score=0.80,
        target=0.65,
        higher_is_better=True,
        attempts_used=2,
        max_attempts=5,
        time_remaining_seconds=240,
        time_limit_seconds=360,
    )
    assert compute_stars(inp) == 2


def test_lower_is_better_rmse_style_margin():
    inp = StarInput(
        score=0.0,
        target=3000.0,
        higher_is_better=False,
        attempts_used=1,
        max_attempts=3,
        time_remaining_seconds=200,
        time_limit_seconds=200,
    )
    assert compute_stars(inp) == 3


def test_zero_time_limit_and_single_max_attempt_do_not_divide_by_zero():
    inp = StarInput(
        score=1.0,
        target=0.5,
        higher_is_better=True,
        attempts_used=1,
        max_attempts=1,
        time_remaining_seconds=0,
        time_limit_seconds=0,
    )
    # margin=1.0 (0.5) + attempts=1.0 (0.25) + time=0.0 (0.0) => 0.75 => 3 stars
    assert compute_stars(inp) == 3
