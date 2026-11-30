"""Deterministic-enough virtual LoRa medium for software-in-the-loop fleet tests.

Uses the production packet codec and directional keys. It simulates radio delay,
jitter, loss and range without opening a serial port or controlling robot motors.
"""
from __future__ import annotations

import math
import random
import threading
import time
from typing import Any, Callable

try:
    from .fleet_network import FleetNetwork, FleetPacketCodec, FleetPacketError, MAX_FRAME_BYTES
except ImportError:
    from fleet_network import FleetNetwork, FleetPacketCodec, FleetPacketError, MAX_FRAME_BYTES


class FleetSimulationTransport:
    """A virtual gateway radio with simulated robot endpoints."""

    def __init__(
        self,
        keys: dict[str, bytes],
        on_frame: Callable[[bytes], Any],
        *,
        latency_ms: float = 45.0,
        jitter_ms: float = 12.0,
        packet_loss: float = 0.02,
        range_m: float = 2000.0,
        telemetry_period_s: float = 5.0,
        seed: int = 7,
    ):
        if latency_ms < 0 or jitter_ms < 0 or range_m <= 0 or telemetry_period_s <= 0:
            raise ValueError("latency/jitter must be non-negative; range/period must be positive")
        if not 0.0 <= packet_loss <= 1.0:
            raise ValueError("packet_loss must be between 0 and 1")
        self.keys = dict(keys)
        self.on_frame = on_frame
        self.latency_ms = float(latency_ms)
        self.jitter_ms = float(jitter_ms)
        self.packet_loss = float(packet_loss)
        self.range_m = float(range_m)
        self.telemetry_period_s = float(telemetry_period_s)
        self._rng = random.Random(seed)
        self._lock = threading.RLock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._pending: list[tuple[float, bytes]] = []
        self._tx_seq = {device_id: 0 for device_id in self.keys}
        self._rx_seq = {device_id: -1 for device_id in self.keys}
        self._command_seq = {device_id: -1 for device_id in self.keys}
        self._battery = {device_id: self._rng.uniform(72.0, 99.0) for device_id in self.keys}
        self._heading = {device_id: self._rng.uniform(0.0, 360.0) for device_id in self.keys}
        self._positions = {
            device_id: (0.25 + (index % 4) * 0.55, 0.25 + (index // 4) * 0.55)
            for index, device_id in enumerate(sorted(self.keys))
        }
        self._motion_phase = {
            device_id: index * (2.0 * math.pi / max(1, len(self.keys)))
            for index, device_id in enumerate(sorted(self.keys))
        }
        self._motion_started = time.monotonic()
        self._motion_last_update = self._motion_started
        self._next_direction_change = {
            device_id: self._motion_started + self._rng.uniform(1.5, 4.5)
            for device_id in self.keys
        }
        self._speed_mps = {
            device_id: self._rng.uniform(0.08, 0.22)
            for device_id in self.keys
        }
        self.rx_frames = 0
        self.tx_frames = 0
        self.dropped_frames = 0
        self.last_error: str | None = None
        self._next_telemetry = 0.0

    @property
    def connected(self) -> bool:
        return self._thread is not None and self._thread.is_alive() and not self._stop.is_set()

    def start(self) -> bool:
        if self.connected:
            return True
        self._stop.clear()
        self._next_telemetry = time.monotonic()
        self._thread = threading.Thread(target=self._run, name="fleet-radio-simulator", daemon=True)
        self._thread.start()
        return True

    def _queue(self, frame: bytes, distance_m: float = 0.0):
        with self._lock:
            if len(frame) > MAX_FRAME_BYTES:
                self.last_error = "simulated frame exceeded packet budget"
                self.dropped_frames += 1
                return
            if distance_m > self.range_m or self._rng.random() < self.packet_loss:
                self.dropped_frames += 1
                return
            delay_ms = max(0.0, self.latency_ms + self._rng.uniform(-self.jitter_ms, self.jitter_ms))
            self._pending.append((time.monotonic() + delay_ms / 1000.0, frame))
            self._pending.sort(key=lambda item: item[0])

    def _make_telemetry(self, device_id: str) -> bytes:
        self._tx_seq[device_id] += 1
        x, y = self._positions[device_id]
        self._battery[device_id] = max(0.0, self._battery[device_id] - self._rng.uniform(0.001, 0.015))
        payload = {
            "k": "t",
            "s": "AUTO",
            "m": 1,
            "x": int(x * 100),
            "y": int(y * 100),
            "h": int(self._heading[device_id]),
            "l": 1,
            "e": 1,
            "w": 1,
            "p": 1,
            "b": int(self._battery[device_id]),
        }
        key = FleetNetwork._directional_key(self.keys[device_id], b"device-to-gateway")
        return FleetPacketCodec.encode(device_id, self._tx_seq[device_id], payload, key)

    def _advance_positions(self, now: float):
        """Advance independent random walks, reflecting at the field edges.

        The field boundary constrains physical position; radio range is checked
        separately when packets are queued, so a rover can leave gateway coverage.
        """
        dt = max(0.0, now - self._motion_last_update)
        if dt == 0.0:
            return

        # Small substeps keep boundary reflections stable after delayed simulator ticks.
        steps = max(1, math.ceil(dt / 0.1))
        step_s = dt / steps
        for step in range(steps):
            step_time = self._motion_last_update + (step + 1) * step_s
            for device_id in self.keys:
                if step_time >= self._next_direction_change[device_id]:
                    self._heading[device_id] = self._rng.uniform(0.0, 360.0)
                    self._speed_mps[device_id] = self._rng.uniform(0.08, 0.22)
                    self._next_direction_change[device_id] = (
                        step_time + self._rng.uniform(1.5, 4.5)
                    )

                x, y = self._positions[device_id]
                angle = math.radians(self._heading[device_id])
                x += math.cos(angle) * self._speed_mps[device_id] * step_s
                y += math.sin(angle) * self._speed_mps[device_id] * step_s

                # Reflect from the physical field boundary instead of wrapping around.
                if x < 0.08 or x > 2.32:
                    x = min(2.32, max(0.08, x))
                    self._heading[device_id] = (180.0 - self._heading[device_id]) % 360.0
                if y < 0.08 or y > 1.52:
                    y = min(1.52, max(0.08, y))
                    self._heading[device_id] = (-self._heading[device_id]) % 360.0

                self._positions[device_id] = (x, y)

        self._motion_last_update = now

    def _publish_all(self):
        for device_id in self.keys:
            frame = self._make_telemetry(device_id)
            x, y = self._positions[device_id]
            self._queue(frame, math.hypot(x - 1.2, y - 0.8))

    def send(self, frame: bytes):
        """Accept an authenticated gateway command and schedule its robot response."""
        if not self.connected:
            raise RuntimeError("fleet simulation transport is not running")
        if len(frame) > MAX_FRAME_BYTES or len(frame) < 17:
            raise FleetPacketError("invalid simulated gateway frame")
        try:
            device_id = frame[1:17].split(b"\x00", 1)[0].decode("ascii")
        except UnicodeDecodeError as exc:
            raise FleetPacketError("invalid simulated target id") from exc
        if device_id not in self.keys:
            raise FleetPacketError("unknown simulated target")
        rx_key = FleetNetwork._directional_key(self.keys[device_id], b"gateway-to-device")
        decoded_id, sequence, envelope = FleetPacketCodec.decode(frame, {device_id: rx_key})
        with self._lock:
            if sequence <= self._command_seq[decoded_id]:
                raise FleetPacketError("replayed simulated gateway command")
            self._command_seq[decoded_id] = sequence
        command = envelope.get("command")
        if envelope.get("kind") != "command" or not isinstance(command, dict):
            raise FleetPacketError("invalid simulated command envelope")
        if command.get("kind") not in {"status_request", "ping"}:
            raise FleetPacketError("simulated motion commands are disabled")
        self.tx_frames += 1
        if command["kind"] == "status_request":
            with self._lock:
                response = self._make_telemetry(device_id)
                x, y = self._positions[device_id]
                self._queue(response, math.hypot(x - 1.2, y - 0.8))

    def _run(self):
        while not self._stop.is_set():
            now = time.monotonic()
            with self._lock:
                self._advance_positions(now)
                if now >= self._next_telemetry:
                    self._publish_all()
                    self._next_telemetry = now + self.telemetry_period_s
                ready = []
                while self._pending and self._pending[0][0] <= now:
                    ready.append(self._pending.pop(0)[1])
            for frame in ready:
                try:
                    self.on_frame(frame)
                    self.rx_frames += 1
                except Exception as exc:
                    self.last_error = str(exc)
            self._stop.wait(0.01)

    def status(self) -> dict[str, Any]:
        return {
            "transport": "simulated",
            "connected": self.connected,
            "latency_ms": self.latency_ms,
            "jitter_ms": self.jitter_ms,
            "packet_loss": self.packet_loss,
            "range_m": self.range_m,
            "telemetry_period_s": self.telemetry_period_s,
            "rx_frames": self.rx_frames,
            "tx_frames": self.tx_frames,
            "dropped_frames": self.dropped_frames,
            "last_error": self.last_error,
        }

    def stop(self):
        self._stop.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.0)
        self._thread = None
