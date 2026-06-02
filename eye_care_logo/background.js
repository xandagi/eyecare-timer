const DEFAULT_FOCUS_MIN = 20;
const DEFAULT_BREAK_SEC = 20;

let state = {
    phase: 'focus', // 'focus' or 'break'
    endTime: 0,
    isPaused: false,
    remainingTime: 0,
    focusDuration: DEFAULT_FOCUS_MIN * 60 * 1000,
    breakDuration: DEFAULT_BREAK_SEC * 1000,
    smartPause: true,
    focusMode: false,
    blockedSites: []
};

// Initialize or reload state from local storage
async function initState() {
    const res = await chrome.storage.local.get(['appState', 'stats']);
    if (res.appState) {
        state = { ...state, ...res.appState };
    } else {
        state.endTime = Date.now() + state.focusDuration;
        await saveState();
    }
    
    if (!res.stats) {
        const today = new Date().toISOString().split('T')[0];
        await chrome.storage.local.set({ stats: { date: today, breaksCompleted: 0 } });
    }
}

async function saveState() {
    await chrome.storage.local.set({ appState: state });
}

// Alarm logic
function setupAlarm() {
    chrome.alarms.clear('phase_end');
    if (!state.isPaused) {
        // Alarms API requires delay in minutes if we want to use 'delayInMinutes', 
        // but 'when' accepts exact timestamp in ms.
        chrome.alarms.create('phase_end', { when: state.endTime });
    }
}

async function handlePhaseEnd() {
    if (state.phase === 'focus') {
        // Switch to Break Phase
        state.phase = 'break';
        state.endTime = Date.now() + state.breakDuration;
        await saveState();
        setupAlarm();
        await disableFocusMode();
        showNotification("Time to rest!", "Look 20 feet away for 20 seconds.", true);
    } else {
        // Switch to Focus Phase
        await incrementStats();
        state.phase = 'focus';
        state.endTime = Date.now() + state.focusDuration;
        await saveState();
        setupAlarm();
        if (state.focusMode) await enableFocusMode();
        showNotification("Break over!", "Back to work. Your eyes are protected.", false);
    }
}

function showNotification(title, message, isHighPriority) {
    chrome.notifications.create({
        type: 'basic',
        iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAFElEQVR42mP8z/AwEQMQMIIwIgAAG0oB/1m2+cQAAAAASUVORK5CYII=', // transparent fallback
        title: title,
        message: message,
        priority: isHighPriority ? 2 : 0,
        requireInteraction: isHighPriority
    });
}

async function incrementStats() {
    const res = await chrome.storage.local.get(['stats']);
    const today = new Date().toISOString().split('T')[0];
    let stats = res.stats || { date: today, breaksCompleted: 0 };
    if (stats.date !== today) {
        stats = { date: today, breaksCompleted: 0 };
    }
    stats.breaksCompleted += 1;
    await chrome.storage.local.set({ stats });
}

// Idle detection (Smart Pause)
chrome.idle.setDetectionInterval(60); // 1 minute

async function pauseTimer() {
    state.isPaused = true;
    state.remainingTime = state.endTime - Date.now();
    if (state.remainingTime < 0) state.remainingTime = 0;
    chrome.alarms.clear('phase_end');
    await saveState();
}

async function resumeTimer() {
    state.isPaused = false;
    state.endTime = Date.now() + state.remainingTime;
    setupAlarm();
    await saveState();
}

// Focus Mode via Declarative Net Request
async function enableFocusMode() {
    if (!state.blockedSites || state.blockedSites.length === 0) return;
    
    const rules = state.blockedSites.map((site, index) => {
        let domain = site.trim();
        if (!domain) return null;
        domain = domain.replace(/^https?:\/\//, '').split('/')[0];
        
        return {
            id: index + 1,
            priority: 1,
            action: { type: "block" },
            condition: { urlFilter: `*://${domain}/*`, resourceTypes: ["main_frame"] }
        };
    }).filter(r => r !== null);
    
    if (rules.length === 0) return;

    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: Array.from({length: 100}, (_, i) => i + 1), // clear old rules up to 100
        addRules: rules
    });
}

async function disableFocusMode() {
    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: Array.from({length: 100}, (_, i) => i + 1)
    });
}

// Event Listeners (Must be registered synchronously at top-level)
chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === 'phase_end') {
        await initState();
        await handlePhaseEnd();
    }
});

chrome.idle.onStateChanged.addListener(async (idleState) => {
    await initState();
    if (!state.smartPause) return;
    
    if (idleState === 'idle' || idleState === 'locked') {
        if (!state.isPaused) await pauseTimer();
    } else if (idleState === 'active') {
        if (state.isPaused) await resumeTimer();
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getState') {
        initState().then(() => sendResponse(state));
        return true;
    } else if (request.action === 'togglePause') {
        initState().then(async () => {
            if (state.isPaused) await resumeTimer();
            else await pauseTimer();
            sendResponse(state);
        });
        return true;
    } else if (request.action === 'reset') {
        initState().then(async () => {
            state.phase = 'focus';
            state.isPaused = false;
            state.endTime = Date.now() + state.focusDuration;
            setupAlarm();
            if (state.focusMode) await enableFocusMode();
            await saveState();
            sendResponse(state);
        });
        return true;
    } else if (request.action === 'updateSettings') {
        initState().then(async () => {
            state.focusDuration = request.settings.focusDuration * 60 * 1000;
            state.breakDuration = request.settings.breakDuration * 1000;
            state.smartPause = request.settings.smartPause;
            
            const oldFocusMode = state.focusMode;
            state.focusMode = request.settings.focusMode;
            state.blockedSites = request.settings.blockedSites;
            
            state.phase = 'focus';
            state.isPaused = false;
            state.endTime = Date.now() + state.focusDuration;
            setupAlarm();
            
            if (state.focusMode) {
                await enableFocusMode();
            } else if (oldFocusMode) {
                await disableFocusMode();
            }
            await saveState();
            sendResponse(state);
        });
        return true;
    }
});

// Boot check
initState().then(async () => {
    if (!state.isPaused && state.endTime < Date.now()) {
        await handlePhaseEnd();
    } else if (!state.isPaused) {
        setupAlarm();
        if (state.phase === 'focus' && state.focusMode) {
            await enableFocusMode();
        }
    }
});
