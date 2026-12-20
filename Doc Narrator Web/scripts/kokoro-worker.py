"""One offline MLX job. Only this process opens the phone's encrypted document."""
import gc
import json
import logging
import os
import resource
import tempfile
import struct
import sys
from pathlib import Path

resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
logging.disable(logging.CRITICAL)
os.umask(0o077)
os.environ.update(
    HF_HUB_CACHE=str(Path.home() / "Models/hf-hub"),
    HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1", DO_NOT_TRACK="1",
)
from nacl.public import Box, PrivateKey, PublicKey

MODEL = Path.home() / "Models/Kokoro-82M-bf16"
VOICES = {"af_heart", "am_michael", "bf_emma", "bm_george"}
RATE = 24000
MAX_BYTES = 125_000_000


def synthesize(request, model, progress):
    import lameenc
    import numpy as np
    import mlx.core as mx

    lines, voice = request["lines"], request["voice"]
    if (voice not in VOICES or voice[0] != sys.argv[1] or not isinstance(lines, list)
            or not 1 <= len(lines) <= 15000
            or any(not isinstance(s, str) or len(s) > 1000 for s in lines)
            or sum(map(len, lines)) > 450000):
        raise ValueError()
    encoder = lameenc.Encoder()
    encoder.set_in_sample_rate(RATE)
    encoder.set_channels(1)
    encoder.set_bit_rate(80)
    encoder.set_quality(3)
    audio = bytearray()
    starts, samples = [], 0
    gap = np.zeros(2400, dtype="<i2").tobytes()
    for i, line in enumerate(lines):
        starts.append(samples / RATE)
        if line:
            spoken = False
            for result in model.generate(text=line, voice=voice, speed=1.0, lang_code=voice[0]):
                pcm = np.asarray(result.audio, dtype=np.float32).reshape(-1)
                if result.sample_rate != RATE or not pcm.size or not np.isfinite(pcm).all():
                    raise ValueError()
                peak = float(np.max(np.abs(pcm)))
                if peak > 0.95:
                    pcm = pcm * (0.92 / peak)
                audio.extend(encoder.encode((pcm * 32767).astype("<i2").tobytes()))
                samples += pcm.size
                spoken = True
            # Keep a cue even for punctuation-only PDF fragments.
            if not spoken and any(c.isalnum() for c in line):
                raise ValueError()
            audio.extend(encoder.encode(gap))
            samples += len(gap) // 2
            if len(audio) > MAX_BYTES:
                raise ValueError()
            if mx.get_cache_memory() > 256 * 1024 * 1024:
                mx.clear_cache()
        progress.write(struct.pack(">I", i + 1))
    if not samples:
        raise ValueError()
    audio.extend(encoder.flush())
    meta = json.dumps(dict(starts=starts, duration=samples / RATE, voice=voice),
                      separators=(",", ":")).encode()
    return struct.pack(">I", len(meta)) + meta + audio


def main():
    # stdout and stderr go to /dev/null, including any library diagnostics.
    with os.fdopen(3, "wb", buffering=0) as channel:
        secret = PrivateKey.generate()
        channel.write(bytes(secret.public_key))
        peer = sys.stdin.buffer.read(32)
        box = Box(secret, PublicKey(peer))
        encrypted = sys.stdin.buffer.read(2_000_001)
        if len(encrypted) > 2_000_000:
            raise ValueError()

        import mlx.core as mx
        from mlx_audio.tts.utils import load_model

        model = None
        try:
            model = load_model(str(MODEL))
            # eSpeak copies a dylib into the worker's private startup directory.
            # Finish loading it before decryption. No temporary media files.
            if model._get_pipeline(sys.argv[1]).g2p.fallback is None:
                raise RuntimeError()
            tempfile.tempdir = os.path.join(os.environ["TMPDIR"], "disabled")
            recording = synthesize(json.loads(box.decrypt(encrypted)), model, channel)
        finally:
            model = None
            gc.collect()
            mx.clear_cache()
        # Return ciphertext, including the timing manifest. The broker never
        # gets either private key. Box prepends a fresh random nonce.
        channel.write(struct.pack(">I", 0xffffffff))
        with os.fdopen(os.dup(channel.fileno()), "wb") as out:
            out.write(box.encrypt(recording))


if __name__ == "__main__":
    main()
