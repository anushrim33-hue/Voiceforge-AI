"""
Voice Cloning AI — FastAPI Server
Serves the frontend and provides voice cloning API endpoints.
"""

import os
import asyncio
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from voice_engine import engine


# ---------------------------------------------------------------------------
# Lifespan — preload model in background
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Start loading the model in a background thread so the server starts fast
    loop = asyncio.get_event_loop()
    loop.run_in_executor(None, engine.load_model)
    yield


app = FastAPI(title="VoiceForge AI", version="1.0.0", lifespan=lifespan)

# CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Frontend static files
# ---------------------------------------------------------------------------
FRONTEND_DIR = Path(__file__).parent.parent / "frontend"


# ---------------------------------------------------------------------------
# API Routes
# ---------------------------------------------------------------------------

@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "model_loaded": engine.is_loaded(),
        "device": engine.device,
    }


@app.post("/api/upload-voice")
async def upload_voice(file: UploadFile = File(...)):
    """Upload a voice sample (WAV, MP3, OGG, WebM). Returns a session_id."""
    allowed = {".wav", ".mp3", ".ogg", ".webm", ".m4a", ".flac"}
    ext = Path(file.filename or "audio.wav").suffix.lower()
    if ext not in allowed:
        raise HTTPException(400, f"Unsupported format: {ext}. Use: {allowed}")

    contents = await file.read()
    if len(contents) < 1000:
        raise HTTPException(400, "Audio file too small — need at least 10 seconds of speech.")
    if len(contents) > 50_000_000:  # 50MB limit
        raise HTTPException(400, "File too large — max 50MB.")

    session_id = engine.save_upload(contents, file.filename or "audio.wav")
    return {"session_id": session_id, "filename": file.filename, "size": len(contents)}


@app.post("/api/upload-recording")
async def upload_recording(file: UploadFile = File(...)):
    """Upload a browser-recorded voice sample (WebM/WAV). Returns a session_id."""
    contents = await file.read()
    if len(contents) < 500:
        raise HTTPException(400, "Recording too short — need at least 10 seconds of speech.")

    session_id = engine.save_recording(contents)
    return {"session_id": session_id, "size": len(contents)}


@app.post("/api/generate-speech")
async def generate_speech(
    session_id: str = Form(...),
    text: str = Form(...),
    language: str = Form("en"),
):
    """Generate speech from text using the cloned voice."""
    if not engine.is_loaded():
        raise HTTPException(503, "Model is still loading. Please wait and try again.")

    if not text.strip():
        raise HTTPException(400, "Text cannot be empty.")

    if len(text) > 5000:
        raise HTTPException(400, "Text too long — max 5000 characters.")

    try:
        loop = asyncio.get_event_loop()
        output_path = await loop.run_in_executor(
            None,
            lambda: engine.generate_speech(session_id, text.strip(), language),
        )
    except ValueError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        print(f"[ERROR] Generation failed: {e}")
        raise HTTPException(500, f"Generation failed: {str(e)}")

    return FileResponse(
        path=str(output_path),
        media_type="audio/wav",
        filename="voiceforge_output.wav",
        headers={"Content-Disposition": "attachment; filename=voiceforge_output.wav"},
    )


# ---------------------------------------------------------------------------
# Serve Frontend
# ---------------------------------------------------------------------------

# Static assets (CSS, JS)
if (FRONTEND_DIR / "css").exists():
    app.mount("/css", StaticFiles(directory=str(FRONTEND_DIR / "css")), name="css")
if (FRONTEND_DIR / "js").exists():
    app.mount("/js", StaticFiles(directory=str(FRONTEND_DIR / "js")), name="js")
if (FRONTEND_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIR / "assets")), name="assets")


@app.get("/")
async def serve_landing():
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/app")
async def serve_app():
    return FileResponse(str(FRONTEND_DIR / "app.html"))


# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
