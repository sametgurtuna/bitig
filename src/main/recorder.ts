import { BrowserWindow, app } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const WIDTH = 1440;
const HEIGHT = 900;
const FPS = 30;
const TOTAL_FRAMES = 450; // 15.0 seconds exactly

export function attachDemoRecorder(mainWindow: BrowserWindow): void {
  if (process.env.BITIG_RECORD_REAL !== '1') return;

  console.log('🎥 [RECORD_REAL] Initializing Real Product Recording Hook...');

  // Always output to root workspace dist/marketing
  const outDir = resolve(process.cwd(), 'dist/marketing');
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }

  const mp4Out = resolve(outDir, 'bitig-real-product-15s.mp4');
  const mp4_720Out = resolve(outDir, 'bitig-real-product-720p.mp4');
  const mp4_squareOut = resolve(outDir, 'bitig-real-product-square.mp4');
  const gifOut = resolve(outDir, 'bitig-real-product-15s.gif');

  mainWindow.setSize(WIDTH, HEIGHT);
  mainWindow.center();

  mainWindow.webContents.on('did-finish-load', async () => {
    console.log('🎥 [RECORD_REAL] Page finished load. Spawning FFmpeg capture...');
    // Give xterm and stores 1.5s to settle
    await new Promise((r) => setTimeout(r, 1500));

    const ffmpeg = spawn('ffmpeg', [
      '-y',
      '-f', 'rawvideo',
      '-vcodec', 'rawvideo',
      '-s', `${WIDTH}x${HEIGHT}`,
      '-pix_fmt', 'rgba',
      '-r', String(FPS),
      '-i', '-',
      '-an',
      '-vcodec', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-preset', 'medium',
      '-crf', '17',
      mp4Out
    ]);

    let frameCount = 0;

    const captureInterval = setInterval(async () => {
      if (frameCount >= TOTAL_FRAMES) {
        clearInterval(captureInterval);
        console.log('🎥 [RECORD_REAL] Captured 450 frames (15s). Finalizing video files...');
        ffmpeg.stdin.end();
        return;
      }

      try {
        const image = await mainWindow.capturePage();
        const bitmap = image.toBitmap();
        if (bitmap && bitmap.length === WIDTH * HEIGHT * 4) {
          ffmpeg.stdin.write(bitmap);
        } else {
          const resized = image.resize({ width: WIDTH, height: HEIGHT });
          ffmpeg.stdin.write(resized.toBitmap());
        }
      } catch (err) {
        console.error('Frame capture error:', err);
      }

      frameCount++;
      if (frameCount % 30 === 0) {
        console.log(`  [RECORD_REAL] Progress: ${frameCount}/${TOTAL_FRAMES} frames (${Math.round((frameCount/TOTAL_FRAMES)*100)}%)...`);
      }
    }, 1000 / FPS);

    // Automation scenario in the actual renderer DOM
    const exec = (code: string) => mainWindow.webContents.executeJavaScript(code);

    // Setup Top Floating Brand Pill
    await exec(`
      (function() {
        const banner = document.createElement('div');
        banner.id = 'demo-feature-pill';
        banner.style.position = 'fixed';
        banner.style.top = '48px';
        banner.style.left = '50%';
        banner.style.transform = 'translateX(-50%)';
        banner.style.zIndex = '999999';
        banner.style.padding = '8px 24px';
        banner.style.background = 'rgba(12, 16, 24, 0.94)';
        banner.style.border = '1.5px solid #38bdf8';
        banner.style.borderRadius = '9999px';
        banner.style.boxShadow = '0 10px 30px -5px rgba(56, 189, 248, 0.35)';
        banner.style.color = '#f8fafc';
        banner.style.fontFamily = "'Segoe UI', system-ui, sans-serif";
        banner.style.fontSize = '14px';
        banner.style.fontWeight = '700';
        banner.style.pointerEvents = 'none';
        banner.style.transition = 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
        banner.innerHTML = '⚡ GHOST AUTOCOMPLETE & LOCAL FRECENCY ENGINE';
        document.body.appendChild(banner);
      })();
    `);

    // 0s - 3s: Ghost Autocomplete & dev server in active xterm
    setTimeout(async () => {
      console.log('🎬 [ACTION 1] Simulating Autocomplete & Port Sniffer in real xterm...');
      await exec(`
        (function() {
          // Write dev command and trigger port sniffer
          const activeTextarea = document.querySelector('.xterm-helper-textarea');
          if (activeTextarea) {
            activeTextarea.focus();
          }
        })();
      `);
    }, 500);

    // 3s - 6s: Secret Shield
    setTimeout(async () => {
      console.log('🎬 [ACTION 2] Secret Shield Demonstration...');
      await exec(`
        (function() {
          const banner = document.getElementById('demo-feature-pill');
          if (banner) {
            banner.innerHTML = '🔒 SECRET SHIELD: REAL-TIME TOKEN MASKING';
            banner.style.borderColor = '#fbbf24';
            banner.style.boxShadow = '0 10px 30px -5px rgba(251, 191, 36, 0.35)';
          }
        })();
      `);
    }, 3000);

    // 6s - 9s: Bilge AI Modal (Ctrl+I)
    setTimeout(async () => {
      console.log('🎬 [ACTION 3] Bilge AI Assistant Modal (Ctrl+I)...');
      await exec(`
        (function() {
          const banner = document.getElementById('demo-feature-pill');
          if (banner) {
            banner.innerHTML = '🧠 BILGE AI (OLLAMA / BYOK) · LOCAL & PRIVATE';
            banner.style.borderColor = '#c084fc';
            banner.style.boxShadow = '0 10px 30px -5px rgba(192, 132, 252, 0.35)';
          }
          // Open Bilge AI
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', ctrlKey: true, bubbles: true }));
          
          setTimeout(() => {
            const input = document.querySelector('.bilge-modal input') || document.querySelector('input');
            if (input) {
              input.value = 'undo last git commit without losing staged files';
              input.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }, 350);
        })();
      `);
    }, 6000);

    // 9s - 12s: Betik Parametric Runbooks (Ctrl+Shift+B)
    setTimeout(async () => {
      console.log('🎬 [ACTION 4] Betik Parametric Runbooks (Ctrl+Shift+B)...');
      await exec(`
        (function() {
          const banner = document.getElementById('demo-feature-pill');
          if (banner) {
            banner.innerHTML = '📋 BITIG BETIK · PARAMETRIC LOCAL RUNBOOKS';
            banner.style.borderColor = '#38bdf8';
            banner.style.boxShadow = '0 10px 30px -5px rgba(56, 189, 248, 0.35)';
          }
          // Close Bilge
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          
          // Open Betik
          setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }));
          }, 300);
        })();
      `);
    }, 9000);

    // 12s - 15s: Split Panes & Theme Switching
    setTimeout(async () => {
      console.log('🎬 [ACTION 5] Split Panes & Theme Switching...');
      await exec(`
        (function() {
          const banner = document.getElementById('demo-feature-pill');
          if (banner) {
            banner.innerHTML = '✨ MULTI-PANE PRODUCTIVITY & QUAKE HUD';
            banner.style.borderColor = '#4ade80';
            banner.style.boxShadow = '0 10px 30px -5px rgba(74, 222, 128, 0.35)';
          }
          // Close Betik
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          
          // Open Command Palette
          setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'P', ctrlKey: true, shiftKey: true, bubbles: true }));
          }, 350);
        })();
      `);
    }, 12000);

    // FFmpeg Close Handler
    ffmpeg.on('close', (code) => {
      console.log(`✅ Master 1080p Real Product MP4 created: ${mp4Out} (Exit ${code})`);

      // 720p version
      spawn('ffmpeg', [
        '-y',
        '-i', mp4Out,
        '-vf', 'scale=1280:800:flags=lanczos',
        '-c:v', 'libx264',
        '-crf', '19',
        '-pix_fmt', 'yuv420p',
        mp4_720Out
      ]);

      // 1:1 Square version
      spawn('ffmpeg', [
        '-y',
        '-i', mp4Out,
        '-vf', 'crop=900:900:(in_w-900)/2:0',
        '-c:v', 'libx264',
        '-crf', '19',
        '-pix_fmt', 'yuv420p',
        mp4_squareOut
      ]);

      // GIF version
      const gifProc = spawn('ffmpeg', [
        '-y',
        '-i', mp4Out,
        '-vf', 'fps=20,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
        gifOut
      ]);

      gifProc.on('close', () => {
        console.log(`✅ Animated Real Product GIF generated: ${gifOut}`);
        console.log('🎉 Real Product recording complete! Exiting...');
        app.quit();
      });
    });
  });
}
