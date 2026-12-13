import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DEFAULT_PROFILES, type ShellProfile } from '../../shared/profileTypes';

const execFileAsync = promisify(execFile);

// Resolve to an absolute path. Never search the current project directory, a
// relative PATH entry or a network share while starting the first terminal.
export function findPowerShell7(): ShellProfile | undefined {
  if (process.platform !== 'win32') return;
  const env = process.env;
  const dirs = [
    env.ProgramFiles && path.join(env.ProgramFiles, 'PowerShell', '7'),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Microsoft', 'PowerShell', '7'),
    env['ProgramFiles(x86)'] && path.join(env['ProgramFiles(x86)'], 'PowerShell', '7'),
    ...(env.PATH || '').split(path.delimiter).map((dir) => dir.trim().replace(/^"|"$/g, '')),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps')
  ];
  for (const dir of new Set(dirs)) {
    if (!dir || !/^[a-z]:[\\/]/i.test(dir)) continue;
    const command = path.join(dir, 'pwsh.exe');
    try {
      if (!fs.statSync(command, { throwIfNoEntry: false })?.isFile()) continue;
      return {
        id: 'pwsh', name: 'PowerShell 7', command, args: ['-NoLogo'],
        icon: 'powershell', color: '#7dd3fc', autoDetected: true
      };
    } catch {
      // Restricted or unavailable PATH entry.
    }
  }
  return undefined;
}

/** Keep explicit profiles and shell choices, including a later switch back to 5.1. */
export function preferPowerShell7(profiles: ShellProfile[], defaultProfileId: string) {
  const previous = profiles.find((p) => p.id === 'pwsh');
  if (previous && !previous.autoDetected) return { profiles, defaultProfileId };
  const detected = findPowerShell7();
  if (previous) {
    if (detected) {
      return {
        profiles: profiles.map((p) => p === previous ? { ...p, command: detected.command } : p),
        defaultProfileId
      };
    }
    const remaining = profiles.filter((p) => p !== previous);
    if (remaining.length === 0) remaining.push(...DEFAULT_PROFILES);
    const fallback = remaining.find((p) => p.id === 'powershell') || remaining[0];
    return { profiles: remaining, defaultProfileId: defaultProfileId === 'pwsh' ? fallback.id : defaultProfileId };
  }

  if (!detected || profiles.some((p) => /^pwsh(\.exe)?$/i.test(path.basename(p.command)))) {
    return { profiles, defaultProfileId };
  }
  const current = profiles.find((p) => p.id === defaultProfileId);
  const upgrade = current?.id === 'powershell' && current.command.toLowerCase() === 'powershell.exe'
    && !current.args?.length && !current.startingDirectory;
  return {
    profiles: upgrade ? [detected, ...profiles] : [...profiles, detected],
    defaultProfileId: upgrade ? detected.id : defaultProfileId
  };
}

/** Optional discovery only runs on request, since listing WSL distributions can take seconds. */
export async function discoverProfiles(): Promise<ShellProfile[]> {
  const profiles: ShellProfile[] = [...DEFAULT_PROFILES];

  // Git Bash
  const gitBashPath = findExecutableInPaths([
    process.env['ProgramFiles'] ? path.join(process.env['ProgramFiles'], 'Git', 'bin', 'bash.exe') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe') : '',
    process.env['LOCALAPPDATA'] ? path.join(process.env['LOCALAPPDATA'], 'Programs', 'Git', 'bin', 'bash.exe') : ''
  ]);
  if (gitBashPath) {
    profiles.push({
      id: 'git-bash',
      name: 'Git Bash',
      command: gitBashPath,
      args: ['--login', '-i'],
      icon: 'bash',
      color: '#f97316'
    });
  }

  // WSL Dağıtımları
  try {
    const wsl = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe');
    const { stdout } = await execFileAsync(wsl, ['-l', '-q'], {
      timeout: 3000, windowsHide: true, encoding: 'utf16le'
    });
    // wsl -l -q cikisi UTF-16LE null baytlar icerebilir, temizliyoruz
    const cleaned = stdout.replace(/\0/g, '').trim();
    if (cleaned) {
      const distros = cleaned.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (const distro of distros) {
        // docker-desktop vb. sistem yardimci dagitimlarini atla
        if (distro.startsWith('docker-desktop')) continue;
        profiles.push({
          id: `wsl-${distro.toLowerCase()}`,
          name: `WSL: ${distro}`,
          command: 'wsl.exe',
          args: ['-d', distro],
          icon: 'linux',
          color: '#fb923c'
        });
      }
    }
  } catch {
    // WSL kurulu degilse ya da sorgu basarisiz olduysa sessizce devam et
  }

  return profiles;
}

function findExecutableInPaths(paths: string[]): string | null {
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}
