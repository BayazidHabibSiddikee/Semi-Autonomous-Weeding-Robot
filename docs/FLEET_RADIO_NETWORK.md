# Fleet Radio Network (Gateway + Robot Node Prototype)

This adds the first real software slice of the multi-robot communications system:
- AES-256-GCM authenticated encryption for radio packets.
- A unique 32-byte root key per robot, with HMAC-SHA256-derived directional keys.
- Persistent transmit counters and persistent receive replay protection (SQLite).
- A UART adapter for a transparent-mode LoRa modem, isolated from the ESP32 motor-control UART.
- Authenticated Pi API endpoints for fleet status, packet ingestion, and short-lease command packet transmission.

**Hardware limitation:** the Pi gateway side is implemented. The existing ESP32 firmware still owns motor control and its 250 ms watchdog; it does not yet decode this fleet packet protocol. A robot-side radio receiver/validator and the actual modem wiring/configuration must be added after the modem model and MCU connection are confirmed. The gateway will not claim that a command was delivered unless the UART adapter actually accepted the frame, and it never drives motors directly.

## 0. Recommended reference radio

For the first physical prototype, use **one EBYTE E22-900T22S UART LoRa module per Raspberry Pi robot/gateway**, plus a suitable 1.27 mm breakout/carrier board, a 50-ohm antenna intended for the configured sub-GHz frequency, and a regulated supply. This is a practical UART module rather than a raw SX1262 RF chip: it avoids writing a radio driver and avoids changing the ESP32 motor firmware.

Manufacturer documentation lists:
- 850.125–930.125 MHz tuning range for the E22-900T22S.
- 22 dBm maximum RF output.
- UART TTL interface with 3.3 V logic.
- 2.7–5.5 V supply range and approximately 150 mA TX current at 22 dBm.
- Up to 240-byte RF packets and configurable air rates.
- Transparent, fixed-point, broadcast and repeater modes.

The module's factory/default frequency may be 868.125 MHz. **Do not power it up and transmit with factory settings.** Configure every unit to a frequency inside the locally permitted 915–925 MHz allocation, using the channel-to-frequency table for the exact module revision. Start at a lower power setting (e.g. 14 or 17 dBm) and increase only after checking the legal EIRP, antenna gain, module approval and field link. The BTRC IoT directive lists 915–925 MHz among the identified non-SIM IoT bands; it does not remove the need to comply with applicable equipment approval and other current BTRC rules.

The current software caps encrypted frames at 176 bytes. Base64 encoding plus its newline delimiter is 237 UART/RF bytes, within the module's documented 240-byte packet size.

**Prototype purchasing plan:** buy only two modules first (one gateway and one robot) for a range/packet test. If that works, scale to one module per robot plus the gateway (13 total for 12 robots). Add dedicated repeater-only units only if the site survey shows coverage gaps. Each repeater consumes a radio node and cannot operate as an ordinary telemetry endpoint while repeating.

**Topology for this implementation:** one gateway and up to 12 robot nodes in a broadcast/star telemetry network. The E22 family documents a hardware repeater mode, but a repeater-only module cannot act as a normal endpoint while repeating. Treat repeaters as separately planned infrastructure nodes, not as an automatically self-healing mesh. The first software release does not claim dynamic mesh routing.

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

## 2. Raspberry Pi wiring (E22-900T22S)

Use the Pi's primary UART (commonly `/dev/serial0`) and disable the Linux serial login shell while keeping the UART hardware enabled. On a Raspberry Pi header:

| E22 module | Raspberry Pi |
|---|---|
| TXD | GPIO15 / UART RXD (physical pin 10) |
| RXD | GPIO14 / UART TXD (physical pin 8) |
| GND | GND (e.g. physical pin 6) |
| VCC | External regulated 5 V supply, 500 mA or greater |
| M0 | GND for normal transparent mode |
| M1 | GND for normal transparent mode |
| AUX | Optional GPIO input for busy/ready monitoring |

The E22 UART logic is 3.3 V. Connect common ground. Do not power the radio from the Pi's 3.3 V rail; use a separate regulated supply with adequate TX current and connect its ground to the Pi ground. Never connect 5 V logic to Pi GPIO. Attach the antenna before enabling the transmitter.

The E22-900T22S is an SMD module with 1.27 mm pads: use a breakout/carrier board with correctly labelled pins, not loose jumper wires directly on the module. Check the exact manufacturer's revision and local equipment approval before ordering. Verify the carrier pinout before applying power.

Set the module UART to 9600 baud, 8N1, transparent mode, packet length 240 bytes, and a consistent network ID/channel on every node. Enable Listen-Before-Talk if supported by the exact firmware revision. Enable data RSSI only after checking its framing effect; the current packet reader expects newline-delimited Base64 and does not parse appended RSSI bytes.

## 3. Gateway configuration

Install the navigation requirements:

```bash
cd Navigation
python -m pip install -r requirements.txt
```

Set the normal Pi API token and a unique key for each robot. Generate each 32-byte root key from a cryptographically secure random source; never reuse a key between robots and never commit real keys:

