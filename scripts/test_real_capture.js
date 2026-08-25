const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

// Require the built main app components or load the app
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1200,
    height: 750,
    show: true,
    frame: false,
    transparent: true,
    webPreferences: {
      preload: path.join(__dirname, '../out/preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  await win.loadFile(path.join(__dirname, '../out/renderer/index.html'));
  
  // Wait 2 seconds for xterm and renderer to initialize
  setTimeout(async () => {
    const nativeImg = await win.capturePage();
    fs.writeFileSync(path.join(__dirname, '../dist/marketing/real_app_snapshot.png'), nativeImg.toPNG());
    console.log('Real app snapshot captured successfully!');
    app.quit();
  }, 2500);
});
