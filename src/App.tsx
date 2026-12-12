import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  FolderTree,
  Home,
  Settings as SettingsIcon,
} from 'lucide-react';
import rawMockCards from './data/mockCards.json';
import {
  Card,
  CardPatch,
  CardProgress,
  CramConfig,
  DailyStats,
  DEFAULT_USER_SETTINGS,
  DiagramItem,
  RatingValue,
  Subject,
  UserSettings,
} from './types/card';
import {
  createEmptyDailyStats,
  createInitialProgress,
  getLocalDateString,
  IndexedDBStorageAdapter,
} from './storage/StorageAdapter';
import {
  buildCramQueue,
  buildDailyQueue,
  calculateStreakDays,
  mergeCardWithPatch,
  rateCardInSession,
} from './engine/studyEngine';
import { DashboardTab } from './components/DashboardTab';
import { DirectoryTab } from './components/DirectoryTab';
import { StatsTab } from './components/StatsTab';
import { SettingsTab } from './components/SettingsTab';
import { StudyView } from './components/StudyView';
import { LightboxModal } from './components/LightboxModal';
import { QuickEditModal } from './components/QuickEditModal';
import { CardPreviewModal } from './components/CardPreviewModal';

const CARDS = rawMockCards as Card[];
const CARDS_BY_ID: Record<string, Card> = Object.fromEntries(
  CARDS.map((c) => [c.id, c]),
);

const storage = new IndexedDBStorageAdapter(
  (cardId) => CARDS_BY_ID[cardId]?.subject,
);

