from collections import defaultdict, deque
import time


class SlidingWindowRateLimiter:
    """In-memory sliding-window rate limiter per integer user ID."""

    def __init__(self, max_requests: int = 5, window_seconds: float = 10.0) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._events: dict[int, deque[float]] = defaultdict(deque)

    def check_and_record(self, user_id: int, now: float | None = None) -> tuple[bool, float]:
        current = time.monotonic() if now is None else now
        cutoff = current - self.window_seconds
        q = self._events[user_id]
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            retry_after = max(0.1, (q[0] + self.window_seconds) - current)
            return False, retry_after
        q.append(current)
        return True, 0.0

    def reset(self) -> None:
        self._events.clear()
