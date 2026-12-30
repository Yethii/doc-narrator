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


def synthesize(request, model, progress, box):
    import lameenc
    import numpy as np
    import mlx.core as mx

    multipart = request.get("multipart") is True
    lines, voice = request["lines"], request["voice"]
    if (voice not in VOICES or voice[0] != sys.argv[1] or not isinstance(lines, list)
            or not 1 <= len(lines) <= (100000 if multipart else 15000)
            or any(not isinstance(s, str) or len(s) > 1000 for s in lines)
            or sum(map(len, lines)) > (2000000 if multipart else 450000)):
        raise ValueError()

    def new_encoder():
        encoder = lameenc.Encoder()
        encoder.set_in_sample_rate(RATE)
        encoder.set_channels(1)
        encoder.set_bit_rate(80)
        encoder.set_quality(3)
        return encoder

    checkpoints = multipart and request.get("checkpoints") is True
    last = max((i for i, line in enumerate(lines) if line), default=-1)
    encoder = new_encoder()
    spoken_count = 0
    audio = bytearray()
    starts, samples = [], 0
    parts = total = 0

    def flush_part():
        nonlocal parts, total
        if not audio:
            return
        total += len(audio)
        if total > 1024 * 1024 * 1024:
            raise ValueError()
        # Authenticate the section number in both protocol versions.
        if checkpoints:
            # A fresh encoder makes the next section independent after a restart.
            # Include MP3 frame padding in the timeline (80 kbit/s CBR).
            meta = json.dumps(dict(index=parts, starts=starts, duration=len(audio) / 10000,
                                   voice=voice), separators=(",", ":")).encode()
            sealed = box.encrypt(struct.pack(">I", len(meta)) + meta + audio)
        else:
            sealed = box.encrypt(struct.pack(">I", parts) + audio)
        progress.write(struct.pack(">II", 0xfffffffe, len(sealed)))
        progress.write(sealed)
        audio.clear()
        parts += 1

    gap = np.zeros(2400, dtype="<i2").tobytes()
    for i, line in enumerate(lines):
        starts.append(samples / RATE)
        if line:
            spoken_count += 1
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
        if checkpoints:
            if samples and (i == len(lines) - 1 or
                            (i < last and (spoken_count >= 20 or samples >= 60 * RATE or len(starts) >= 2000))):
                audio.extend(encoder.flush())
                flush_part()
                encoder = new_encoder()
                starts, samples, spoken_count = [], 0, 0
        elif multipart and (len(audio) >= 4 * 1024 * 1024 or (i + 1) % 2000 == 0):
            flush_part()
        if line or i == len(lines) - 1 or i % 100 == 0:
            progress.write(struct.pack(">I", i + 1))
    if checkpoints and parts:
        return json.dumps(dict(parts=parts, voice=voice)).encode()
    if not samples:
        raise ValueError()
    audio.extend(encoder.flush())
    if multipart:
        flush_part()
    meta = json.dumps(dict(starts=starts, duration=samples / RATE, voice=voice, parts=parts),
                      separators=(",", ":")).encode()
    return struct.pack(">I", len(meta)) + meta + audio


def main():
    # stdout and stderr go to /dev/null, including any library diagnostics.
    with os.fdopen(3, "wb", buffering=0) as channel:
        secret = PrivateKey.generate()
        channel.write(bytes(secret.public_key))
        peer = sys.stdin.buffer.read(32)
        box = Box(secret, PublicKey(peer))
        encrypted = sys.stdin.buffer.read(8_000_001)
        if len(encrypted) > 8_000_000:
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
            recording = synthesize(json.loads(box.decrypt(encrypted)), model, channel, box)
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
