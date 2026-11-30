"""Tests for authenticated fleet radio packets and gateway replay protection."""
import tempfile
import unittest
import time
import sys
from unittest.mock import Mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from fleet_network import (
    FleetNetwork,
    FleetPacketCodec,
    FleetPacketError,
)
from fleet_radio_node import FleetRadioNode, _compact_status
from fleet_simulator import FleetSimulationTransport
import fleet_radio_node as fleet_node_module


class FleetNetworkTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "fleet.sqlite3")
        self.root_key = bytes.fromhex("11" * 32)
        self.network = FleetNetwork({"rover-01": self.root_key}, self.db)
        self.rx_key = FleetNetwork._directional_key(self.root_key, b"device-to-gateway")
        self.tx_key = FleetNetwork._directional_key(self.root_key, b"gateway-to-device")

    def tearDown(self):
        self.tmp.cleanup()

    def telemetry_frame(self, seq=1):
        return FleetPacketCodec.encode(
            "rover-01", seq,
            {"kind": "telemetry", "battery_pct": 82, "state": "AUTO", "x_m": 12.4},
            self.rx_key,
        )

    def test_authenticated_telemetry_is_registered(self):
        result = self.network.ingest(self.telemetry_frame(), now=10.0)
        self.assertTrue(result["accepted"])
        snapshot = self.network.snapshot(now=10.5)
        self.assertEqual(snapshot["online_devices"], 1)
        self.assertEqual(snapshot["nodes"][0]["payload"]["battery_pct"], 82)

    def test_duplicate_packet_is_rejected(self):
        frame = self.telemetry_frame()
        self.network.ingest(frame)
        with self.assertRaises(FleetPacketError):
            self.network.ingest(frame)

    def test_replay_guard_survives_gateway_restart(self):
        frame = self.telemetry_frame(seq=7)
        self.network.ingest(frame)
        restarted = FleetNetwork({"rover-01": self.root_key}, self.db)
        with self.assertRaises(FleetPacketError):
            restarted.ingest(frame)

    def test_tampered_ciphertext_is_rejected(self):
        frame = bytearray(self.telemetry_frame())
        frame[-1] ^= 0x01
        with self.assertRaises(FleetPacketError):
            self.network.ingest(bytes(frame))

    def test_wrong_direction_key_is_rejected(self):
        frame = FleetPacketCodec.encode("rover-01", 1, {"kind": "telemetry"}, self.root_key)
        with self.assertRaises(FleetPacketError):
            self.network.ingest(frame)

    def test_command_uses_distinct_direction_key_and_short_lease(self):
        frame = self.network.issue_command("rover-01", {"kind": "status_request"}, lease_ms=200)
        device_id, seq, payload = FleetPacketCodec.decode(frame, {"rover-01": self.tx_key})
        self.assertEqual(device_id, "rover-01")
        self.assertEqual(seq, 1)
        self.assertEqual(payload["lease_ms"], 200)
        with self.assertRaises(FleetPacketError):
            self.network.issue_command("rover-01", {"kind": "status_request"}, lease_ms=251)

    def test_outbound_sequence_is_persistent(self):
        self.network.issue_command("rover-01", {"kind": "status_request"})
        restarted = FleetNetwork({"rover-01": self.root_key}, self.db)
        frame = restarted.issue_command("rover-01", {"kind": "status_request"})
        _, seq, _ = FleetPacketCodec.decode(frame, {"rover-01": self.tx_key})
        self.assertEqual(seq, 2)

    def test_motion_commands_are_rejected(self):
        with self.assertRaises(FleetPacketError):
            self.network.issue_command("rover-01", {"kind": "drive", "left": 1, "right": 1}, lease_ms=100)

    def test_compact_robot_telemetry_fits_radio_packet_budget(self):
        document = {
            "status": {
                "state": "NAVIGATING",
                "mission_active": True,
                "pose_measured": {"x_cm": -1234.5, "y_cm": 9999.9, "heading_deg": 270.5, "localized": True},
                "hardware": {"estop_ok": True, "watchdog_ok": True, "esp32_connected": True},
            }
        }
        payload = _compact_status(document)
        frame = FleetPacketCodec.encode(
            "rover-01", 1, payload,
            FleetNetwork._directional_key(self.root_key, b"device-to-gateway"),
        )
        self.assertLessEqual(len(frame), 176)

    def test_gateway_expands_compact_telemetry_for_dashboard(self):
        payload = _compact_status({
            "status": {
                "state": "NAVIGATING",
                "mission_active": True,
                "battery_pct": 73,
                "pose_measured": {"x_cm": 12, "y_cm": 34, "heading_deg": 90, "localized": True},
                "hardware": {"estop_ok": True, "watchdog_ok": True, "esp32_connected": True},
            }
        })
        frame = FleetPacketCodec.encode("rover-01", 1, payload, self.rx_key)
        self.network.ingest(frame)
        node = self.network.snapshot()["nodes"][0]
        self.assertEqual(node["payload"]["state"], "NAVIGATING")
        self.assertTrue(node["payload"]["estop_ok"])
        self.assertEqual(node["payload"]["pose_measured"]["x_cm"], 12)
        self.assertEqual(node["payload"]["battery_pct"], 73)

    def test_robot_node_accepts_authenticated_status_request_envelope(self):
        previous_db = fleet_node_module.SEQUENCE_DB
        fleet_node_module.SEQUENCE_DB = self.db
        try:
            node = FleetRadioNode("rover-01", self.root_key, "/dev/null", 9600)
            node.publish = Mock()
            command = {
                "kind": "command",
                "issued_at_ms": 123456,
                "lease_ms": 200,
                "command": {"kind": "status_request"},
            }
            frame = FleetPacketCodec.encode("rover-01", 1, command, self.tx_key)
            node._on_frame(frame)
            self.assertEqual(node.rx_count, 1)
            node.publish.assert_called_once()
        finally:
            fleet_node_module.SEQUENCE_DB = previous_db



    def test_simulator_emits_authenticated_robot_telemetry(self):
        network = FleetNetwork({"rover-01": self.root_key}, self.db)
        simulator = FleetSimulationTransport(
            {"rover-01": self.root_key}, network.ingest,
            latency_ms=0, jitter_ms=0, packet_loss=0, telemetry_period_s=60,
        )
        try:
            simulator.start()
            deadline = time.monotonic() + 2
            while time.monotonic() < deadline and network.snapshot()["online_devices"] == 0:
                time.sleep(0.02)
            snapshot = network.snapshot()
            self.assertEqual(snapshot["online_devices"], 1)
            self.assertTrue(snapshot["nodes"][0]["payload"]["estop_ok"])
            self.assertIn("battery_pct", snapshot["nodes"][0]["payload"])
            self.assertEqual(simulator.status()["transport"], "simulated")
        finally:
            simulator.stop()

    def test_simulator_answers_authenticated_status_request(self):
        network = FleetNetwork({"rover-01": self.root_key}, self.db)
        simulator = FleetSimulationTransport(
            {"rover-01": self.root_key}, network.ingest,
            latency_ms=0, jitter_ms=0, packet_loss=0, telemetry_period_s=60,
        )
        try:
            simulator.start()
            # Wait for the first periodic packet before checking the command response.
            deadline = time.monotonic() + 2
            while time.monotonic() < deadline and not network.snapshot()["nodes"]:
                time.sleep(0.02)
            before = network.snapshot()["nodes"][0]["sequence"]
            frame = network.issue_command("rover-01", {"kind": "status_request"})
            simulator.send(frame)
            deadline = time.monotonic() + 2
            while time.monotonic() < deadline:
                nodes = network.snapshot()["nodes"]
                if nodes and nodes[0]["sequence"] > before:
                    break
                time.sleep(0.02)
            self.assertGreater(network.snapshot()["nodes"][0]["sequence"], before)
        finally:
            simulator.stop()


    def test_simulator_random_walk_stays_inside_field(self):
        simulator = FleetSimulationTransport(
            {"rover-01": self.root_key, "rover-02": bytes([7]) * 32},
            lambda frame: None,
            latency_ms=0, jitter_ms=0, packet_loss=0,
        )
        before = dict(simulator._positions)
        # Advance in repeated intervals so direction changes are exercised.
        for tick in range(1, 121):
            simulator._advance_positions(simulator._motion_started + tick * 0.25)
        after = dict(simulator._positions)
        self.assertNotEqual(before, after)
        self.assertNotEqual(after["rover-01"], after["rover-02"])
        for x, y in after.values():
            self.assertGreaterEqual(x, 0.08)
            self.assertLessEqual(x, 2.32)
            self.assertGreaterEqual(y, 0.08)
            self.assertLessEqual(y, 1.52)

    def test_simulator_drops_packets_outside_gateway_radio_range(self):
        simulator = FleetSimulationTransport(
            {"rover-01": self.root_key}, lambda frame: None,
            latency_ms=0, jitter_ms=0, packet_loss=0, range_m=0.1,
        )
        simulator._positions["rover-01"] = (2.2, 1.4)
        simulator._publish_all()
        self.assertEqual(simulator.dropped_frames, 1)
        self.assertEqual(simulator._pending, [])

    def test_simulator_rejects_motion_command(self):
        simulator = FleetSimulationTransport(
            {"rover-01": self.root_key}, lambda frame: None,
            latency_ms=0, jitter_ms=0, packet_loss=0,
        )
        simulator.start()
        try:
            # Build a valid authenticated envelope to test the simulator boundary itself.
            key = FleetNetwork._directional_key(self.root_key, b"gateway-to-device")
            frame = FleetPacketCodec.encode(
                "rover-01", 1,
                {"kind": "command", "lease_ms": 100, "command": {"kind": "drive"}},
                key,
            )
            with self.assertRaises(FleetPacketError):
                simulator.send(frame)
        finally:
            simulator.stop()


if __name__ == "__main__":
    unittest.main()
