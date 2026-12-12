import { createEmptyCard } from 'ts-fsrs';
import {
  CardProgress,
  DailyStats,
  DEFAULT_USER_SETTINGS,
  Subject,
  UserSettings,
} from '../types/card';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings: UserSettings;
  progressMap: Record<string, CardProgress>;
  dailyStatsMap: Record<string, DailyStats>;
}

export interface BackupPreviewInfo {
  recordCount: number;
  noteOrPatchCount: number;
  dailyStatsCount: number;
  exportedAt: string;
}

export interface StorageAdapter {
  init(): Promise<void>;
  getAllProgress(): Promise<Record<string, CardProgress>>;
  saveProgress(progress: CardProgress): Promise<void>;
  saveBatchProgress(list: CardProgress[]): Promise<void>;
  getSettings(): Promise<UserSettings>;
  saveSettings(settings: UserSettings): Promise<void>;
  getDailyStats(date: string): Promise<DailyStats>;
  saveDailyStats(stats: DailyStats): Promise<void>;
  getAllDailyStats(): Promise<Record<string, DailyStats>>;
  exportFullBackup(): Promise<string>;
  importFullBackup(jsonStr: string): Promise<{ importedCards: number; updatedAt: string }>;
  resetProgress(scope: 'ALL' | Subject): Promise<void>;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createEmptyDailyStats(date: string): DailyStats {
  return {
    date,
    newCompletedIds: [],
    reviewedIds: [],
    ratingCounts: { again: 0, hard: 0, good: 0 },
  };
}

export function createInitialProgress(cardId: string): CardProgress {
  return {
    cardId,
    fsrsCard: createEmptyCard() as unknown as Record<string, any>,
    isNewLearned: false,
    sessionHits: 0,
    suspended: false,
    starred: false,
    note: '',
  };
}

export function inspectBackupPayload(jsonStr: string): {
  payload: BackupPayload;
  preview: BackupPreviewInfo;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效');
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.version !== 'number' || obj.version < 1) {
    throw new Error('缺少或不支持的备份版本号');
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    throw new Error('备份缺少设置数据 (settings)');
  }
  if (!obj.progressMap || typeof obj.progressMap !== 'object' || Array.isArray(obj.progressMap)) {
    throw new Error('备份缺少卡片进度数据 (progressMap)');
  }
  if (!obj.dailyStatsMap || typeof obj.dailyStatsMap !== 'object' || Array.isArray(obj.dailyStatsMap)) {
    throw new Error('备份缺少每日统计数据 (dailyStatsMap)');
  }

  const progressMap = obj.progressMap as Record<string, CardProgress>;
  for (const [key, item] of Object.entries(progressMap)) {
    if (!item || typeof item !== 'object' || typeof item.cardId !== 'string' || item.cardId !== key) {
      throw new Error(`进度记录 "${key}" 格式校验失败`);
    }
    if (typeof item.isNewLearned !== 'boolean' || typeof item.sessionHits !== 'number') {
      throw new Error(`进度记录 "${key}" 缺少必要状态字段`);
    }
  }

  const rawSettings = obj.settings as Partial<UserSettings>;
  const settings: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    ...rawSettings,
  };

  const dailyStatsMap = obj.dailyStatsMap as Record<string, DailyStats>;
  const progressValues = Object.values(progressMap);
  const noteOrPatchCount = progressValues.filter(
    (p) => (p.note && p.note.trim().length > 0) || Boolean(p.customPatch && Object.keys(p.customPatch).length > 0),
  ).length;

  return {
    payload: {
      version: obj.version,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      settings,
      progressMap,
      dailyStatsMap,
    },
    preview: {
      recordCount: progressValues.length,
      noteOrPatchCount,
      dailyStatsCount: Object.keys(dailyStatsMap).length,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    },
  };
}

const DB_NAME = 'kaoyan408_flash_db';
const DB_VERSION = 1;
const STORE_PROGRESS = 'progress';
const STORE_SETTINGS = 'settings';
const STORE_DAILY_STATS = 'dailyStats';
const SETTINGS_KEY = 'user_settings';

export class IndexedDBStorageAdapter implements StorageAdapter {
  private db: IDBDatabase | null = null;
  private subjectResolver: (cardId: string) => Subject | undefined;

  constructor(subjectResolver: (cardId: string) => Subject | undefined = () => undefined) {
    this.subjectResolver = subjectResolver;
  }

