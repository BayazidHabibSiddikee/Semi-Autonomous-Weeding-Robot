"""Portable reference renderer for the planting cue (Python standard library)."""
import struct
import sys
import wave

samples = []
for i in range(3072):
    local = i % 1536
    freq = 523 if i < 1536 else 659
    phase = (local * freq * 256 // 22050) % 256
    shape = phase * 2 - 127 if phase < 128 else 383 - phase * 2
    edge = min(local, 1536 - local)
    samples.append(int(shape * edge * 3500 / 97536))
with wave.open(sys.argv[1], "wb") as output:
    output.setparams((1, 2, 22050, 0, "NONE", "not compressed"))
    output.writeframes(struct.pack("<3072h", *samples))
