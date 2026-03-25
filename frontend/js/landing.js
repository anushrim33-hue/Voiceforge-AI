/* ============================================================
   VoiceForge AI — Landing Page Interactions
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
    initNavbar();
    initAnimations();
    initDemoWaveform();
});

// --- Navbar scroll effect ---
function initNavbar() {
    const navbar = document.getElementById('navbar');
    const toggle = document.getElementById('navToggle');
    const links = document.querySelector('.nav-links');

    window.addEventListener('scroll', () => {
        navbar.classList.toggle('scrolled', window.scrollY > 60);
    });

    if (toggle && links) {
        toggle.addEventListener('click', () => {
            links.classList.toggle('open');
            toggle.classList.toggle('active');
        });
    }
}

// --- Scroll-triggered animations ---
function initAnimations() {
    const els = document.querySelectorAll('[data-animate]');
    if (!els.length) return;

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry, i) => {
                if (entry.isIntersecting) {
                    setTimeout(() => {
                        entry.target.classList.add('visible');
                    }, i * 100);
                    observer.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
    );

    els.forEach((el) => observer.observe(el));
}

// --- Animated waveform for demo section ---
function initDemoWaveform() {
    const canvas = document.getElementById('demoWaveform');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animId;

    function resize() {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * window.devicePixelRatio;
        canvas.height = rect.height * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }

    resize();
    window.addEventListener('resize', resize);

    const bars = 80;
    const barPhases = Array.from({ length: bars }, () => Math.random() * Math.PI * 2);

    function draw(t) {
        const w = canvas.width / window.devicePixelRatio;
        const h = canvas.height / window.devicePixelRatio;
        ctx.clearRect(0, 0, w, h);

        const barWidth = w / bars;
        const maxH = h * 0.7;

        for (let i = 0; i < bars; i++) {
            const phase = barPhases[i];
            const amp = 0.3 + 0.7 * Math.sin(phase + t * 0.002) * Math.sin(t * 0.001 + i * 0.15);
            const barH = Math.abs(amp) * maxH;
            const x = i * barWidth + barWidth * 0.15;
            const bw = barWidth * 0.7;

            // Gradient per bar
            const ratio = i / bars;
            const r = Math.round(168 + (6 - 168) * ratio);
            const g = Math.round(85 + (182 - 85) * ratio);
            const b = Math.round(247 + (212 - 247) * ratio);

            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.4 + Math.abs(amp) * 0.5})`;
            ctx.beginPath();
            ctx.roundRect(x, (h - barH) / 2, bw, barH, 3);
            ctx.fill();
        }

        animId = requestAnimationFrame(draw);
    }

    // Start when visible
    const observer = new IntersectionObserver(
        ([entry]) => {
            if (entry.isIntersecting) {
                draw(0);
                observer.unobserve(entry.target);
            }
        },
        { threshold: 0.3 }
    );

    observer.observe(canvas.parentElement.parentElement);
}
