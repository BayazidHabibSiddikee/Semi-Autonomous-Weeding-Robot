"""Render short original mono action effects using only the Python standard library."""
from pathlib import Path
import math
import random
import struct
import wave

OUT = Path(__file__).resolve().parents[1] / "assets" / "sounds"
RATE = 22050
# Duration, initial pitch, final pitch, noise mix, decay.
CUES = {
    "plant": (0.18, 330, 490, 0.32, 5.5),
    "water": (0.28, 780, 340, 0.72, 3.5),
    "harvest": (0.27, 490, 790, 0.20, 4.5),
    "ready": (0.23, 650, 870, 0.08, 5.0),
    "expand": (0.32, 260, 530, 0.35, 3.8),
    "build": (0.30, 180, 310, 0.60, 5.0),
    "sale": (0.30, 900, 1250, 0.12, 5.5),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (duration, start, end, noise_mix, decay) in CUES.items():
        rng = random.Random(name)
        phase = low = 0.0
        samples = bytearray()
        for i in range(int(RATE * duration)):
            t = i / (RATE * duration)
            phase += math.tau * (start + (end - start) * t) / RATE
            low += 0.18 * (rng.uniform(-1, 1) - low)
            tone = math.sin(phase) + 0.18 * math.sin(2 * phase)
            envelope = min(1.0, t * 35) * min(1.0, (1 - t) * 15) * math.exp(-decay * t)
            value = 0.65 * envelope * ((1 - noise_mix) * tone + noise_mix * low * 2.5)
            samples.extend(struct.pack("<h", int(max(-1, min(1, value)) * 32767)))
        with wave.open(str(OUT / f"{name}.wav"), "wb") as audio:
            audio.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            audio.writeframes(samples)


if __name__ == "__main__":
    main()
