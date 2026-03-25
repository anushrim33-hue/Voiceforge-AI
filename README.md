# 🎙️ VoiceForge AI — Voice Cloning Web App

Clone any voice in seconds using state-of-the-art AI. Upload a short voice sample, type your text, and generate natural-sounding speech — all running locally and privately.

## ✨ Features

- **Voice Upload & Recording** — Upload WAV/MP3/OGG files or record directly in the browser
- **AI Voice Cloning** — Powered by XTTS v2 (Coqui TTS), analyzes 10–30s of speech
- **Text-to-Speech** — Type any text and hear it in the cloned voice
- **17+ Languages** — English, Spanish, French, German, Chinese, Japanese, and more
- **Audio Download** — Export generated speech as WAV files
- **100% Private** — Everything runs locally on your machine

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────┐
│                    Frontend                       │
│  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ Landing Page  │  │    Voice Cloning App     │  │
│  │ (index.html)  │  │      (app.html)          │  │
│  │               │  │  ┌──────┐ ┌──────────┐   │  │
│  │ • Hero        │  │  │Upload│ │ Record   │   │  │
│  │ • Features    │  │  │ File │ │ Voice    │   │  │
│  │ • Demo        │  │  └──┬───┘ └────┬─────┘   │  │
│  │ • CTA         │  │     └────┬─────┘         │  │
│  └──────────────┘  │     ┌────▼──────┐         │  │
│                     │     │ Generate  │         │  │
│                     │     │ Speech    │         │  │
│                     │     └────┬──────┘         │  │
│                     │     ┌────▼──────┐         │  │
│                     │     │ Play &    │         │  │
│                     │     │ Download  │         │  │
│                     │     └───────────┘         │  │
│                     └──────────────────────────┘  │
└─────────────────────────┬────────────────────────┘
                          │ REST API
┌─────────────────────────▼────────────────────────┐
│                    Backend                        │
│  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ FastAPI       │  │    Voice Engine          │  │
│  │ (app.py)      │  │  (voice_engine.py)       │  │
│  │               │  │                          │  │
│  │ POST /upload  │──│  Coqui TTS (XTTS v2)    │  │
│  │ POST /generate│  │  • Model loading         │  │
│  │ GET  /health  │  │  • Voice analysis        │  │
│  └──────────────┘  │  • Speech synthesis       │  │
│                     └──────────────────────────┘  │
└──────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- **Python 3.10+** 
- **GPU recommended** (CUDA for fast generation; CPU works but is slower)

### Setup

```bash
# Clone the repository
git clone <repo-url>
cd voice-cloning

# Create virtual environment
python -m venv venv
venv\Scripts\activate       # Windows
# source venv/bin/activate  # macOS/Linux

# Install dependencies
cd backend
pip install -r requirements.txt

# Start the server
python app.py
```

The app will be available at **http://localhost:8000**

> **Note:** On first run, the XTTS v2 model (~1.8GB) will be automatically downloaded.

### Usage

1. Open **http://localhost:8000** — view the landing page
2. Click **"Start Cloning"** or navigate to **http://localhost:8000/app**
3. **Upload or record** a 10–30 second voice sample
4. **Type your text** and select a language
5. Click **"Generate Speech"** and wait for the AI to process
6. **Play** the result and **download** as WAV

## 🔧 Tech Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| Backend | **FastAPI** + **Uvicorn** | Async, fast, great for ML model serving |
| Voice AI | **Coqui TTS (XTTS v2)** | Best open-source voice cloning model |
| Frontend | **Vanilla HTML/CSS/JS** | No build step, lightweight, full control |
| Recording | **MediaRecorder API** | Native browser audio capture |
| Styling | **Custom CSS** | Dark glassmorphism theme |

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check, model status |
| `POST` | `/api/upload-voice` | Upload voice sample (WAV/MP3/OGG) |
| `POST` | `/api/upload-recording` | Upload browser recording |
| `POST` | `/api/generate-speech` | Generate speech from text |

## 🔑 Key Design Decisions

1. **XTTS v2 over alternatives** — Best balance of quality, speed, and ease of use. Supports 17+ languages with zero-shot cloning from short samples.

2. **FastAPI over Flask** — Async support is crucial for serving ML models without blocking. Background model loading keeps startup fast.

3. **Vanilla JS over React/Vue** — For a focused app like this, a framework would be overkill. Vanilla JS keeps the frontend fast, simple, and zero-config.

4. **Local-first architecture** — No cloud APIs, no data leaves the machine. Everything runs on the user's hardware for maximum privacy.

5. **Stepper UI pattern** — Guides users through the multi-step workflow (upload → generate → download) with clear progress indicators.

## 📋 Project Structure

```
voice cloning/
├── backend/
│   ├── app.py              # FastAPI server + routes
│   ├── voice_engine.py     # XTTS v2 wrapper
│   ├── requirements.txt    # Python deps
│   ├── uploads/            # Temp voice samples (gitignored)
│   └── outputs/            # Generated audio (gitignored)
├── frontend/
│   ├── index.html          # Landing page
│   ├── app.html            # Voice cloning app
│   ├── css/
│   │   ├── landing.css     # Landing page styles
│   │   └── app.css         # App styles
│   └── js/
│       ├── landing.js      # Landing page interactions
│       └── app.js          # App logic
├── .gitignore
└── README.md
```

## 📄 License

MIT License — free to use, modify, and distribute.