type TabKey = 'home' | 'directory' | 'stats' | 'settings';

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [progressMap, setProgressMap] = useState<Record<string, CardProgress>>({});
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [allDailyStats, setAllDailyStats] = useState<Record<string, DailyStats>>({});
  const [extraNewCount, setExtraNewCount] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [studySession, setStudySession] = useState<{
    mode: 'daily' | 'cram';
    title: string;
    queue: string[];
    reconfirmIds: string[];
    completedCount: number;
    goodOrHardCount: number;
    totalRatings: number;
    suspendedCount: number;
  } | null>(null);

  const [lightboxDiagram, setLightboxDiagram] = useState<DiagramItem | null>(null);
  const [quickEditCardId, setQuickEditCardId] = useState<string | null>(null);
  const [previewCardId, setPreviewCardId] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      options?: { actionLabel?: string; onAction?: () => void; durationMs?: number },
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now();
      setToast({
        id,
        message,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, options?.durationMs ?? 3000);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await storage.init();
      const [loadedProgress, loadedSettings, loadedAllStats] = await Promise.all([
        storage.getAllProgress(),
        storage.getSettings(),
        storage.getAllDailyStats(),
      ]);
      if (cancelled) return;
      setProgressMap(loadedProgress);
      setSettings(loadedSettings);
      setAllDailyStats(loadedAllStats);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
    };

    if (settings.theme === 'dark') {
      apply(true);
      return;
    }
    if (settings.theme === 'light') {
      apply(false);
      return;
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    apply(mq.matches);
    const handler = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings.theme]);

  const todayKey = getLocalDateString();
  const todayStats = useMemo(
    () => allDailyStats[todayKey] ?? createEmptyDailyStats(todayKey),
    [allDailyStats, todayKey],
  );

  const dailyQueue = useMemo(
    () =>
      buildDailyQueue(
        CARDS,
        progressMap,
        settings,
        todayStats,
        new Date(),
        extraNewCount,
      ),
    [progressMap, settings, todayStats, extraNewCount],
  );

  const streakDays = useMemo(
    () => calculateStreakDays(allDailyStats, new Date()),
    [allDailyStats],
  );

  const handleUpdateSettings = async (patch: Partial<UserSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await storage.saveSettings(next);
  };

  const handleStartDailyStudy = () => {
    setStudySession({
      mode: 'daily',
      title: '日常巩固',
      queue: dailyQueue.queue,
      reconfirmIds: [],
      completedCount: 0,
      goodOrHardCount: 0,
      totalRatings: 0,
      suspendedCount: 0,
    });
  };

  const handleStartExtraStudy = () => {
    const nextExtra = extraNewCount + 10;
    setExtraNewCount(nextExtra);
    const rebuilt = buildDailyQueue(
      CARDS,
      progressMap,
      settings,
      todayStats,
      new Date(),
      nextExtra,
    );
    setStudySession({
      mode: 'daily',
      title: '加练新卡 (+10)',
      queue: rebuilt.queue,
      reconfirmIds: [],
      completedCount: 0,
      goodOrHardCount: 0,
      totalRatings: 0,
      suspendedCount: 0,
    });
  };

  const handleStartCram = (config: CramConfig) => {
    const cramQueue = buildCramQueue(config, CARDS, progressMap, new Date());
    if (cramQueue.length === 0) {
      showToast('该突击范围内暂无可用卡片');
      return;
    }
    setStudySession({
      mode: 'cram',
      title: config.title,
      queue: cramQueue,
      reconfirmIds: [],
      completedCount: 0,
      goodOrHardCount: 0,
      totalRatings: 0,
      suspendedCount: 0,
    });
  };

  const handleRateDaily = async (cardId: string, rating: RatingValue) => {
    if (!studySession) return;
    const now = new Date();
    const res = rateCardInSession(
      studySession.queue,
      cardId,
      rating,
      progressMap,
      todayStats,
      settings,
      studySession.reconfirmIds,
      now,
    );

    setProgressMap((prev) => ({ ...prev, [cardId]: res.updatedProgress }));
    setAllDailyStats((prev) => ({
      ...prev,
      [res.updatedStats.date]: res.updatedStats,
    }));

    await Promise.all([
      storage.saveProgress(res.updatedProgress),
      storage.saveDailyStats(res.updatedStats),
    ]);

    const finishedCard =
      res.graduatedNow ||
      (progressMap[cardId]?.isNewLearned && rating !== 'again');

    setStudySession((prev) =>
      prev
        ? {
            ...prev,
            queue: res.nextQueue,
            reconfirmIds: res.nextReconfirmIds,
            completedCount: prev.completedCount + (finishedCard ? 1 : 0),
            goodOrHardCount:
              prev.goodOrHardCount + (rating !== 'again' ? 1 : 0),
            totalRatings: prev.totalRatings + 1,
          }
        : null,
    );

    if (res.graduatedNow) {
      showToast('已巩固 3 次，进入 FSRS 记忆周期', { durationMs: 2200 });
    }
  };

  const handleRateCram = (cardId: string, remembered: boolean) => {
    setStudySession((prev) => {
      if (!prev) return null;
      const idx = prev.queue.indexOf(cardId);
      const rest =
        idx >= 0
          ? [...prev.queue.slice(0, idx), ...prev.queue.slice(idx + 1)]
          : [...prev.queue];
      if (!remembered) {
        const insertAt = Math.min(rest.length, 3);
        rest.splice(insertAt, 0, cardId);
      }
      return {
        ...prev,
        queue: rest,
        completedCount: prev.completedCount + (remembered ? 1 : 0),
        goodOrHardCount: prev.goodOrHardCount + (remembered ? 1 : 0),
        totalRatings: prev.totalRatings + 1,
      };
    });
  };

  const handleToggleStar = async (cardId: string) => {
    const prev = progressMap[cardId] ?? createInitialProgress(cardId);
    const updated: CardProgress = { ...prev, starred: !prev.starred };
    setProgressMap((m) => ({ ...m, [cardId]: updated }));
    await storage.saveProgress(updated);
    showToast(updated.starred ? '已加入星标收藏' : '已取消星标', {
      durationMs: 1800,
    });
  };

  const handleSuspendFromStudy = async (cardId: string) => {
    if (!studySession) return;
    const prevProgress = progressMap[cardId] ?? createInitialProgress(cardId);
    const prevQueue = [...studySession.queue];
    const updated: CardProgress = { ...prevProgress, suspended: true };

    setProgressMap((m) => ({ ...m, [cardId]: updated }));
    setStudySession((s) =>
      s
        ? {
            ...s,
            queue: s.queue.filter((id) => id !== cardId),
            suspendedCount: s.suspendedCount + 1,
          }
        : null,
    );
    await storage.saveProgress(updated);

    showToast('已标熟跳过，移出日常队列', {
      durationMs: 4000,
      actionLabel: '撤销',
      onAction: async () => {
        const restored: CardProgress = { ...updated, suspended: false };
        setProgressMap((m) => ({ ...m, [cardId]: restored }));
        setStudySession((s) =>
          s
            ? {
                ...s,
                queue: prevQueue,
                suspendedCount: Math.max(0, s.suspendedCount - 1),
              }
            : null,
        );
        await storage.saveProgress(restored);
        setToast(null);
      },
    });
  };

  const handleToggleSuspendFromPreview = async (cardId: string) => {
    const prev = progressMap[cardId] ?? createInitialProgress(cardId);
    const updated: CardProgress = { ...prev, suspended: !prev.suspended };
    setProgressMap((m) => ({ ...m, [cardId]: updated }));
    await storage.saveProgress(updated);
    showToast(
      updated.suspended ? '已标熟跳过，移出日常队列' : '已取消标熟，恢复日常背诵',
    );
  };

  const handleSaveNote = async (cardId: string, note: string) => {
    const prev = progressMap[cardId] ?? createInitialProgress(cardId);
    const updated: CardProgress = { ...prev, note };
    setProgressMap((m) => ({ ...m, [cardId]: updated }));
    await storage.saveProgress(updated);
    showToast('助记口诀已保存', { durationMs: 1800 });
  };

  const handleSavePatch = async (patch: CardPatch) => {
    if (!quickEditCardId) return;
    const prev =
      progressMap[quickEditCardId] ?? createInitialProgress(quickEditCardId);
    const updated: CardProgress = { ...prev, customPatch: patch };
    setProgressMap((m) => ({ ...m, [quickEditCardId]: updated }));
    await storage.saveProgress(updated);
    showToast('卡片修改已保存至本地');
  };

  const handleResetToOfficial = async () => {
    if (!quickEditCardId) return;
    const prev =
      progressMap[quickEditCardId] ?? createInitialProgress(quickEditCardId);
    const updated: CardProgress = { ...prev };
    delete updated.customPatch;
    setProgressMap((m) => ({ ...m, [quickEditCardId]: updated }));
    await storage.saveProgress(updated);
    showToast('已还原官方原版内容');
  };

  const handleExportBackup = async () => {
    const jsonStr = await storage.exportFullBackup();
    const updatedSettings = await storage.getSettings();
    setSettings(updatedSettings);

    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = getLocalDateString().replace(/-/g, '');
    a.href = url;
    a.download = `408-backup-${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('备份文件已导出');
  };

  const handleConfirmImportBackup = async (jsonStr: string) => {
    const res = await storage.importFullBackup(jsonStr);
    const [loadedProgress, loadedSettings, loadedAllStats] = await Promise.all([
      storage.getAllProgress(),
      storage.getSettings(),
      storage.getAllDailyStats(),
    ]);
    setProgressMap(loadedProgress);
    setSettings(loadedSettings);
    setAllDailyStats(loadedAllStats);
    showToast(`成功恢复 ${res.importedCards} 条卡片记录`);
  };

  const handleResetProgress = async (scope: 'ALL' | Subject) => {
    await storage.resetProgress(scope);
    const [loadedProgress, loadedAllStats] = await Promise.all([
      storage.getAllProgress(),
      storage.getAllDailyStats(),
    ]);
    setProgressMap(loadedProgress);
    setAllDailyStats(loadedAllStats);
    setExtraNewCount(0);
    showToast(scope === 'ALL' ? '已清空全部学习记录' : `已重置 ${scope} 进度`);
  };

  const quickEditRawCard = quickEditCardId ? CARDS_BY_ID[quickEditCardId] : null;
  const quickEditMergedCard = quickEditRawCard
    ? mergeCardWithPatch(quickEditRawCard, progressMap[quickEditRawCard.id])
    : null;
  const previewCard = previewCardId
    ? mergeCardWithPatch(CARDS_BY_ID[previewCardId], progressMap[previewCardId])
    : null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#EFEFF1] dark:bg-[#0A0B0D] md:flex md:items-center md:justify-center md:py-4">
      {/* Centered Phone Frame on Desktop, Full Edge-to-Edge on Mobile */}
      <div className="relative w-full max-w-[460px] mx-auto h-[100dvh] md:h-[min(880px,95dvh)] md:rounded-[28px] md:border md:border-[#E5E7EB] dark:md:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] text-[#18181B] dark:text-[#EAEAEF] overflow-hidden flex flex-col">
        {!ready ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#71717A]">
            正在加载本地记忆库...
          </div>
        ) : studySession ? (
          <StudyView
            mode={studySession.mode}
            modeTitle={studySession.title}
            queue={studySession.queue}
            cardsById={CARDS_BY_ID}
            progressMap={progressMap}
            settings={settings}
            reconfirmIds={studySession.reconfirmIds}
            sessionCompletedCount={studySession.completedCount}
            sessionGoodOrHardCount={studySession.goodOrHardCount}
            sessionTotalRatings={studySession.totalRatings}
            sessionSuspendedCount={studySession.suspendedCount}
            hasMoreNewCards={dailyQueue.totalRemainingNewPoolCount > 0}
            onExit={() => setStudySession(null)}
            onRateDaily={handleRateDaily}
            onRateCram={handleRateCram}
            onToggleStar={handleToggleStar}
            onSuspendCard={handleSuspendFromStudy}
            onSaveNote={handleSaveNote}
            onOpenQuickEdit={(card) => setQuickEditCardId(card.id)}
            onOpenLightbox={(diag) => setLightboxDiagram(diag)}
            onExtraNewCards={handleStartExtraStudy}
          />
        ) : (
          <>
            <main className="flex-1 overflow-y-auto safe-top">
              {activeTab === 'home' && (
                <DashboardTab
                  cards={CARDS}
                  progressMap={progressMap}
                  settings={settings}
                  todayStats={todayStats}
                  dailyQueue={dailyQueue}
                  streakDays={streakDays}
                  bannerDismissed={bannerDismissed}
                  onDismissBanner={() => setBannerDismissed(true)}
                  onGoToBackup={() => setActiveTab('settings')}
                  onUpdateSettings={handleUpdateSettings}
                  onStartDailyStudy={handleStartDailyStudy}
                  onStartExtraStudy={handleStartExtraStudy}
                  onStartCram={handleStartCram}
                />
              )}
              {activeTab === 'directory' && (
                <DirectoryTab
                  cards={CARDS}
                  progressMap={progressMap}
                  onStartCram={handleStartCram}
                  onPreviewCard={(card) => setPreviewCardId(card.id)}
                />
              )}
              {activeTab === 'stats' && (
                <StatsTab
                  cards={CARDS}
                  progressMap={progressMap}
                  allDailyStats={allDailyStats}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsTab
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                  onExportBackup={handleExportBackup}
                  onConfirmImportBackup={handleConfirmImportBackup}
                  onResetProgress={handleResetProgress}
                  onNotify={(msg) => showToast(msg)}
                />
              )}
            </main>

            {/* Minimal Bottom 4-Tab Navigation */}
            <nav
              aria-label="主导航"
              className="shrink-0 safe-bottom bg-[#FFFFFF] dark:bg-[#191B1F] border-t border-[#E5E7EB] dark:border-[#27272A] grid grid-cols-4 h-[58px] z-30"
            >
              {[
                { key: 'home' as const, label: '首页', Icon: Home },
                { key: 'directory' as const, label: '目录', Icon: FolderTree },
                { key: 'stats' as const, label: '统计', Icon: BarChart3 },
                { key: 'settings' as const, label: '设置', Icon: SettingsIcon },
              ].map(({ key, label, Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors duration-150 ${
                      active
                        ? 'text-[#18181B] dark:text-[#EAEAEF] font-medium'
                        : 'text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF]'
                    }`}
                  >
                    <Icon
                      className="w-[19px] h-[19px]"
                      strokeWidth={active ? 2 : 1.75}
                    />
                    <span className="text-[11px] leading-none mt-0.5">
                      {label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {/* Quiet Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="absolute bottom-20 left-4 right-4 z-40 rounded-xl bg-[#18181B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214] px-4 py-2.5 flex items-center justify-between gap-3 transition-opacity duration-150"
          >
            <span className="text-xs font-medium leading-snug">
              {toast.message}
            </span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={toast.onAction}
                className="px-2.5 py-1 rounded-lg bg-[#FFFFFF] dark:bg-[#111214] text-[#18181B] dark:text-[#EAEAEF] text-xs font-semibold shrink-0 cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}

        <CardPreviewModal
          card={previewCard}
          progress={previewCardId ? progressMap[previewCardId] : undefined}
          onClose={() => setPreviewCardId(null)}
          onToggleSuspend={handleToggleSuspendFromPreview}
          onToggleStar={handleToggleStar}
          onOpenLightbox={(diag) => setLightboxDiagram(diag)}
        />

        <QuickEditModal
          open={Boolean(quickEditCardId)}
          originalCard={quickEditRawCard}
          currentCard={quickEditMergedCard}
          hasCustomPatch={Boolean(
            quickEditCardId && progressMap[quickEditCardId]?.customPatch,
          )}
          onClose={() => setQuickEditCardId(null)}
          onSavePatch={handleSavePatch}
          onResetToOfficial={handleResetToOfficial}
        />

        <LightboxModal
          diagram={lightboxDiagram}
          onClose={() => setLightboxDiagram(null)}
        />
      </div>
    </div>
  );
}
