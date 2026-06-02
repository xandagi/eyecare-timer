const QUOTES = [
    "Blink repeatedly to naturally moisten your eyes.",
    "Look at an object 20 feet away to relax eye muscles.",
    "Rest your eyes now to boost your productivity later.",
    "A small 20-second break saves you from long-term strain.",
    "Your health is your greatest wealth. Take a breath.",
    "Hydrate yourself and let your eyes rest for a moment."
];

let state = null;
let intervalId = null;

// DOM Elements
const timeDisplay = document.getElementById('timeDisplay');
const toggleBtn = document.getElementById('toggleBtn');
const resetBtn = document.getElementById('resetBtn');
const statusBadge = document.getElementById('statusBadge');
const statusText = statusBadge.querySelector('.text');
const progressCircle = document.querySelector('.progress-ring__circle');
const quoteContainer = document.getElementById('quoteContainer');
const motivationalQuote = document.getElementById('motivationalQuote');

const radius = progressCircle.r.baseVal.value;
const circumference = radius * 2 * Math.PI;

function init() {
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressCircle.style.strokeDashoffset = 0;

    // Fetch initial state
    chrome.runtime.sendMessage({ action: 'getState' }, (res) => {
        if (res) {
            state = res;
            updateUI();
            startTicker();
        }
    });

    loadStats();
    loadSettings();
    setupTabs();

    // Controls
    toggleBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'togglePause' }, (res) => {
            state = res;
            updateUI();
        });
    });

    resetBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'reset' }, (res) => {
            state = res;
            updateUI();
        });
    });
    
    document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
}

function updateUI() {
    if (!state) return;

    toggleBtn.textContent = state.isPaused ? 'Resume Timer' : 'Pause Timer';
    toggleBtn.style.background = state.isPaused ? 'rgba(255,255,255,0.2)' : '';

    if (state.isPaused) {
        statusBadge.className = 'status-badge paused';
        statusText.textContent = 'Timer Paused';
    } else if (state.phase === 'focus') {
        statusBadge.className = 'status-badge';
        statusText.textContent = 'Eyes Protected';
        quoteContainer.style.display = 'none';
    } else if (state.phase === 'break') {
        statusBadge.className = 'status-badge resting';
        statusText.textContent = 'Resting Eyes';
        quoteContainer.style.display = 'block';
        if (!motivationalQuote.textContent) {
            motivationalQuote.textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        }
    }
    
    updateTimer();
}

function updateTimer() {
    if (!state) return;

    let remaining = state.isPaused ? state.remainingTime : (state.endTime - Date.now());
    if (remaining < 0) remaining = 0;

    const totalDuration = state.phase === 'focus' ? state.focusDuration : state.breakDuration;
    
    // Progress Ring Calculation
    const percent = Math.max(0, Math.min(1, remaining / totalDuration));
    const offset = circumference - percent * circumference;
    progressCircle.style.strokeDashoffset = offset;
    
    // Dynamic color
    progressCircle.style.stroke = state.phase === 'focus' ? 'var(--medical-blue)' : 'var(--success-green)';

    // Time Formatting
    const totalSecs = Math.ceil(remaining / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    
    timeDisplay.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    
    // Auto sync when timer hits 0 to catch state transition smoothly
    if (!state.isPaused && remaining === 0) {
        setTimeout(() => {
            chrome.runtime.sendMessage({ action: 'getState' }, (res) => {
                if (res) {
                    state = res;
                    updateUI();
                }
            });
        }, 1000);
    }
}

function startTicker() {
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(updateTimer, 1000);
}

function loadStats() {
    chrome.storage.local.get(['stats'], (res) => {
        if (res.stats) {
            const today = new Date().toISOString().split('T')[0];
            if (res.stats.date === today) {
                document.getElementById('breaksCompleted').textContent = res.stats.breaksCompleted;
            } else {
                document.getElementById('breaksCompleted').textContent = '0';
            }
        }
    });
}

function loadSettings() {
    chrome.storage.local.get(['appState'], (res) => {
        if (res.appState) {
            const s = res.appState;
            document.getElementById('focusDurationInput').value = Math.round(s.focusDuration / 60000);
            document.getElementById('breakDurationInput').value = Math.round(s.breakDuration / 1000);
            document.getElementById('smartPauseToggle').checked = s.smartPause;
            document.getElementById('focusModeToggle').checked = s.focusMode;
            document.getElementById('blockedSitesInput').value = s.blockedSites ? s.blockedSites.join(', ') : '';
        }
    });
}

function saveSettings() {
    const focusDuration = parseInt(document.getElementById('focusDurationInput').value) || 20;
    const breakDuration = parseInt(document.getElementById('breakDurationInput').value) || 20;
    const smartPause = document.getElementById('smartPauseToggle').checked;
    const focusMode = document.getElementById('focusModeToggle').checked;
    
    const sitesStr = document.getElementById('blockedSitesInput').value;
    const blockedSites = sitesStr.split(',').map(s => s.trim()).filter(s => s.length > 0);

    const settings = { focusDuration, breakDuration, smartPause, focusMode, blockedSites };
    
    const btn = document.getElementById('saveSettingsBtn');
    btn.textContent = 'Saving...';

    chrome.runtime.sendMessage({ action: 'updateSettings', settings }, (res) => {
        state = res;
        updateUI();
        btn.textContent = 'Settings Saved!';
        btn.style.background = 'var(--success-green)';
        btn.style.color = '#000';
        
        setTimeout(() => {
            btn.textContent = 'Save Settings';
            btn.style.background = 'var(--medical-blue)';
            btn.style.color = 'var(--primary-navy)';
        }, 2000);
    });
}

function setupTabs() {
    const navLinks = document.querySelectorAll('.nav-links li');
    const tabContents = document.querySelectorAll('.tab-content');

    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            navLinks.forEach(l => l.classList.remove('active'));
            tabContents.forEach(t => t.classList.remove('active'));

            link.classList.add('active');
            document.getElementById(link.dataset.target).classList.add('active');
            
            if (link.dataset.target === 'stats') loadStats();
        });
    });
}

function playChime() {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        
        const ctx = new AudioContextClass();
        // Chrome requires a user gesture or resume() to start audio
        if (ctx.state === 'suspended') {
            // We can't really do much here without a click, 
            // but we can try to resume if the popup is active
            ctx.resume();
        }

        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.frequency.exponentialRampToValueAtTime(1046.50, ctx.currentTime + 0.1); // C6
        
        gainNode.gain.setValueAtTime(0, ctx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1);
        
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 1);
    } catch(e) {
        console.error("Audio playback failed", e);
    }
}

// Listen for background state changes to keep UI synced across popups
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.appState) {
        const newState = changes.appState.newValue;
        if (newState) {
            const oldPhase = state ? state.phase : null;
            state = newState;
            if (oldPhase && oldPhase !== state.phase) {
                playChime();
                if (state.phase === 'focus') {
                    motivationalQuote.textContent = ''; // clear quote
                }
            }
            updateUI();
        }
    }
    if (namespace === 'local' && changes.stats) {
        loadStats();
    }
});

document.addEventListener('DOMContentLoaded', init);
