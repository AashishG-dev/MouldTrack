const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { startServer } = require('./server.js');
const { rankLanIps } = require('./lanips.js');
const { readSettingsFile, writeSettingsFile } = require('./settings-store.js');

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'app-settings.json');
const SERVER_DATA_DIR = () => path.join(app.getPath('userData'), 'server-data');
const SERVER_PORT = 4310;

function readSettings() {
  return readSettingsFile(SETTINGS_FILE());
}
function writeSettings(s) {
  return writeSettingsFile(SETTINGS_FILE(), s);
}

// Only one MouldTrack window per PC: a second launch (desktop shortcut,
// Start menu, auto-start + manual click) brings the existing window forward
// instead of starting a second copy that would clash on the server port.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit();
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

// While this PC is the server, keep it awake so team sync does not drop
// when Windows would otherwise sleep. The screen may still go dark;
// the blocker is released when the server stops or the app quits.
let powerBlockerId = null;
function keepServerPcAwake(on) {
  try {
    if (on && powerBlockerId === null) powerBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    if (!on && powerBlockerId !== null) { powerSaveBlocker.stop(powerBlockerId); powerBlockerId = null; }
  } catch (e) { console.error('power blocker failed', e); }
}

let serverHandle = null;
async function startLocalServer() {
  if (serverHandle) return { running: true, port: SERVER_PORT };
  try {
    serverHandle = await startServer({ port: SERVER_PORT, dataDir: SERVER_DATA_DIR() });
  } catch (e) {
    console.error('Local server failed to start:', e);
    const inUse = e && e.code === 'EADDRINUSE';
    return {
      running: false, port: SERVER_PORT,
      error: inUse
        ? 'Port ' + SERVER_PORT + ' is already in use — another MouldTrack server may already be running on this PC.'
        : String((e && e.message) || e)
    };
  }
  keepServerPcAwake(true);
  return { running: true, port: SERVER_PORT };
}
function stopLocalServer() {
  if (serverHandle) { serverHandle.server.close(); serverHandle = null; }
  keepServerPcAwake(false);
  return { running: false, port: SERVER_PORT };
}
function lanIps() {
  // Factory-LAN address first; Tailscale/virtual adapters ranked last
  // (see lanips.js) so Settings can point factory PCs at the right one.
  return rankLanIps(os.networkInterfaces());
}

let mainWindow = null;
let tray = null;
let quitting = false;
function createTray() {
  if (tray) return;
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
    tray = new Tray(icon.resize({ width: 16, height: 16 }));
    tray.setToolTip('MouldTrack — Max Solid (server running in background)');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open MouldTrack', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
      { label: 'Server status: running on port ' + SERVER_PORT, enabled: false },
      { type: 'separator' },
      { label: 'Quit MouldTrack (stops server)', click: () => { quitting = true; app.quit(); } }
    ]));
    tray.on('click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
  } catch (e) { console.error('tray failed', e); }
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1100, minHeight: 700,
    title: 'MouldTrack — Mould Manufacturing Management',
    backgroundColor: '#eef1f6', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('close', (e) => {
    const s = readSettings();
    if (!quitting && s.mode === 'server' && s.minimizeToTray !== false && process.env.MOULDTRACK_SMOKE !== '1') {
      e.preventDefault();
      mainWindow.hide();
      createTray();
    }
  });

  if (process.env.MOULDTRACK_SMOKE === '1') {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await new Promise(r => setTimeout(r, 3500));
        const checks = await mainWindow.webContents.executeJavaScript(`(function(){
          const out = {};
          out.title = document.title;
          out.sidebar = !!document.querySelector('.sidebar');
          out.kpiCards = document.querySelectorAll('.kpi-card').length;
          out.mouldRows = document.querySelectorAll('[data-mould-row]').length;
          out.hasBell = !!document.querySelector('#bellBtn');
          out.syncText = (document.querySelector('#syncStatus')||{}).textContent || '';
          out.userText = (document.querySelector('#userLabel')||{}).textContent || '';
          const lc = document.querySelector('[data-nav="lifecycle"]');
          if (lc) lc.click();
          return out;
        })()`);
        await new Promise(r => setTimeout(r, 900));
        const lcChecks = await mainWindow.webContents.executeJavaScript(`(function(){
          return {
            stageRows: document.querySelectorAll('[data-stage-row]').length,
            hasQR: !!document.querySelector('#qrCanvas'),
            hasApproval: document.body.innerText.includes('Approval Checkpoint')
          };
        })()`);
        const img = await mainWindow.webContents.capturePage();
        const shotPath = process.env.MOULDTRACK_SMOKE_SHOT || path.join(app.getPath('temp'), 'mouldtrack-smoke.png');
        fs.writeFileSync(shotPath, img.toPNG());
        console.log('SMOKE_OK checks=' + JSON.stringify(checks) + ' lifecycle=' + JSON.stringify(lcChecks) + ' shot=' + shotPath);
      } catch (e) {
        console.error('SMOKE_FAIL', e);
        process.exitCode = 1;
      } finally { app.quit(); }
    });
  }
}

ipcMain.handle('settings:get', () => readSettings());
ipcMain.handle('settings:set', (_e, s) => {
  const ok = writeSettings(s);
  try {
    app.setLoginItemSettings({ openAtLogin: !!s.autoStart, path: process.execPath });
  } catch (e) { console.error('login item failed', e); }
  return ok;
});
ipcMain.handle('server:start', async () => startLocalServer());
ipcMain.handle('server:stop', () => stopLocalServer());
ipcMain.handle('server:status', () => ({
  running: !!serverHandle, port: SERVER_PORT, lanIps: lanIps(),
  rev: serverHandle ? serverHandle.store.getDoc().rev : null
}));
ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('export:pdf', async () => {
  if (!mainWindow) return { ok: false, error: 'No window' };
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export PDF', defaultPath: 'MouldTrack-JobCard.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true, landscape: true, pageSize: 'A4',
    margins: { marginType: 'printableArea' }
  });
  fs.writeFileSync(filePath, pdf);
  return { ok: true, filePath };
});
ipcMain.handle('print:current', async () => {
  if (!mainWindow) return { ok: false };
  await mainWindow.webContents.print({ printBackground: true, landscape: true });
  return { ok: true };
});

if (gotSingleInstanceLock) app.whenReady().then(async () => {
  const settings = readSettings();
  if (process.env.MOULDTRACK_SMOKE === '1') {
    writeSettings(Object.assign({}, settings, {
      mode: 'server', serverUrl: 'http://localhost:' + SERVER_PORT,
      smokeLogin: { userId: 'owner-1', pin: '1001' }
    }));
    await startLocalServer();
  } else if (settings.mode === 'server') {
    try { await startLocalServer(); } catch (e) { console.error('Local server failed to start:', e); }
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
