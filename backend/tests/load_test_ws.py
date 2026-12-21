"""Runnable 50-client WebSocket load & latency test for PitchPulse.

Usage:
  python tests/load_test_ws.py --base-url http://127.0.0.1:8000 --clients 50 --duration 12
"""
import argparse
import asyncio
from datetime import datetime, timezone
import json
import statistics
import time
from urllib.parse import urlparse
import websockets


async def run_client(
    ws_url: str,
    duration: float,
    records: dict[int, list[tuple[int, float, float | None]]],
    client_idx: int,
    order_errors: list[str],
) -> None:
    last_seq = -1
    client_events: list[tuple[int, float, float | None]] = []
    connect_kwargs = {"open_timeout": 10}
    if urlparse(ws_url).hostname in ("127.0.0.1", "localhost"):
        connect_kwargs["proxy"] = None
    try:
        async with websockets.connect(ws_url, **connect_kwargs) as ws:
            async def _read_loop() -> None:
                nonlocal last_seq
                async for raw in ws:
                    msg = json.loads(raw)
                    if msg.get("type") == "ball":
                        seq = int(msg["seq"])
                        if seq <= last_seq:
                            order_errors.append(
                                f"client {client_idx}: out-of-order seq {seq} after {last_seq}"
                            )
                        last_seq = seq
                        mono_ts = time.monotonic()
                        e2e_ms: float | None = None
                        if msg.get("created_at"):
                            try:
                                committed = datetime.fromisoformat(msg["created_at"])
                                if committed.tzinfo is None:
                                    committed = committed.replace(tzinfo=timezone.utc)
                                e2e_ms = max(
                                    0.0,
                                    (datetime.now(timezone.utc) - committed).total_seconds() * 1000.0,
                                )
                            except ValueError:
                                e2e_ms = None
                        client_events.append((seq, mono_ts, e2e_ms))

            try:
                await asyncio.wait_for(_read_loop(), timeout=duration)
            except asyncio.TimeoutError:
                pass
    except Exception as exc:
        order_errors.append(f"client {client_idx} error: {exc}")
    records[client_idx] = client_events


async def main() -> None:
    parser = argparse.ArgumentParser(description="50-client WebSocket broadcast test")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="HTTP/HTTPS base URL")
    parser.add_argument("--match-id", default="demo")
    parser.add_argument("--clients", type=int, default=50)
    parser.add_argument("--duration", type=float, default=12.0)
    args = parser.parse_args()

    parsed = urlparse(args.base_url)
    ws_scheme = "wss" if parsed.scheme == "https" else "ws"
    ws_url = f"{ws_scheme}://{parsed.netloc}/ws?matchId={args.match_id}"

    records: dict[int, list[tuple[int, float, float | None]]] = {}
    order_errors: list[str] = []

    print(f"Connecting {args.clients} WebSocket clients to {ws_url} for {args.duration}s...")
    tasks = [
        asyncio.create_task(run_client(ws_url, args.duration, records, i, order_errors))
        for i in range(args.clients)
    ]
    await asyncio.gather(*tasks)

    all_seqs = sorted({seq for evts in records.values() for seq, _, _ in evts})
    if not all_seqs:
        print("No ball events received during test window.")
        if order_errors:
            print("Errors:", order_errors[:5])
        return

    # Measure fan-out spread (max - min arrival) and committed-to-client e2e latency separately
    spreads_ms: list[float] = []
    e2e_samples_ms: list[float] = []
    missed = 0
    for seq in all_seqs:
        seq_evts = [(ts, e2e) for evts in records.values() for s, ts, e2e in evts if s == seq]
        if len(seq_evts) < args.clients:
            missed += args.clients - len(seq_evts)
        if len(seq_evts) >= 2:
            times = [ts for ts, _ in seq_evts]
            spreads_ms.append((max(times) - min(times)) * 1000.0)
        for _, e2e in seq_evts:
            if e2e is not None:
                e2e_samples_ms.append(e2e)

    print(f"Target URL: {args.base_url}")
    print(f"Clients: {args.clients}, Distinct balls observed: {len(all_seqs)}")
    print(f"Missed client-deliveries: {missed}")
    print(f"Ordering errors: {len(order_errors)}")
    if spreads_ms:
        print(
            f"Fan-out spread latency (ms): min={min(spreads_ms):.1f}, "
            f"avg={statistics.mean(spreads_ms):.1f}, max={max(spreads_ms):.1f}"
        )
    if e2e_samples_ms:
        print(
            f"Committed-to-client latency (ms): min={min(e2e_samples_ms):.1f}, "
            f"avg={statistics.mean(e2e_samples_ms):.1f}, max={max(e2e_samples_ms):.1f}"
        )


if __name__ == "__main__":
    asyncio.run(main())
