"""Local development fallback. Never download weights or send audio."""
import os
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
from faster_whisper import WhisperModel

def timestamp(seconds):
    minutes, ms = divmod(round(seconds * 1000), 60000)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{ms//1000:02}.{ms%1000:03}"

model = WhisperModel("base.en", device="cpu", compute_type="int8", local_files_only=True)
segments, _ = model.transcribe("speech.wav", language="en")
print("WEBVTT\n")
for seg in segments:
    print(timestamp(seg.start), "-->", timestamp(seg.end))
    print(seg.text.strip(), end="\n\n")