```bash
export PI_API_TOKEN='replace-with-a-long-random-api-token'
export FLEET_DEVICE_KEYS='rover-01:<64-hex-characters>,rover-02:<64-hex-characters>'
export FLEET_RADIO_PORT='/dev/serial0'
export FLEET_RADIO_BAUD='9600'
export FLEET_SEQUENCE_DB='/home/pi/.local/state/weeding-rover/fleet-sequences.sqlite3'
```

Use the actual modem port and baud rate. `FLEET_RADIO_PORT` must be different from the ESP32 motor-controller port. If it is omitted, the API remains available for packet-level testing but no physical radio is attached.

Start the existing Pi server as usual:

```bash
PI_API_TOKEN="$PI_API_TOKEN" uvicorn Navigation.src.pi_server:app --host 0.0.0.0 --port 8000
```

### Robot node service

Run the following on each robot Pi after its local navigation server is running. Each robot must have a unique device ID and a unique 32-byte key. The gateway's `FLEET_DEVICE_KEYS` entry for that ID must contain the same key.

```bash
export FLEET_DEVICE_ID='rover-01'
export FLEET_DEVICE_KEY='64-hex-characters-for-this-robot'
export FLEET_RADIO_PORT='/dev/serial0'
export FLEET_RADIO_BAUD='9600'
export FLEET_LOCAL_HEALTH_URL='http://127.0.0.1:8000/health'
export FLEET_TELEMETRY_PERIOD_S='10'
export FLEET_SEQUENCE_DB='~/.local/state/weeding-rover/fleet-node-sequences.sqlite3'
python Navigation/src/fleet_radio_node.py
```

The node publishes compact authenticated status approximately every 10 seconds with a randomized initial offset. It reads the local `/health` endpoint and transmits only state, mission flag, estimated pose, localization status, ESP32 connection and safety flags. It does not send images or video. It accepts only authenticated `status_request` and `ping` packets; remote motion commands are deliberately rejected.

## 4. API

All fleet endpoints require the existing Pi API Bearer token.

- `GET /fleet/status` — configured device IDs, received node telemetry, online status, replay rejection count, and radio UART state.
- `POST /fleet/ingest` — accepts `{"frame_b64":"..."}`; intended for diagnostics or a trusted packet forwarder. Packet-level AES-GCM authentication and replay checks still apply.
- `POST /fleet/command` — accepts `{"device_id":"rover-01","command":{"kind":"status_request"},"lease_ms":200}`. Returns HTTP 503 if the radio UART is not connected. The command is encrypted and transmitted as a frame; this is not proof of robot receipt or execution.

A robot must independently authenticate the packet, enforce the lease, verify local safety interlocks, and acknowledge receipt. A network command must never bypass the physical E-stop, motor-controller watchdog, obstacle checks, or local autonomous safety controller.

## 5. Packet and cryptographic design

Binary frame:
- 1 byte protocol version.
- 16 bytes padded ASCII device ID.
- 8 bytes unsigned big-endian sequence number.
- AES-256-GCM ciphertext plus 16-byte authentication tag.

The complete binary frame is capped at 180 bytes to leave room for the UART Base64 envelope inside a typical 255-byte LoRa packet. The JSON plaintext budget is therefore intentionally small.

The per-device root key is never used directly as an AES key. HMAC-SHA256 derives independent keys for `device-to-gateway` and `gateway-to-device`, preventing nonce reuse between directions. The 12-byte GCM nonce is a 4-byte device-ID hash prefix plus the 8-byte sequence number. The sequence counter is persisted in SQLite so a gateway restart does not reset outbound nonces. Received sequence numbers are also persisted so replayed packets remain rejected after restart.

SHA-256 alone is not authentication or encryption. AES-GCM already provides confidentiality and packet authentication; the directional HMAC derivation separates traffic keys.

## 6. Not yet implemented / bench acceptance

Before this can be called a complete physical multi-robot network:
1. Select and document the exact LoRa modem and legal radio settings.
2. Implement the matching robot-side packet codec and persistent sequence counter.
3. Add robot-side command lease enforcement and explicit ACK packets.
4. Add mesh forwarding/routing and gateway failover (the current adapter is a single UART gateway link, not a mesh router).
5. Add link-quality metrics (RSSI/SNR) from the selected modem's documented response format.
6. Bench-test with motors disabled: valid packet, wrong key, modified ciphertext, duplicate sequence, gateway restart, UART unplug, radio loss, and command lease expiry.
7. Verify the 150 ms teleoperation path separately over the Wi-Fi/IP link. Do not route teleoperation video or the high-rate control loop over LoRa.


## Manufacturer and regulatory references

- [EBYTE E22-xxxT22S User Manual (V1.4)](https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2024/10/E22-xxxT22S_UserManual_EN_V1.4.pdf)
- [EBYTE E22-900T22S product page](https://www.ebyte.com/product/1587.html)
- [BTRC Directives for IoT Service in Bangladesh (November 2024)](https://btrc.gov.bd/sites/default/files/files/btrc.portal.gov.bd/notices/39c43add_dbec_488a_b3c9_20db1d2fadd6/2024-12-29-04-10-e2c409d438e43ab28f12135290cfba3b.pdf)

