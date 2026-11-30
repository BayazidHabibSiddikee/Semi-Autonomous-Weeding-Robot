# Fleet Radio Network (Gateway-Side Implementation)

This adds the first real software slice of the multi-robot communications system:
- AES-256-GCM authenticated encryption for radio packets.
- A unique 32-byte root key per robot, with HMAC-SHA256-derived directional keys.
- Persistent transmit counters and persistent receive replay protection (SQLite).
- A UART adapter for a transparent-mode LoRa modem, isolated from the ESP32 motor-control UART.
- Authenticated Pi API endpoints for fleet status, packet ingestion, and short-lease command packet transmission.

**Hardware limitation:** the Pi gateway side is implemented. The existing ESP32 firmware still owns motor control and its 250 ms watchdog; it does not yet decode this fleet packet protocol. A robot-side radio receiver/validator and the actual modem wiring/configuration must be added after the modem model and MCU connection are confirmed. The gateway will not claim that a command was delivered unless the UART adapter actually accepted the frame, and it never drives motors directly.

## 1. Hardware boundary

Use a separate UART-connected LoRa modem for the fleet radio. Do not share or reconfigure the ESP32 motor-controller UART (`/dev/ttyUSB0` by default).

For a UART modem:
- Connect modem TX -> Raspberry Pi UART RX.
- Connect modem RX -> Raspberry Pi UART TX.
- Connect grounds.
- Confirm the modem's UART logic voltage before wiring. Raspberry Pi GPIO UART is 3.3 V; do not connect a 5 V UART signal directly.
- Use a suitable regulated supply and antenna for the selected module.
- Configure both ends for transparent UART mode, the same baud rate, frequency, bandwidth, spreading factor, coding rate, preamble, sync word/network ID, and legal transmit power.
- The gateway adapter uses newline-delimited Base64 frames over UART. The LoRa module must transmit those bytes transparently. This is a transport convention, not a universal modem AT-command configuration.

Do not choose frequency, EIRP, or antenna gain until the exact radio module and current BTRC requirements are checked. LoRa is for low-rate telemetry/events, not continuous video or the 150 ms teleoperation control loop.

## 2. Gateway configuration

Install the navigation requirements:

```bash
cd Navigation
python -m pip install -r requirements.txt
```

Set the normal Pi API token and a unique key for each robot. Generate each 32-byte root key from a cryptographically secure random source; never reuse a key between robots and never commit real keys:

```bash
export PI_API_TOKEN='replace-with-a-long-random-api-token'
export FLEET_DEVICE_KEYS='rover-01:<64-hex-characters>,rover-02:<64-hex-characters>'
export FLEET_RADIO_PORT='/dev/ttyUSB1'
export FLEET_RADIO_BAUD='9600'
export FLEET_SEQUENCE_DB='/home/pi/.local/state/weeding-rover/fleet-sequences.sqlite3'
```

Use the actual modem port and baud rate. `FLEET_RADIO_PORT` must be different from the ESP32 motor-controller port. If it is omitted, the API remains available for packet-level testing but no physical radio is attached.

Start the existing Pi server as usual:

```bash
PI_API_TOKEN="$PI_API_TOKEN" uvicorn Navigation.src.pi_server:app --host 0.0.0.0 --port 8000
```

## 3. API

All fleet endpoints require the existing Pi API Bearer token.

- `GET /fleet/status` — configured device IDs, received node telemetry, online status, replay rejection count, and radio UART state.
- `POST /fleet/ingest` — accepts `{"frame_b64":"..."}`; intended for diagnostics or a trusted packet forwarder. Packet-level AES-GCM authentication and replay checks still apply.
- `POST /fleet/command` — accepts `{"device_id":"rover-01","command":{"kind":"status_request"},"lease_ms":200}`. Returns HTTP 503 if the radio UART is not connected. The command is encrypted and transmitted as a frame; this is not proof of robot receipt or execution.

A robot must independently authenticate the packet, enforce the lease, verify local safety interlocks, and acknowledge receipt. A network command must never bypass the physical E-stop, motor-controller watchdog, obstacle checks, or local autonomous safety controller.

## 4. Packet and cryptographic design

Binary frame:
- 1 byte protocol version.
- 16 bytes padded ASCII device ID.
- 8 bytes unsigned big-endian sequence number.
- AES-256-GCM ciphertext plus 16-byte authentication tag.

The complete binary frame is capped at 180 bytes to leave room for the UART Base64 envelope inside a typical 255-byte LoRa packet. The JSON plaintext budget is therefore intentionally small.

The per-device root key is never used directly as an AES key. HMAC-SHA256 derives independent keys for `device-to-gateway` and `gateway-to-device`, preventing nonce reuse between directions. The 12-byte GCM nonce is a 4-byte device-ID hash prefix plus the 8-byte sequence number. The sequence counter is persisted in SQLite so a gateway restart does not reset outbound nonces. Received sequence numbers are also persisted so replayed packets remain rejected after restart.

SHA-256 alone is not authentication or encryption. AES-GCM already provides confidentiality and packet authentication; the directional HMAC derivation separates traffic keys.

## 5. Not yet implemented / bench acceptance

Before this can be called a complete physical multi-robot network:
1. Select and document the exact LoRa modem and legal radio settings.
2. Implement the matching robot-side packet codec and persistent sequence counter.
3. Add robot-side command lease enforcement and explicit ACK packets.
4. Add mesh forwarding/routing and gateway failover (the current adapter is a single UART gateway link, not a mesh router).
5. Add link-quality metrics (RSSI/SNR) from the selected modem's documented response format.
6. Bench-test with motors disabled: valid packet, wrong key, modified ciphertext, duplicate sequence, gateway restart, UART unplug, radio loss, and command lease expiry.
7. Verify the 150 ms teleoperation path separately over the Wi-Fi/IP link. Do not route teleoperation video or the high-rate control loop over LoRa.
