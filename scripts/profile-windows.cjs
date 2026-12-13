// Run with Electron from a built checkout. Keep all generated state in the
// runner's temp directory. This entry point is not included in release builds.
const { app, ipcMain } = require('electron');
const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');

const baseline = process.argv.includes('--baseline');
const profile = mkdtempSync(join(tmpdir(), 'bitig-profile-'));
app.setPath('userData', profile);
const now = Date.now();
const history = Array.from({ length: 5000 }, (_, i) => ({
  id: 'entry-' + i, command: 'git log --oneline src/modules/' + i + '/index.ts',
  cwd: 'C:\\Projects\\bitig', timestamp: now - i * 1000, count: i % 6 + 1
}));
writeFileSync(join(profile, 'history.json'), JSON.stringify(history));

let firstPty;
let stage = 'startup';
const results = [];
function finish(error) {
  if (error) results.push(stage + ' failed. ' + error.message);
  const message = results.join(' | ');
  console.log((error ? '::error::' : '::notice::') + message.replace(/[\r\n]+/g, ' '));
  app.exit(error ? 1 : 0);
}
process.on('uncaughtException', finish);
process.on('unhandledRejection', finish);
setTimeout(() => finish(new Error('timeout')), 60000);
ipcMain.once('pty:ready', (_event, id) => { firstPty = id; });

async function profileWindow(win) {
  const contents = win.webContents;
  const run = (script) => contents.executeJavaScript(script);
  async function until(condition, label) {
    stage = label;
    for (let i = 0; i < 150; i++) {
      if (await run(condition)) return;
      await wait(75);
    }
    throw new Error('condition timed out');
  }
  async function memory(count) {
    await wait(3000);
    const metrics = app.getAppMetrics();
    const renderer = metrics.find((m) => m.pid === contents.getOSProcessId());
    const privateKiB = metrics.reduce((sum, m) => sum + m.memory.privateBytes, 0);
    results.push(count + ' tab(s), Electron private ' + Math.round(privateKiB / 1024) +
      ' MiB, renderer working set ' + Math.round(renderer.memory.workingSetSize / 1024) + ' MiB');
  }

  await until("document.querySelectorAll('.xterm').length === 1", 'first terminal');
  results.push((baseline ? 'Baseline' : 'Current') + ' first terminal DOM ' + (Date.now() - started) + ' ms');
  await memory(1);
  for (let count = 2; count <= 3; count++) {
    await run("document.querySelector('#new-tab-btn').click()");
    await until("document.querySelectorAll('.xterm').length === " + count, 'add tab');
  }
  await memory(3);
  if (!baseline) {
    await run("document.querySelector('.tab').click()");
    stage = 'PowerShell selection';
    if (!firstPty || await run("window.bitig.settings.get().then(s => s.defaultProfileId)") !== 'pwsh') {
      throw new Error('expected default PowerShell 7');
    }
    // Observe the actual first pane, including its normal xterm write callbacks.
    // Split the sentinel in the command so the input echo cannot satisfy it.
    const command = "Write-Output ('PSMAJOR-' + $PSVersionTable.PSVersion.Major) && Write-Output ('BITIG-' + 'CHAIN-OK')";
    await run("(function(id, command) {" +
      "window.output = ''; window.stopListening = window.bitig.pty.onData(event => {" +
      "if (event.id === id) window.output = (window.output + event.data).slice(-8192);" +
      "}); window.bitig.pty.write(id, command + '\\r');" +
      "})(" + JSON.stringify(firstPty) + "," + JSON.stringify(command) + ")");
    await until("window.output.includes('PSMAJOR-7') && window.output.includes('BITIG-CHAIN-OK')", 'PowerShell 7 &&');
    stage = 'remove output listener';
    await run('void window.stopListening()');
    results.push('PowerShell 7 && passed');
    await run("document.querySelector('#settings-btn').click()");
    await until("!!document.querySelector('#settings-panel:not(.hidden) .settings-search-input')", 'settings first click');
    await run("document.querySelectorAll('.settings-nav-item')[1].click()");
    await until("document.querySelector('#settings-default-profile-select')?.value === 'pwsh'", 'terminal settings');
    await run("document.querySelector('.settings-close-btn').click()");
    await until("document.activeElement.classList.contains('xterm-helper-textarea')", 'terminal focus');
    results.push('settings first click, profiles and focus passed');
    await run("document.querySelector('#settings-btn').click()");
    await until("!!document.querySelector('.settings-search-input')", 'settings reopen');
    await run("document.querySelector('.settings-nav-item:last-child').click()");
    await run("document.querySelectorAll('.tab')[2].click()");
    await until("document.querySelector('#settings-panel').classList.contains('hidden')", 'leave settings via tab');
  }

  if (!baseline) {
    const burst = "[Console]::WriteLine('x' * 524288) && Write-Output ('BITIG-' + 'DRAINED')";
    await run("(function(id, command) {" +
      "window.tail = ''; window.bytesSeen = 0; window.bitig.pty.onData(({id: source, data}) => {" +
      "if (source === id) { window.bytesSeen += data.length; window.tail = (window.tail + data).slice(-1024); }" +
      "}); window.bitig.pty.write(id, command + '\\r');" +
      "})(" + JSON.stringify(firstPty) + "," + JSON.stringify(burst) + ")");
    await until("window.bytesSeen > 524288 && window.tail.includes('BITIG-DRAINED')", 'background output');
    results.push('512 KiB background output passed');
  }
  finish();
}

app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', () => profileWindow(win).catch(finish));
});
const started = Date.now();
require(join(process.cwd(), 'out/main/index.js'));
