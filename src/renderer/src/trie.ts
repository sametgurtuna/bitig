export interface TrieCandidate {
  text: string;
  weight: number;
}

interface TrieNode {
  children: Map<string, TrieNode>;
  candidates: TrieCandidate[];
}

function createNode(): TrieNode {
  return {
    children: new Map<string, TrieNode>(),
    candidates: []
  };
}

/**
 * Hizli Prefix Tree (Trie) Veri Yapisi:
 * Komut gecmisi, proje script'leri ve yerlesik komutlari agac yapisinda tutar.
 * Her tus vurusunda 5000+ komutu lineer O(N) aramak yerine,
 * girilen oneki O(k) suresinde agactan aninda cozer.
 */
export class CommandTrie {
  private root: TrieNode = createNode();

  /**
   * Agaca yeni bir komut/aday ekler veya agirligini gunceller.
   */
  insert(text: string, weight: number): void {
    if (!text) return;
    const lower = text.toLowerCase();
    let current = this.root;

    this.updateNodeCandidates(current, text, weight);

    for (let i = 0; i < lower.length; i++) {
      const char = lower[i];
      let next = current.children.get(char);
      if (!next) {
        next = createNode();
        current.children.set(char, next);
      }
      current = next;
      this.updateNodeCandidates(current, text, weight);
    }
  }

  /**
   * Verilen onekle baslayan en yuksek puanli adaylari doner.
   * Karmaşıklık: O(k) - burada k, girilen onekin karakter uzunlugudur.
   */
  findPrefix(prefix: string, maxResults = 10): TrieCandidate[] {
    if (!prefix) return [];
    const lower = prefix.toLowerCase();
    let current = this.root;

    for (let i = 0; i < lower.length; i++) {
      const char = lower[i];
      const next = current.children.get(char);
      if (!next) return [];
      current = next;
    }

    return current.candidates.slice(0, maxResults);
  }

  /**
   * Tum agaci sifirlar.
   */
  clear(): void {
    this.root = createNode();
  }

  private updateNodeCandidates(node: TrieNode, text: string, weight: number): void {
    const existing = node.candidates.find((c) => c.text === text);
    if (existing) {
      if (weight > existing.weight) {
        existing.weight = weight;
        node.candidates.sort((a, b) => b.weight - a.weight);
      }
      return;
    }

    node.candidates.push({ text, weight });
    node.candidates.sort((a, b) => b.weight - a.weight);

    // Her dugumde yalnizca en iyi 15 adayi tutarak bellek tasarrufu sagla
    if (node.candidates.length > 15) {
      node.candidates.pop();
    }
  }
}
