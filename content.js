chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "showBreakOverlay") {
        showOverlay(request.duration);
    } else if (request.action === "hideBreakOverlay") {
        hideOverlay();
    }
});

function showOverlay(duration) {
    let overlay = document.getElementById('vision-shield-overlay');
    if (overlay) overlay.remove(); // Remove existing if any

    overlay = document.createElement('div');
    overlay.id = 'vision-shield-overlay';
    
    // Create shadow root to avoid style conflicts with the page
    const shadow = overlay.attachShadow({mode: 'open'});
    
    const container = document.createElement('div');
    container.className = 'vs-overlay-container';
    container.innerHTML = `
        <div class="vs-modal">
            <div class="vs-logo">👁️</div>
            <h1>Vision Shield: Break Time!</h1>
            <p>Look 20 feet away for 20 seconds.</p>
            <div class="vs-timer">${Math.ceil(duration / 1000)}s</div>
            <div class="vs-footer">Designed and Developed by Engineer Iffat Yasin</div>
        </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
        .vs-overlay-container {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(10, 17, 40, 0.9);
            backdrop-filter: blur(10px);
            z-index: 2147483647;
            display: flex;
            justify-content: center;
            align-items: center;
            color: white;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            pointer-events: all;
        }
        .vs-modal {
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.2);
            padding: 40px;
            border-radius: 24px;
            text-align: center;
            box-shadow: 0 20px 50px rgba(0,0,0,0.5);
            max-width: 450px;
            animation: vsFadeIn 0.5s ease;
        }
        @keyframes vsFadeIn {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .vs-logo { font-size: 72px; margin-bottom: 20px; }
        .vs-modal h1 { color: #00d2ff; margin: 0 0 10px 0; font-size: 28px; font-weight: 700; }
        .vs-modal p { color: #d0d8e8; font-size: 18px; margin-bottom: 20px; }
        .vs-timer { font-size: 56px; font-weight: 800; color: #00ff88; margin: 20px 0; text-shadow: 0 0 20px rgba(0, 255, 136, 0.4); }
        .vs-footer { font-size: 11px; color: rgba(255,255,255,0.4); margin-top: 40px; letter-spacing: 1px; }
    `;

    shadow.appendChild(style);
    shadow.appendChild(container);
    document.documentElement.appendChild(overlay);

    let countdown = Math.ceil(duration / 1000);
    const timerElem = container.querySelector('.vs-timer');
    const interval = setInterval(() => {
        countdown--;
        if (timerElem) timerElem.textContent = countdown + 's';
        if (countdown <= 0) {
            clearInterval(interval);
            hideOverlay();
        }
    }, 1000);

    // Store interval on element for cleanup
    overlay._vsInterval = interval;
}

function hideOverlay() {
    const overlay = document.getElementById('vision-shield-overlay');
    if (overlay) {
        if (overlay._vsInterval) clearInterval(overlay._vsInterval);
        overlay.remove();
    }
}
