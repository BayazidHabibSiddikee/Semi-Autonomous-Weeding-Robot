"""Authenticated, replay-protected fleet radio packet layer.

Radio-independent framing for a UART-connected LoRa modem in transparent mode.
Each device has a unique 32-byte root key. Directional subkeys are derived with
HMAC-SHA256 (device-to-gateway and gateway-to-device) to prevent nonce reuse
across opposite traffic directions. This module deliberately does not issue motor commands: decoded packets are
telemetry/events only, and outbound commands are short-lived signed/encrypted
intents that a robot-side safety controller must independently validate.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

VERSION = 1
DEVICE_ID_BYTES = 16
HEADER_BYTES = 1 + DEVICE_ID_BYTES + 8
MAX_FRAME_BYTES = 176  # Base64 + newline fits E22's 240-byte RF packet
MAX_PAYLOAD_BYTES = MAX_FRAME_BYTES - HEADER_BYTES - 16  # AES-GCM tag
MAX_COMMAND_LEASE_MS = 250
OFFLINE_AFTER_S = 30.0  # fleet nodes publish at a randomized 10-second interval


class FleetPacketError(ValueError):
    """Malformed, unauthenticated, oversized, or replayed radio packet."""


def _device_id_bytes(device_id: str) -> bytes:
    try:
        raw = device_id.encode("ascii", errors="strict")
    except (AttributeError, UnicodeEncodeError) as exc:
        raise FleetPacketError("device_id must be printable ASCII") from exc
    if not raw or len(raw) > DEVICE_ID_BYTES or any(c < 0x21 or c > 0x7E for c in raw):
        raise FleetPacketError("device_id must be 1-16 printable ASCII bytes")
    return raw.ljust(DEVICE_ID_BYTES, b"\x00")


def _nonce(device_id: str, sequence: int) -> bytes:
    if not 0 <= sequence <= 0xFFFFFFFFFFFFFFFF:
        raise FleetPacketError("sequence outside uint64 range")
    return hashlib.sha256(device_id.encode("ascii")).digest()[:4] + sequence.to_bytes(8, "big")


def _aesgcm():
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    except ImportError as exc:
        raise RuntimeError("Install cryptography>=42.0 to enable authenticated fleet radio packets") from exc
    return AESGCM


class FleetPacketCodec:
    """AES-256-GCM authenticated encryption with per-device keys and AAD header."""

    @staticmethod
    def encode(device_id: str, sequence: int, payload: dict[str, Any], key: bytes) -> bytes:
        if len(key) != 32:
            raise FleetPacketError("device key must be exactly 32 bytes (AES-256)")
        if not isinstance(sequence, int) or not 0 <= sequence <= 0xFFFFFFFFFFFFFFFF:
            raise FleetPacketError("sequence outside uint64 range")
        header = bytes([VERSION]) + _device_id_bytes(device_id) + sequence.to_bytes(8, "big")
        plain = json.dumps(payload, separators=(",", ":"), allow_nan=False).encode("utf-8")
        if len(plain) > MAX_PAYLOAD_BYTES:
            raise FleetPacketError(f"payload too large; maximum plaintext is {MAX_PAYLOAD_BYTES} bytes")
        cipher = _aesgcm()(key).encrypt(_nonce(device_id, sequence), plain, header)
        frame = header + cipher
        if len(frame) > MAX_FRAME_BYTES:
            raise FleetPacketError("encoded radio frame exceeds configured LoRa payload budget")
        return frame

    @staticmethod
    def decode(frame: bytes, keys: dict[str, bytes]) -> tuple[str, int, dict[str, Any]]:
        if not isinstance(frame, bytes) or len(frame) < HEADER_BYTES + 16 or len(frame) > MAX_FRAME_BYTES:
            raise FleetPacketError("invalid frame length")
        if frame[0] != VERSION:
            raise FleetPacketError("unsupported packet version")
        raw_id = frame[1:1 + DEVICE_ID_BYTES].split(b"\x00", 1)[0]
        try:
            device_id = raw_id.decode("ascii")
        except UnicodeDecodeError as exc:
            raise FleetPacketError("invalid device id encoding") from exc
        if not device_id or device_id not in keys:
            raise FleetPacketError("unknown device")
        sequence = int.from_bytes(frame[1 + DEVICE_ID_BYTES:HEADER_BYTES], "big")
        header = frame[:HEADER_BYTES]
        try:
            plain = _aesgcm()(keys[device_id]).decrypt(_nonce(device_id, sequence), frame[HEADER_BYTES:], header)
            payload = json.loads(plain.decode("utf-8"))
        except Exception as exc:
            raise FleetPacketError("authentication or payload validation failed") from exc
        if not isinstance(payload, dict):
            raise FleetPacketError("payload must be a JSON object")
        return device_id, sequence, payload


class SequenceStore:
    """Persistent monotonic transmit counters; prevents AES-GCM nonce reuse on reboot."""

    def __init__(self, path: str):
        self.path = os.path.expanduser(path)
        self._lock = threading.Lock()
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as db:
            db.execute("CREATE TABLE IF NOT EXISTS counters (device_id TEXT PRIMARY KEY, seq INTEGER NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS rx_sequences (device_id TEXT PRIMARY KEY, seq INTEGER NOT NULL)")

    def _connect(self):
        return sqlite3.connect(self.path, timeout=5)

    def next(self, device_id: str) -> int:
        with self._lock, self._connect() as db:
            db.execute("INSERT OR IGNORE INTO counters(device_id, seq) VALUES(?, 0)", (device_id,))
            db.execute("UPDATE counters SET seq = seq + 1 WHERE device_id = ?", (device_id,))
            value = db.execute("SELECT seq FROM counters WHERE device_id = ?", (device_id,)).fetchone()[0]
            return int(value)
    def accept_rx(self, device_id: str, sequence: int) -> bool:
        """Persist replay state so restarting the gateway does not reopen old packets."""
        with self._lock, self._connect() as db:
            db.execute("INSERT OR IGNORE INTO rx_sequences(device_id, seq) VALUES(?, -1)", (device_id,))
            current = int(db.execute("SELECT seq FROM rx_sequences WHERE device_id = ?", (device_id,)).fetchone()[0])
            if sequence <= current:
                return False
            db.execute("UPDATE rx_sequences SET seq = ? WHERE device_id = ?", (sequence, device_id))
            return True


@dataclass
class FleetNode:
    device_id: str
    sequence: int
    payload: dict[str, Any]
    last_seen: float


class FleetNetwork:
    """Thread-safe fleet registry and authenticated command packet factory."""

    def __init__(self, keys: dict[str, bytes], sequence_db: str = "~/.local/state/weeding-rover/fleet-sequences.sqlite3"):
        self.keys = dict(keys)
        self.sequences = SequenceStore(sequence_db)
        self.nodes: dict[str, FleetNode] = {}
        self._lock = threading.RLock()
        self.rejected_packets = 0

    @classmethod
    def from_environment(cls) -> "FleetNetwork":
        keys: dict[str, bytes] = {}
        # Format: FLEET_DEVICE_KEYS=rover-01:<64-hex-chars>,rover-02:<64-hex-chars>
        for entry in os.environ.get("FLEET_DEVICE_KEYS", "").split(","):
            if not entry.strip():
                continue
            device_id, sep, encoded = entry.strip().partition(":")
            if not sep:
                raise ValueError("FLEET_DEVICE_KEYS entries must use device-id:64-hex-chars")
            key = bytes.fromhex(encoded)
            _device_id_bytes(device_id)
            if len(key) != 32:
                raise ValueError(f"FLEET_DEVICE_KEYS key for {device_id} must be 32 bytes")
            if device_id in keys:
                raise ValueError(f"duplicate FLEET_DEVICE_KEYS entry for {device_id}")
            keys[device_id] = key
        db_path = os.environ.get("FLEET_SEQUENCE_DB", "~/.local/state/weeding-rover/fleet-sequences.sqlite3")
        return cls(keys, db_path)

    def ingest(self, frame: bytes, now: float | None = None) -> dict[str, Any]:
        try:
            rx_keys = {device_id: self._directional_key(key, b"device-to-gateway") for device_id, key in self.keys.items()}
            device_id, sequence, payload = FleetPacketCodec.decode(frame, rx_keys)
            if not self.sequences.accept_rx(device_id, sequence):
                raise FleetPacketError("replayed or out-of-order sequence")
            if payload.get("k") == "t":
                # Preserve compact fields before replacing the wire payload with
                # the dashboard-facing representation.
                battery_pct = payload.get("b")
                payload = {
                    "kind": "telemetry",
                    "state": str(payload.get("s", "UNKNOWN")),
                    "mission_active": bool(payload.get("m", 0)),
                    "pose_measured": {
                        "x_cm": payload.get("x", 0),
                        "y_cm": payload.get("y", 0),
                        "heading_deg": payload.get("h", 0),
                        "localized": bool(payload.get("l", 0)),
                    },
                    "estop_ok": bool(payload.get("e", 0)),
                    "watchdog_ok": bool(payload.get("w", 0)),
                    "esp32_connected": bool(payload.get("p", 0)),
                }
                if battery_pct is not None:
                    payload["battery_pct"] = battery_pct
            with self._lock:
                node = FleetNode(device_id, sequence, payload, time.monotonic() if now is None else now)
                self.nodes[device_id] = node
            return {"accepted": True, "device_id": device_id, "sequence": sequence}
        except FleetPacketError:
            with self._lock:
                self.rejected_packets += 1
            raise

    @staticmethod
    def _directional_key(base_key: bytes, direction: bytes) -> bytes:
        return hmac.new(base_key, b"weeding-rover/fleet/v1/" + direction, hashlib.sha256).digest()

    def issue_command(self, device_id: str, command: dict[str, Any], lease_ms: int = MAX_COMMAND_LEASE_MS) -> bytes:
        if device_id not in self.keys:
            raise FleetPacketError("unknown target device")
        if not isinstance(command, dict) or command.get("kind") not in {"status_request", "ping"}:
            raise FleetPacketError("only status_request and ping commands are enabled; motion commands are forbidden")
        if not 1 <= int(lease_ms) <= MAX_COMMAND_LEASE_MS:
            raise FleetPacketError(f"command lease must be 1-{MAX_COMMAND_LEASE_MS} ms")
        envelope = {
            "kind": "command",
            "issued_at_ms": int(time.time() * 1000),
            "lease_ms": int(lease_ms),
            "command": command,
        }
        seq = self.sequences.next(device_id)
        return FleetPacketCodec.encode(device_id, seq, envelope, self._directional_key(self.keys[device_id], b"gateway-to-device"))

    def snapshot(self, now: float | None = None) -> dict[str, Any]:
        ts = time.monotonic() if now is None else now
        with self._lock:
            nodes = []
            for node in self.nodes.values():
                age = max(0.0, ts - node.last_seen)
                nodes.append({
                    "device_id": node.device_id,
                    "sequence": node.sequence,
                    "online": age <= OFFLINE_AFTER_S,
                    "age_s": round(age, 3),
                    "payload": node.payload,
                })
            return {
                "ok": True,
                "security": "AES-256-GCM + HMAC-derived directional keys + persistent replay guard",
                "configured_devices": sorted(self.keys),
                "online_devices": sum(1 for n in nodes if n["online"]),
                "nodes": sorted(nodes, key=lambda n: n["device_id"]),
                "rejected_packets": self.rejected_packets,
            }


def decode_base64_frame(value: str) -> bytes:
    if not isinstance(value, str) or len(value) > 512:
        raise FleetPacketError("frame_b64 must be a bounded base64 string")
    try:
        frame = base64.b64decode(value, validate=True)
    except Exception as exc:
        raise FleetPacketError("frame_b64 is not valid base64") from exc
    if len(frame) > MAX_FRAME_BYTES:
        raise FleetPacketError("radio frame exceeds configured maximum")
    return frame


def encode_base64_frame(frame: bytes) -> str:
    return base64.b64encode(frame).decode("ascii")


class FleetSerialTransport:
    """Optional newline/base64 UART adapter for a LoRa modem in transparent mode.

    The modem must be configured for transparent UART operation. Keep this UART
    separate from the ESP32 motor-controller UART. This transport only moves
    encrypted fleet packets; it never touches motor-control serial commands.
    """

    def __init__(self, port: str, baudrate: int, on_frame, max_line_bytes: int = 512):
        self.port = port
        self.baudrate = baudrate
        self.on_frame = on_frame
        self.max_line_bytes = max_line_bytes
        self._serial = None
        self._thread = None
        self._stop = threading.Event()
        self._write_lock = threading.Lock()
        self.last_error: str | None = None
        self.rx_frames = 0
        self.tx_frames = 0

    def start(self) -> bool:
        try:
            import serial
            self._serial = serial.Serial(self.port, self.baudrate, timeout=1.0, write_timeout=1.0)
        except Exception as exc:
            self.last_error = str(exc)
            return False
        self._stop.clear()
        self._thread = threading.Thread(target=self._read_loop, name="fleet-radio-uart", daemon=True)
        self._thread.start()
        return True

    def _read_loop(self):
        while not self._stop.is_set():
            try:
                line = self._serial.readline(self.max_line_bytes + 1)
                if not line:
                    continue
                if len(line) > self.max_line_bytes or not line.endswith(b"\n"):
                    self.last_error = "oversized or unterminated UART frame discarded"
                    continue
                frame = base64.b64decode(line.strip(), validate=True)
                if len(frame) > MAX_FRAME_BYTES:
                    raise FleetPacketError("UART frame exceeds radio payload limit")
                self.on_frame(frame)
                self.rx_frames += 1
            except FleetPacketError as exc:
                self.last_error = str(exc)
            except Exception as exc:
                if not self._stop.is_set():
                    self.last_error = str(exc)
                    time.sleep(0.1)

    def send(self, frame: bytes):
        if self._serial is None or not self._serial.is_open:
            raise RuntimeError("fleet radio UART is not connected")
        if len(frame) > MAX_FRAME_BYTES:
            raise FleetPacketError("radio frame exceeds configured maximum")
        line = base64.b64encode(frame) + b"\n"
        if len(line) > self.max_line_bytes:
            raise FleetPacketError("encoded UART line exceeds configured maximum")
        with self._write_lock:
            self._serial.write(line)
            self._serial.flush()
        self.tx_frames += 1

    def stop(self):
        self._stop.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.0)
        if self._serial is not None:
            try:
                self._serial.close()
            finally:
                self._serial = None
