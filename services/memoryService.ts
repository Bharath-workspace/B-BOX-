
import { db, auth, handleFirestoreError } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

export interface UserMemory {
  facts: string[];
  preferences: string[];
  lastUpdated: number;
}

const SETTINGS_KEY = 'bbox_memory_enabled';

export class MemoryService {
  private static instance: MemoryService;
  private memory: UserMemory = { facts: [], preferences: [], lastUpdated: 0 };
  private isEnabled: boolean = true;
  private userId: string | null = null;

  private constructor() {
    let enabled: string | null = null;
    try {
      if (typeof localStorage !== 'undefined') {
        enabled = localStorage.getItem(SETTINGS_KEY);
      }
    } catch (e) {}
    this.isEnabled = enabled !== 'false';
    
    auth.onAuthStateChanged((user) => {
      this.userId = user?.uid || null;
      if (user) {
        this.loadFromFirebase(user.uid);
      } else {
        this.memory = { facts: [], preferences: [], lastUpdated: 0 };
      }
    });
  }

  public static getInstance(): MemoryService {
    if (!MemoryService.instance) {
      MemoryService.instance = new MemoryService();
    }
    return MemoryService.instance;
  }

  private async loadFromFirebase(uid: string) {
    try {
      const memoryDoc = await getDoc(doc(db, 'users', uid, 'memory', 'context'));
      if (memoryDoc.exists()) {
        this.memory = memoryDoc.data() as UserMemory;
      }
    } catch (e) {
      // Memory load failed silently
    }
  }

  private async saveToFirebase() {
    if (!this.userId || !this.isEnabled) return;
    try {
      await setDoc(doc(db, 'users', this.userId, 'memory', 'context'), this.memory);
    } catch (e) {
      handleFirestoreError(e, 'update', `users/${this.userId}/memory/context`);
    }
  }

  public getMemory(): UserMemory {
    return this.isEnabled ? this.memory : { facts: [], preferences: [], lastUpdated: 0 };
  }

  public setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
    localStorage.setItem(SETTINGS_KEY, String(enabled));
    if (!enabled) {
      // If disabled, we might want to still keep the data but not use it
    }
  }

  public getEnabled(): boolean {
    // WITHOUT LOGIN: Smart Memory = DISABLED
    if (!this.userId) return false;
    return this.isEnabled;
  }

  public updateMemory(newFacts: string[], newPreferences: string[]) {
    if (!this.isEnabled || !this.userId) return;

    const facts = [...new Set([...this.memory.facts, ...newFacts])]
      .filter(f => f.trim().length > 5 && f.trim().length < 200)
      .slice(-20);

    const preferences = [...new Set([...this.memory.preferences, ...newPreferences])]
      .filter(p => p.trim().length > 3 && p.trim().length < 150)
      .slice(-15);

    this.memory = {
      facts,
      preferences,
      lastUpdated: Date.now()
    };

    this.saveToFirebase();
  }

  public async clearMemory() {
    this.memory = { facts: [], preferences: [], lastUpdated: 0 };
    if (this.userId) {
      await this.saveToFirebase();
    }
  }

  public getMemoryContext(): string {
    if (!this.getEnabled() || (this.memory.facts.length === 0 && this.memory.preferences.length === 0)) {
      return "";
    }

    let context = "\n[USER SMART MEMORY]\n";
    context += "This information was recalled from previous conversations to provide a personalized experience:\n";
    if (this.memory.facts.length > 0) {
      context += "- FACTS: " + this.memory.facts.join(", ") + "\n";
    }
    if (this.memory.preferences.length > 0) {
      context += "- PREFERENCES: " + this.memory.preferences.join(", ") + "\n";
    }
    context += "[END SMART MEMORY]\n";
    
    return context;
  }
}

export const memoryService = MemoryService.getInstance();
