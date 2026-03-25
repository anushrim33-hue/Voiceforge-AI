"""
Voice Cloning Engine — wraps Coqui TTS XTTS v2 for voice cloning and TTS.
"""

import os
import io
import uuid
import traceback
import subprocess
import torch
from pathlib import Path
from TTS.api import TTS

# Directories
UPLOAD_DIR = Path(__file__).parent / "uploads"
OUTPUT_DIR = Path(__file__).parent / "outputs"
UPLOAD_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)


def convert_to_wav(input_path: Path) -> Path:
    """Convert any audio file to 22050Hz mono WAV using ffmpeg."""
    wav_path = input_path.with_suffix(".converted.wav")
    if wav_path.exists():
        return wav_path
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(input_path),
                "-ar", "22050", "-ac", "1", "-sample_fmt", "s16",
                str(wav_path),
            ],
            capture_output=True, check=True, timeout=60,
        )
        print(f"[VoiceEngine] Converted {input_path.name} -> {wav_path.name}")
        return wav_path
    except Exception as e:
        print(f"[VoiceEngine] FFmpeg conversion failed: {e}")
        # Fall back to original file
        return input_path


class VoiceEngine:
    """Manages voice cloning and text-to-speech generation using XTTS v2."""

    def __init__(self):
        self.model = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self._loaded = False
        self.voice_samples: dict[str, Path] = {}

    def load_model(self):
        """Load the XTTS v2 model (lazy initialization)."""
        if self._loaded:
            return
        print(f"[VoiceEngine] Loading XTTS v2 on {self.device}...")
        self.model = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(self.device)
        self._loaded = True
        print("[VoiceEngine] Model loaded successfully!")

    def is_loaded(self) -> bool:
        return self._loaded

    def save_upload(self, file_bytes: bytes, filename: str) -> str:
        """Save an uploaded voice sample and return a session ID."""
        session_id = str(uuid.uuid4())
        ext = Path(filename).suffix.lower() or ".wav"
        save_path = UPLOAD_DIR / f"{session_id}{ext}"
        save_path.write_bytes(file_bytes)
        # Convert to WAV for XTTS compatibility
        wav_path = convert_to_wav(save_path)
        self.voice_samples[session_id] = wav_path
        print(f"[VoiceEngine] Saved upload: {wav_path} ({len(file_bytes)} bytes)")
        return session_id

    def save_recording(self, audio_bytes: bytes) -> str:
        """Save a recorded voice sample (WebM/WAV) and return a session ID."""
        session_id = str(uuid.uuid4())
        # Browser recordings are typically WebM/Opus
        save_path = UPLOAD_DIR / f"{session_id}.webm"
        save_path.write_bytes(audio_bytes)
        # Convert to WAV for XTTS compatibility
        wav_path = convert_to_wav(save_path)
        self.voice_samples[session_id] = wav_path
        print(f"[VoiceEngine] Saved recording: {wav_path} ({len(audio_bytes)} bytes)")
        return session_id

    def generate_speech(self, session_id: str, text: str, language: str = "en") -> Path:
        """Generate speech from text using the cloned voice (sync — runs in executor)."""
        if not self._loaded:
            self.load_model()

        voice_path = self.voice_samples.get(session_id)
        if not voice_path or not voice_path.exists():
            raise ValueError(f"No voice sample found for session: {session_id}")

        output_path = OUTPUT_DIR / f"{session_id}_{uuid.uuid4().hex[:8]}.wav"

        print(f"[VoiceEngine] Generating speech for session {session_id}...")
        print(f"[VoiceEngine] Text: {text[:100]}...")
        print(f"[VoiceEngine] Speaker WAV: {voice_path}")

        try:
            self.model.tts_to_file(
                text=text,
                speaker_wav=str(voice_path),
                language=language,
                file_path=str(output_path),
            )
        except Exception as e:
            print(f"[VoiceEngine] TTS generation error:\n{traceback.format_exc()}")
            raise

        print(f"[VoiceEngine] Generated: {output_path}")
        return output_path

    def cleanup_session(self, session_id: str):
        """Clean up files for a session."""
        voice_path = self.voice_samples.pop(session_id, None)
        if voice_path and voice_path.exists():
            voice_path.unlink()


# Singleton instance
engine = VoiceEngine()

