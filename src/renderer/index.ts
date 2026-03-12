import './index.css';

declare global {
  interface Window {
    api: {
      setInterval: (minutes: number) => void;
      openLog: () => void;
      testNotification: () => void;
      getStatus: () => Promise<{ nextFireAt: string; intervalMinutes: number }>;
      getEntries: () => Promise<{ timestamp: string; text: string }[]>;
      onNewEntry: (callback: (entry: { timestamp: string; text: string }) => void) => void;
    };
  }
}

const minutesInput = document.getElementById('minutes') as HTMLInputElement;
const saveBtn = document.getElementById('save-btn') as HTMLButtonElement;
const testBtn = document.getElementById('test-btn') as HTMLButtonElement;
const openLogBtn = document.getElementById('open-log-btn') as HTMLButtonElement;
const statusLine = document.getElementById('status') as HTMLElement;
const entriesList = document.getElementById('entries') as HTMLElement;

// --- Load initial state ---
async function loadStatus() {
  const status = await window.api.getStatus();
  minutesInput.value = String(status.intervalMinutes);
  updateCountdown(status.nextFireAt);
}

async function loadEntries() {
  const entries = await window.api.getEntries();
  renderEntries(entries);
}

function renderEntries(entries: { timestamp: string; text: string }[]) {
  entriesList.innerHTML = '';
  for (const entry of entries) {
    appendEntryElement(entry);
  }
}

function appendEntryElement(entry: { timestamp: string; text: string }, prepend = false) {
  const div = document.createElement('div');
  div.className = 'entry';
  const ts = document.createElement('span');
  ts.className = 'entry-time';
  ts.textContent = entry.timestamp;
  const text = document.createElement('span');
  text.className = 'entry-text';
  text.textContent = entry.text;
  div.appendChild(ts);
  div.appendChild(text);
  if (prepend) {
    entriesList.prepend(div);
  } else {
    entriesList.appendChild(div);
  }
}

// --- Countdown ---
let countdownTarget = '';

function updateCountdown(nextFireAt?: string) {
  if (nextFireAt) countdownTarget = nextFireAt;
  if (!countdownTarget) return;

  const now = Date.now();
  const target = new Date(countdownTarget).getTime();
  const diffMs = Math.max(0, target - now);
  const diffMin = Math.ceil(diffMs / 60_000);

  if (diffMin <= 1) {
    statusLine.textContent = 'Next check-in in less than a minute';
  } else {
    statusLine.textContent = `Next check-in in ${diffMin} minutes`;
  }
}

// --- Events ---
saveBtn.addEventListener('click', async () => {
  const val = parseInt(minutesInput.value, 10);
  if (val >= 5 && val <= 480) {
    window.api.setInterval(val);
    saveBtn.textContent = 'Saved!';
    setTimeout(() => {
      saveBtn.textContent = 'Save';
    }, 1500);
    // Refresh status after a beat
    setTimeout(async () => {
      const status = await window.api.getStatus();
      updateCountdown(status.nextFireAt);
    }, 200);
  }
});

testBtn.addEventListener('click', () => {
  window.api.testNotification();
});

openLogBtn.addEventListener('click', () => {
  window.api.openLog();
});

window.api.onNewEntry((entry) => {
  appendEntryElement(entry, true);
});

// Refresh on focus
window.addEventListener('focus', () => {
  loadStatus();
  loadEntries();
});

// Countdown ticker
setInterval(updateCountdown, 60_000);

// Init
loadStatus();
loadEntries();
