/* ============================================================
   VoiceForge AI — App Logic
   Handles recording, upload, API calls, and audio playback
   ============================================================ */

const API_BASE = '';
let sessionId = null;
let selectedFile = null;
let audioBlob = null;
let resultAudioUrl = null;
let resultAudioBlob = null;

// Audio playback
let previewAudio = null;
let resultAudio = null;

// Recorder
let mediaRecorder = null;
let recordedChunks = [];
let recordingStartTime = 0;
let timerInterval = null;
let recordAnalyser = null;
let recordStream = null;

// ----------------------------------------------------------------
// DOM Elements
// ----------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

document.addEventListener('DOMContentLoaded', () => {
    initModelStatusPoll();
    initTabs();
    initUpload();
    initRecorder();
    initTextInput();
    initGenerate();
    initResult();
});

// ----------------------------------------------------------------
// Model Status Polling
// ----------------------------------------------------------------
function initModelStatusPoll() {
    const dot = $('.status-dot');
    const text = $('.status-text');

    async function check() {
        try {
            const res = await fetch(`${API_BASE}/api/health`);
            const data = await res.json();
            if (data.model_loaded) {
                dot.classList.remove('loading', 'error');
                text.textContent = `Ready (${data.device.toUpperCase()})`;
                return true;
            } else {
                dot.classList.add('loading');
                text.textContent = 'Loading AI model...';
            }
        } catch {
            dot.classList.add('error');
            dot.classList.remove('loading');
            text.textContent = 'Server unavailable';
        }
        return false;
    }

    async function poll() {
        const ready = await check();
        if (!ready) setTimeout(poll, 3000);
    }
    poll();
}

// ----------------------------------------------------------------
// Tab Switching
// ----------------------------------------------------------------
function initTabs() {
    $$('.tab').forEach((tab) => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.tab;
            $$('.tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            $$('.tab-panel').forEach(p => p.classList.remove('active'));
            $(`#panel${capitalize(target)}`).classList.add('active');
        });
    });
}

// ----------------------------------------------------------------
// File Upload
// ----------------------------------------------------------------
function initUpload() {
    const dropZone = $('#dropZone');
    const fileInput = $('#fileInput');
    const browseBtn = $('#browseBtn');
    const fileInfo = $('#fileInfo');
    const uploadBtn = $('#uploadBtn');

    browseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
    });
    dropZone.addEventListener('click', () => fileInput.click());

    // Drag & Drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length) handleFile(fileInput.files[0]);
    });

    $('#removeFile').addEventListener('click', () => {
        selectedFile = null;
        audioBlob = null;
        fileInfo.classList.add('hidden');
        dropZone.classList.remove('hidden');
        $('#audioPreview').classList.add('hidden');
        uploadBtn.disabled = true;
    });

    uploadBtn.addEventListener('click', doUpload);
}

function handleFile(file) {
    const allowed = ['.wav', '.mp3', '.ogg', '.webm', '.m4a', '.flac'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
        showToast(`Unsupported format: ${ext}`, 'error');
        return;
    }
    selectedFile = file;
    audioBlob = null;
    $('#fileName').textContent = file.name;
    $('#fileSize').textContent = formatBytes(file.size);
    $('#dropZone').classList.add('hidden');
    $('#fileInfo').classList.remove('hidden');
    $('#uploadBtn').disabled = false;

    // Show audio preview
    showAudioPreview(URL.createObjectURL(file));
}

async function doUpload() {
    const btn = $('#uploadBtn');
    btn.disabled = true;
    btn.querySelector('span').textContent = 'Uploading...';

    try {
        const formData = new FormData();
        if (selectedFile) {
            formData.append('file', selectedFile);
        } else if (audioBlob) {
            formData.append('file', audioBlob, 'recording.wav');
        } else {
            showToast('No audio to upload', 'error');
            return;
        }

        const endpoint = selectedFile ? '/api/upload-voice' : '/api/upload-recording';
        const res = await fetch(`${API_BASE}${endpoint}`, {
            method: 'POST',
            body: formData,
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || 'Upload failed');
        }

        const data = await res.json();
        sessionId = data.session_id;
        showToast('Voice sample uploaded successfully!', 'success');
        goToStep(2);
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Upload & Continue';
    }
}

// ----------------------------------------------------------------
// Voice Recorder
// ----------------------------------------------------------------
function initRecorder() {
    const recordBtn = $('#recordBtn');
    recordBtn.addEventListener('click', toggleRecording);
}

