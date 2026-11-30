"""Robot-side LoRa telemetry service for an E22-900T22S UART modem.

Runs beside the existing Pi navigation server. It never sends motor commands.
Only authenticated status_request/ping packets are accepted from the gateway.
"""
from __future__ import annotations

import json
import os
import random
import signal
import time
import urllib.request
from typing import Any

try:
    from .fleet_network import (
        FleetNetwork, FleetPacketCodec, FleetPacketError, FleetSerialTransport, SequenceStore
    )
except ImportError:  # direct execution: python Navigation/src/fleet_radio_node.py
    from fleet_network import (
        FleetNetwork, FleetPacketCodec, FleetPacketError, FleetSerialTransport, SequenceStore
    )

DEVICE_ID = os.environ.get("FLEET_DEVICE_ID", "").strip()
ROOT_KEY_HEX = os.environ.get("FLEET_DEVICE_KEY", "").strip()
RADIO_PORT = os.environ.get("FLEET_RADIO_PORT", "/dev/serial0").strip()
RADIO_BAUD = int(os.environ.get("FLEET_RADIO_BAUD", "9600"))
HEALTH_URL = os.environ.get("FLEET_LOCAL_HEALTH_URL", "http://127.0.0.1:8000/health")
PUBLISH_PERIOD_S = max(5.0, float(os.environ.get("FLEET_TELEMETRY_PERIOD_S", "10")))
SEQUENCE_DB = os.environ.get(
    "FLEET_SEQUENCE_DB",
    "~/.local/state/weeding-rover/fleet-node-sequences.sqlite3",
)


def _compact_status(document: dict[str, Any]) -> dict[str, Any]:
    status = document.get("status") or {}
    hardware = status.get("hardware") or {}
    pose = status.get("pose_measured") or {}
    # Compact, bounded telemetry: no camera frames, map data, or personally
    # identifying information are ever sent over the radio.
    payload = {
        # Compact keys keep the authenticated JSON body below the 135-byte
        # payload budget even when the robot is reporting a fault state.
        "k": "t",
        "s": str(status.get("state", "UNKNOWN"))[:10],
        "m": int(bool(status.get("mission_active", False))),
        "x": int(float(pose.get("x_cm", 0))),
        "y": int(float(pose.get("y_cm", 0))),
        "h": int(float(pose.get("heading_deg", 0))),
        "l": int(bool(pose.get("localized", False))),
        "e": int(bool(hardware.get("estop_ok", False))),
        "w": int(bool(hardware.get("watchdog_ok", False))),
        "p": int(bool(hardware.get("esp32_connected", False))),
    }
    battery_pct = status.get("battery_pct")
    if battery_pct is not None:
        payload["b"] = max(0, min(100, int(float(battery_pct))))
    return payload


class FleetRadioNode:
    def __init__(self, device_id: str, root_key: bytes, port: str, baudrate: int):
        if len(root_key) != 32:
            raise ValueError("FLEET_DEVICE_KEY must be exactly 32 random bytes (64 hex characters)")
        self.device_id = device_id
        self.root_key = root_key
        self.tx_key = FleetNetwork._directional_key(root_key, b"device-to-gateway")
        self.rx_key = FleetNetwork._directional_key(root_key, b"gateway-to-device")
        self.sequences = SequenceStore(SEQUENCE_DB)
        self.stop_requested = False
        self.transport = FleetSerialTransport(
            port=port,
            baudrate=baudrate,
            on_frame=self._on_frame,
        )
        self.tx_count = 0
        self.rx_count = 0
        self.rejected_count = 0
        self.last_error: str | None = None

    def _on_frame(self, frame: bytes):
        # Transparent/broadcast RF means every node may hear every packet.
        # Read the unauthenticated destination header only to filter traffic;
        # authenticate the complete frame before acting on it.
        if len(frame) < 17:
            self.rejected_count += 1
            return
        try:
            header_target = frame[1:17].split(b"\x00", 1)[0].decode("ascii")
        except UnicodeDecodeError:
            self.rejected_count += 1
            return
        if header_target != self.device_id:
            return
        try:
            target, sequence, payload = FleetPacketCodec.decode(
                frame, {self.device_id: self.rx_key}
            )
            if not self.sequences.accept_rx(self.device_id, sequence):
                raise FleetPacketError("replayed gateway packet")
            if payload.get("kind") != "command" or not isinstance(payload.get("command"), dict):
                raise FleetPacketError("invalid gateway command envelope")
            command = payload["command"]
            kind = command.get("kind")
            if kind not in {"status_request", "ping"}:
                raise FleetPacketError("unsupported radio command; motion commands are disabled")
            self.rx_count += 1
            print(f"[FleetRadioNode] authenticated gateway command: {kind}")
            if kind == "status_request":
                self.publish()
        except FleetPacketError as exc:
            self.rejected_count += 1
            self.last_error = str(exc)

    @staticmethod
    def _get_local_health() -> dict[str, Any]:
        request = urllib.request.Request(HEALTH_URL, headers={"Accept": "application/json"})
        with urllib.request.urlopen(request, timeout=2.0) as response:
            document = json.loads(response.read(65536).decode("utf-8"))
        if not isinstance(document, dict):
            raise ValueError("local health endpoint returned an invalid response")
        return document

    def publish(self):
        try:
            payload = _compact_status(self._get_local_health())
            sequence = self.sequences.next(self.device_id)
            frame = FleetPacketCodec.encode(self.device_id, sequence, payload, self.tx_key)
            self.transport.send(frame)
            self.tx_count += 1
            self.last_error = None
            print(f"[FleetRadioNode] TX seq={sequence} state={payload['state']}")
        except Exception as exc:
            self.last_error = str(exc)
            print(f"[FleetRadioNode] publish failed: {exc}")

    def run(self):
        if not self.transport.start():
            raise RuntimeError(f"radio UART unavailable: {self.transport.last_error}")
        print(
            f"[FleetRadioNode] {self.device_id} online via {RADIO_PORT} "
            f"at {RADIO_BAUD} baud; telemetry every {PUBLISH_PERIOD_S:.0f}s"
        )
        # Random initial phase reduces simultaneous transmissions when several
        # robots boot together. The E22 LBT feature should also be enabled.
        deadline = time.monotonic() + random.uniform(0.5, PUBLISH_PERIOD_S)
        try:
            while not self.stop_requested:
                if time.monotonic() >= deadline:
                    self.publish()
                    deadline = time.monotonic() + PUBLISH_PERIOD_S
                time.sleep(0.1)
        finally:
            self.transport.stop()

    def stop(self, *_):
        self.stop_requested = True


def main():
    if not DEVICE_ID:
        raise SystemExit("Set FLEET_DEVICE_ID (1-16 printable ASCII characters)")
    if not ROOT_KEY_HEX:
        raise SystemExit("Set FLEET_DEVICE_KEY to a unique 64-character hex key")
    try:
        root_key = bytes.fromhex(ROOT_KEY_HEX)
    except ValueError as exc:
        raise SystemExit("FLEET_DEVICE_KEY must be valid hexadecimal") from exc

    node = FleetRadioNode(DEVICE_ID, root_key, RADIO_PORT, RADIO_BAUD)
    signal.signal(signal.SIGINT, node.stop)
    signal.signal(signal.SIGTERM, node.stop)
    node.run()


if __name__ == "__main__":
    main()
