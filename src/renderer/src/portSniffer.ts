import type { DiscoveredPort } from '../../shared/cockpitTypes';

type PortListener = (ports: DiscoveredPort[], tabId: string) => void;
const PORT_HINT_REGEX = /port|local|127\.0|network|listening|server running on|started on/i;

/**
 * Canli Port Dinleyicisi (Live Port Sniffer):
 * PTY cikti akisindan `localhost:3000`, `5173`, `8080` vb. dinleyen sunucu portlarini
 * otomatik yakalar ve sekme basliginda/kokpitte canli rozet olarak sunar.
 */
export class PortSniffer {
  private readonly portsByTab = new Map<string, Map<number, DiscoveredPort>>();
  private readonly listeners = new Set<PortListener>();

  // Port yakalama desenleri
  private readonly portRegexes: RegExp[] = [
    // localhost:3000, 127.0.0.1:8080, 0.0.0.0:5173 gibi direkt URL eslesimleri
    /(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0):([0-9]{2,5})/gi,
    // "listening on port 3000", "started on port 8080" — "port" kelimesi zorunlu
    /(?:listening on|server running on|app running at|started on)\s+port\s*:?\s*([0-9]{2,5})/gi,
    // Vite / webpack / next: "Local: http://localhost:5173"
    /(?:Local|Network):\s*https?:\/\/(?:localhost|127\.0\.0\.1|[\d.]+):([0-9]{2,5})/gi
  ];

  onPortsChanged(listener: PortListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getPortsForTab(tabId: string): DiscoveredPort[] {
    const map = this.portsByTab.get(tabId);
    if (!map) return [];
    return Array.from(map.values()).sort((a, b) => a.port - b.port);
  }

  // PTY chunk'lari parcali gelebilir; her leaf icin son N karakteri tampon olarak tutariz.
  private readonly leafBuffers = new Map<string, string>();
  private readonly BUFFER_SIZE = 512;

  // Optimize edilmis tek gecisli ANSI/VT100 escape sequence temizleyici
  private readonly ansiRegex =
    // eslint-disable-next-line no-control-regex
    /\x1b(?:\[[0-9;?]*[A-Za-z]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[PX^_][^\x1b]*\x1b\\|[^[\]])/g;

  private stripAnsi(text: string): string {
    return text.replace(this.ansiRegex, '');
  }

  processOutput(tabId: string, leafId: string, text: string): void {
    const prev = this.leafBuffers.get(leafId) ?? '';
    const combined = (prev + text.slice(-this.BUFFER_SIZE)).slice(-this.BUFFER_SIZE);
    this.leafBuffers.set(leafId, combined);

    // PTY ciktisi her karede gelebilir. Eski prompt metnindeki ':' yuzunden
    // her parcada 512 karakteri yeniden taramamak icin once yalniz yeni cikti
    // ve olasi eslesmenin sinirdan devam ettigi kisa kuyrugu kontrol et.
    const recent = prev.slice(-32);
    const tail = text.slice(-this.BUFFER_SIZE);
    const hasHint =
      tail.includes(':') ||
      PORT_HINT_REGEX.test(tail) ||
      PORT_HINT_REGEX.test(recent) ||
      recent.includes(':');
    if (!hasHint) {
      return;
    }

    let changed = false;
    if (!this.portsByTab.has(tabId)) {
      this.portsByTab.set(tabId, new Map());
    }
    const map = this.portsByTab.get(tabId)!;

    // ANSI kodlarini temizle, sonra tarama yap
    const clean = this.stripAnsi(combined);

    for (const regex of this.portRegexes) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(clean)) !== null) {
        const portNum = parseInt(match[1], 10);
        if (this.isValidPort(portNum) && !map.has(portNum)) {
          map.set(portNum, {
            port: portNum,
            url: `http://localhost:${portNum}`,
            tabId,
            leafId,
            detectedAt: Date.now()
          });
          changed = true;
        }
      }
    }

    if (changed) {
      this.notify(tabId);
    }
  }

  clearTab(tabId: string): void {
    if (this.portsByTab.has(tabId)) {
      this.portsByTab.delete(tabId);
      this.notify(tabId);
    }
  }

  clearLeaf(leafId: string): void {
    this.leafBuffers.delete(leafId);
  }

  private isValidPort(port: number): boolean {
    return Number.isInteger(port) && port >= 80 && port <= 65535 && port !== 443;
  }

  private notify(tabId: string): void {
    const ports = this.getPortsForTab(tabId);
    this.listeners.forEach((listener) => listener(ports, tabId));
  }
}