async function toggleRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        stopRecording();
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recordStream = stream;
        recordedChunks = [];

        mediaRecorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
            audioBlob = new Blob(recordedChunks, { type: mediaRecorder.mimeType });
            selectedFile = null;
            stream.getTracks().forEach(t => t.stop());

            // Show preview
            showAudioPreview(URL.createObjectURL(audioBlob));
            $('#uploadBtn').disabled = false;

            // Show file info
            $('#fileName').textContent = 'Recording';
            $('#fileSize').textContent = formatBytes(audioBlob.size);
            showToast('Recording saved!', 'success');
        };

        mediaRecorder.start();
        recordingStartTime = Date.now();

        // UI
        $('#recordBtn').classList.add('recording');
        $('#recordStatus').textContent = 'Recording... Click to stop';
        $('#recordTimer').classList.remove('hidden');
        $('#recordWaveform').classList.remove('hidden');

        startTimer();
        startRecordVisualization(stream);
    } catch (e) {
        showToast('Microphone access denied. Please allow mic permissions.', 'error');
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
    }
    clearInterval(timerInterval);
    $('#recordBtn').classList.remove('recording');
    $('#recordStatus').textContent = 'Recording complete!';
    $('#recordTimer').classList.add('hidden');
}

function startTimer() {
    const timerText = $('#timerText');
    timerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
        const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const s = String(elapsed % 60).padStart(2, '0');
        timerText.textContent = `${m}:${s}`;

        // Auto-stop at 30s
        if (elapsed >= 30) stopRecording();
    }, 200);
}

function startRecordVisualization(stream) {
    const canvas = $('#recordWaveform');
    const ctx = canvas.getContext('2d');
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);
    recordAnalyser = audioCtx.createAnalyser();
    recordAnalyser.fftSize = 256;
    source.connect(recordAnalyser);

    const bufferLength = recordAnalyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
        if (!mediaRecorder || mediaRecorder.state !== 'recording') return;
        requestAnimationFrame(draw);

        const w = canvas.parentElement.clientWidth;
        canvas.width = w * window.devicePixelRatio;
        canvas.height = 60 * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

        recordAnalyser.getByteFrequencyData(dataArray);
        ctx.clearRect(0, 0, w, 60);

        const barWidth = w / bufferLength;
        for (let i = 0; i < bufferLength; i++) {
            const val = dataArray[i] / 255;
            const h = val * 50;
            const x = i * barWidth;
            ctx.fillStyle = `rgba(239, 68, 68, ${0.3 + val * 0.6})`;
            ctx.fillRect(x, (60 - h) / 2, barWidth - 1, h);
        }
    }
    draw();
}

function getSupportedMimeType() {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/wav'];
    for (const t of types) {
        if (MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
}

// ----------------------------------------------------------------
// Audio Preview
// ----------------------------------------------------------------
function showAudioPreview(url) {
    const container = $('#audioPreview');
    container.classList.remove('hidden');

    if (previewAudio) {
        previewAudio.pause();
        previewAudio = null;
    }

    previewAudio = new Audio(url);
    const playBtn = $('#previewPlayBtn');
    const timeEl = $('#previewTime');
    const canvas = $('#previewWaveform');

    previewAudio.addEventListener('loadedmetadata', () => {
        timeEl.textContent = formatTime(previewAudio.duration);
        drawStaticWaveform(canvas, '#a855f7');
    });

    previewAudio.addEventListener('timeupdate', () => {
        timeEl.textContent = formatTime(previewAudio.currentTime);
    });

    previewAudio.addEventListener('ended', () => {
        $('#previewPlayIcon').innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
    });

    playBtn.addEventListener('click', () => {
        if (previewAudio.paused) {
            previewAudio.play();
            $('#previewPlayIcon').innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
        } else {
            previewAudio.pause();
            $('#previewPlayIcon').innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
        }
    });
}

// ----------------------------------------------------------------
// Text Input
// ----------------------------------------------------------------
function initTextInput() {
    const textarea = $('#textInput');
    const charCount = $('#charCount');

    textarea.addEventListener('input', () => {
        charCount.textContent = `${textarea.value.length} / 5000`;
        $('#generateBtn').disabled = textarea.value.trim().length === 0;
    });
}

// ----------------------------------------------------------------
// Generate Speech
// ----------------------------------------------------------------
function initGenerate() {
    $('#generateBtn').addEventListener('click', doGenerate);
}

async function doGenerate() {
    const text = $('#textInput').value.trim();
    if (!text || !sessionId) return;

    const btn = $('#generateBtn');
    const spinner = $('#generateSpinner');
    const arrow = $('#generateArrow');
    const genText = $('#generateText');
    const progress = $('#progressBar');
    const progressFill = $('#progressFill');
    const progressText = $('#progressText');

    btn.disabled = true;
    spinner.classList.remove('hidden');
    arrow.classList.add('hidden');
    genText.textContent = 'Generating...';
    progress.classList.remove('hidden');

    // Fake progress
    let pct = 0;
    const interval = setInterval(() => {
        pct = Math.min(pct + Math.random() * 8, 90);
        progressFill.style.width = pct + '%';
        if (pct < 30) progressText.textContent = 'Analyzing voice characteristics...';
        else if (pct < 60) progressText.textContent = 'Generating speech...';
        else progressText.textContent = 'Finalizing audio...';
    }, 500);

    try {
        const language = $('#langSelect').value;
        const formData = new FormData();
        formData.append('session_id', sessionId);
        formData.append('text', text);
        formData.append('language', language);

        const res = await fetch(`${API_BASE}/api/generate-speech`, {
            method: 'POST',
            body: formData,
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || 'Generation failed');
        }

        resultAudioBlob = await res.blob();
        resultAudioUrl = URL.createObjectURL(resultAudioBlob);

        clearInterval(interval);
        progressFill.style.width = '100%';
        progressText.textContent = 'Done!';

        showToast('Speech generated successfully!', 'success');
        setTimeout(() => goToStep(3), 600);
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        clearInterval(interval);
        btn.disabled = false;
        spinner.classList.add('hidden');
        arrow.classList.remove('hidden');
        genText.textContent = 'Generate Speech';
        setTimeout(() => progress.classList.add('hidden'), 1000);
    }
}

// ----------------------------------------------------------------
// Result Player
// ----------------------------------------------------------------
function initResult() {
    $('#downloadBtn').addEventListener('click', downloadResult);
    $('#newGenerationBtn').addEventListener('click', () => goToStep(2));
    $('#startOverBtn').addEventListener('click', () => {
        sessionId = null;
        selectedFile = null;
        audioBlob = null;
        resultAudioUrl = null;
        resultAudioBlob = null;
        // Reset UI
        $('#dropZone').classList.remove('hidden');
        $('#fileInfo').classList.add('hidden');
        $('#audioPreview').classList.add('hidden');
        $('#uploadBtn').disabled = true;
        $('#textInput').value = '';
        $('#charCount').textContent = '0 / 5000';
        $('#generateBtn').disabled = true;
        goToStep(1);
    });
}

function initResultPlayer() {
    if (!resultAudioUrl) return;

    if (resultAudio) {
        resultAudio.pause();
        resultAudio = null;
    }

    resultAudio = new Audio(resultAudioUrl);
    const playBtn = $('#resultPlayBtn');
    const canvas = $('#resultWaveform');

    resultAudio.addEventListener('loadedmetadata', () => {
        $('#resultDuration').textContent = formatTime(resultAudio.duration);
        drawStaticWaveform(canvas, '#06b6d4');
    });

    resultAudio.addEventListener('timeupdate', () => {
        $('#resultCurrentTime').textContent = formatTime(resultAudio.currentTime);
        // Update waveform progress
        if (resultAudio.duration) {
            drawStaticWaveform(canvas, '#06b6d4', resultAudio.currentTime / resultAudio.duration);
        }
    });

    resultAudio.addEventListener('ended', () => {
        $('#resultPlayIcon').innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
        drawStaticWaveform(canvas, '#06b6d4', 0);
    });

    playBtn.onclick = () => {
        if (resultAudio.paused) {
            resultAudio.play();
            $('#resultPlayIcon').innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
        } else {
            resultAudio.pause();
            $('#resultPlayIcon').innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
        }
    };

    // Click-to-seek on waveform
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const ratio = (e.clientX - rect.left) / rect.width;
        resultAudio.currentTime = ratio * resultAudio.duration;
    });
}

