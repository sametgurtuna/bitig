const { spawn } = require('child_process');
const electron = require('electron');
const path = require('path');

console.log('🚀 Launching real Bitig application in recording mode...');

const proc = spawn(electron, [path.join(__dirname, '../out/main/index.js')], {
  env: {
    ...process.env,
    BITIG_RECORD_REAL: '1'
  },
  stdio: 'inherit'
});

proc.on('close', (code) => {
  console.log('✅ Real Bitig recording process finished with exit code:', code);
});
