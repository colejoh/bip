import { app, ipcMain, Notification, shell, nativeImage } from 'electron';
import { menubar } from 'menubar';
import * as cron from 'node-cron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import started from 'electron-squirrel-startup';

if (started) {
  app.quit();
}

// --- Paths ---
const logFilePath = path.join(os.homedir(), 'work-log.txt');
const settingsDir = path.join(app.getPath('userData'));
const settingsPath = path.join(settingsDir, 'settings.json');

// --- Settings ---
function loadSettings(): { intervalMinutes: number } {
  try {
    const data = fs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(data);
    if (typeof parsed.intervalMinutes === 'number' && parsed.intervalMinutes >= 5 && parsed.intervalMinutes <= 480) {
      return parsed;
    }
  } catch {
    // file doesn't exist or invalid
  }
  return { intervalMinutes: 60 };
}

function saveSettings(settings: { intervalMinutes: number }) {
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
}

let settings = loadSettings();

// --- Logging ---
function formatTimestamp(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d} ${h}:${mi}`;
}

function appendToLog(text: string) {
  const timestamp = formatTimestamp(new Date());
  const line = `[${timestamp}] ${text}\n`;
  fs.appendFileSync(logFilePath, line);
  return { timestamp, text };
}

function getEntries(): { timestamp: string; text: string }[] {
  try {
    const content = fs.readFileSync(logFilePath, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    const last20 = lines.slice(-20);
    return last20.map((line) => {
      const match = line.match(/^\[(.+?)\]\s+(.*)$/);
      if (match) {
        return { timestamp: match[1], text: match[2] };
      }
      return { timestamp: '', text: line };
    }).reverse();
  } catch {
    return [];
  }
}

// --- Notification ---
let nextFireAt: Date = new Date();
let mb: ReturnType<typeof menubar>;

function showNotification() {
  const notif = new Notification({
    title: 'Check-in',
    body: 'What are you working on?',
    hasReply: true,
    replyPlaceholder: 'Type and hit return...',
  });

  notif.on('reply', (_event, reply) => {
    if (reply.trim()) {
      const entry = appendToLog(reply.trim());
      mb?.window?.webContents.send('new-entry', entry);
    }
  });

  notif.show();
}

// --- Cron scheduling ---
let cronTask: cron.ScheduledTask | null = null;

function scheduleCheckin() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }

  const minutes = settings.intervalMinutes;
  // Use cron expression: run every N minutes
  const expr = `*/${minutes} * * * *`;
  nextFireAt = new Date(Date.now() + minutes * 60_000);

  cronTask = cron.schedule(expr, () => {
    showNotification();
    nextFireAt = new Date(Date.now() + minutes * 60_000);
  });
}

// --- Tray icon ---
// 22x22 template icon (black circle on transparent)
const iconBase64 = 'iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADEtGw7AAAAUklEQVR4nGNgGAWjgBwQCcQHgPg7FB+AilEEeoD4Pw7cQ66hkXgMhWGyXH6ACIMPkGPwdyIM/j6oDD5AhMEHyDGYZpEHAjRJbjBAkwwyCkYiAACpGU51dkfU+wAAAABJRU5ErkJggg==';

function createTrayIcon() {
  const icon = nativeImage.createFromDataURL(`data:image/png;base64,${iconBase64}`);
  icon.setTemplateImage(true);
  return icon;
}

// --- App bootstrap ---
app.dock?.hide();

app.on('ready', () => {
  const icon = createTrayIcon();

  mb = menubar({
    icon,
    preloadWindow: true,
    browserWindow: {
      width: 320,
      height: 480,
      frame: false,
      resizable: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
      },
    },
    index: MAIN_WINDOW_VITE_DEV_SERVER_URL || `file://${path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)}`,
  });

  mb.on('ready', () => {
    scheduleCheckin();
  });

  // --- IPC handlers ---
  ipcMain.on('set-interval', (_event, minutes: number) => {
    if (typeof minutes === 'number' && minutes >= 5 && minutes <= 480) {
      settings.intervalMinutes = minutes;
      saveSettings(settings);
      scheduleCheckin();
    }
  });

  ipcMain.on('open-log', () => {
    shell.openPath(logFilePath);
  });

  ipcMain.handle('get-status', () => {
    return {
      nextFireAt: nextFireAt.toISOString(),
      intervalMinutes: settings.intervalMinutes,
    };
  });

  ipcMain.handle('get-entries', () => {
    return getEntries();
  });

  ipcMain.on('test-notification', () => {
    showNotification();
  });
});

app.on('window-all-closed', () => {
  // Keep app running — it's a menu bar app
});