function downloadResult() {
    if (!resultAudioBlob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(resultAudioBlob);
    a.download = 'voiceforge_output.wav';
    a.click();
    URL.revokeObjectURL(a.href);
}

// ----------------------------------------------------------------
// Step Navigation
// ----------------------------------------------------------------
function goToStep(n) {
    $$('.app-section').forEach(s => s.classList.remove('active'));
    $(`#step${n}`).classList.add('active');

    $$('.step-indicator').forEach((ind, i) => {
        ind.classList.remove('active', 'done');
        if (i + 1 < n) ind.classList.add('done');
        if (i + 1 === n) ind.classList.add('active');
    });

    if (n === 3) initResultPlayer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ----------------------------------------------------------------
// Waveform Drawing
// ----------------------------------------------------------------
function drawStaticWaveform(canvas, color, progress = 0) {
    const parent = canvas.parentElement;
    const w = parent.clientWidth;
    const h = parent.clientHeight || canvas.clientHeight || 80;
    canvas.width = w * window.devicePixelRatio;
    canvas.height = h * window.devicePixelRatio;
    const ctx = canvas.getContext('2d');
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.clearRect(0, 0, w, h);

    const bars = 100;
    const barWidth = w / bars;

    // Use seeded random for consistent waveform
    const seed = canvas.id === 'resultWaveform' ? 42 : 17;
    for (let i = 0; i < bars; i++) {
        const x = Math.sin(seed + i * 0.5) * 0.5 + 0.5;
        const amp = 0.2 + x * 0.6 + Math.sin(i * 0.3 + seed) * 0.2;
        const barH = Math.abs(amp) * (h * 0.7);
        const bx = i * barWidth + barWidth * 0.1;
        const bw = barWidth * 0.75;

        const isPlayed = i / bars <= progress;
        ctx.fillStyle = isPlayed ? color : `${color}33`;
        ctx.beginPath();
        ctx.roundRect(bx, (h - barH) / 2, bw, barH, 2);
        ctx.fill();
    }
}

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
}

function formatTime(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

function showToast(msg, type = 'info') {
    const container = $('#toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const iconSvg = type === 'error'
        ? '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
        : '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="16 8 10 16 7 13"/></svg>';

    toast.innerHTML = `${iconSvg}<span>${msg}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}