  async init(): Promise<void> {
    if (this.db) return;
    if (typeof indexedDB === 'undefined') {
      throw new Error('当前环境不支持 IndexedDB');
    }

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: 'cardId' });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS);
        }
        if (!db.objectStoreNames.contains(STORE_DAILY_STATS)) {
          db.createObjectStore(STORE_DAILY_STATS, { keyPath: 'date' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('无法打开 IndexedDB'));
    });
  }

  private async ensureDb(): Promise<IDBDatabase> {
    if (!this.db) {
      await this.init();
    }
    return this.db!;
  }

  async getAllProgress(): Promise<Record<string, CardProgress>> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readonly');
      const store = tx.objectStore(STORE_PROGRESS);
      const req = store.getAll();
      req.onsuccess = () => {
        const map: Record<string, CardProgress> = {};
        for (const item of req.result as CardProgress[]) {
          map[item.cardId] = item;
        }
        resolve(map);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveProgress(progress: CardProgress): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readwrite');
      tx.objectStore(STORE_PROGRESS).put(progress);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async saveBatchProgress(list: CardProgress[]): Promise<void> {
    if (list.length === 0) return;
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readwrite');
      const store = tx.objectStore(STORE_PROGRESS);
      for (const item of list) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getSettings(): Promise<UserSettings> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve({ ...DEFAULT_USER_SETTINGS, ...(req.result as Partial<UserSettings>) });
        } else {
          resolve({ ...DEFAULT_USER_SETTINGS });
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readwrite');
      tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getDailyStats(date: string): Promise<DailyStats> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DAILY_STATS, 'readonly');
      const req = tx.objectStore(STORE_DAILY_STATS).get(date);
      req.onsuccess = () => {
        resolve((req.result as DailyStats | undefined) ?? createEmptyDailyStats(date));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveDailyStats(stats: DailyStats): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DAILY_STATS, 'readwrite');
      tx.objectStore(STORE_DAILY_STATS).put(stats);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getAllDailyStats(): Promise<Record<string, DailyStats>> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DAILY_STATS, 'readonly');
      const req = tx.objectStore(STORE_DAILY_STATS).getAll();
      req.onsuccess = () => {
        const map: Record<string, DailyStats> = {};
        for (const item of req.result as DailyStats[]) {
          map[item.date] = item;
        }
        resolve(map);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async exportFullBackup(): Promise<string> {
    const [settings, progressMap, dailyStatsMap] = await Promise.all([
      this.getSettings(),
      this.getAllProgress(),
      this.getAllDailyStats(),
    ]);

    const nowIso = new Date().toISOString();
    const updatedSettings: UserSettings = { ...settings, lastBackupAt: nowIso };
    await this.saveSettings(updatedSettings);

    const payload: BackupPayload = {
      version: 1,
      exportedAt: nowIso,
      settings: updatedSettings,
      progressMap,
      dailyStatsMap,
    };

    return JSON.stringify(payload, null, 2);
  }

  async importFullBackup(
    jsonStr: string,
  ): Promise<{ importedCards: number; updatedAt: string }> {
    const { payload } = inspectBackupPayload(jsonStr);
    const db = await this.ensureDb();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_PROGRESS, STORE_SETTINGS, STORE_DAILY_STATS],
        'readwrite',
      );
      const pStore = tx.objectStore(STORE_PROGRESS);
      const sStore = tx.objectStore(STORE_SETTINGS);
      const dStore = tx.objectStore(STORE_DAILY_STATS);

      pStore.clear();
      dStore.clear();

      for (const item of Object.values(payload.progressMap)) {
        pStore.put(item);
      }
      for (const stat of Object.values(payload.dailyStatsMap)) {
        dStore.put(stat);
      }

      const nowIso = new Date().toISOString();
      sStore.put({ ...payload.settings, lastBackupAt: payload.exportedAt || nowIso }, SETTINGS_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return {
      importedCards: Object.keys(payload.progressMap).length,
      updatedAt: new Date().toISOString(),
    };
  }

  async resetProgress(scope: 'ALL' | Subject): Promise<void> {
    const db = await this.ensureDb();
    if (scope === 'ALL') {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_PROGRESS, STORE_DAILY_STATS], 'readwrite');
        tx.objectStore(STORE_PROGRESS).clear();
        tx.objectStore(STORE_DAILY_STATS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    }

    const allProgress = await this.getAllProgress();
    const toDelete: string[] = [];
    for (const cardId of Object.keys(allProgress)) {
      if (this.subjectResolver(cardId) === scope) {
        toDelete.push(cardId);
      }
    }

    if (toDelete.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROGRESS, 'readwrite');
      const store = tx.objectStore(STORE_PROGRESS);
      for (const id of toDelete) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
