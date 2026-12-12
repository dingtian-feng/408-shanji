import React from 'react';
import {
  Bookmark,
  GraduationCap,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  Card,
  CardProgress,
  CramConfig,
  DailyStats,
  SUBJECT_META,
  Subject,
  UserSettings,
} from '../types/card';
import {
  DailyQueueResult,
  getSubjectBreakdown,
  isRecentWrong,
  mergeCardWithPatch,
} from '../engine/studyEngine';

interface DashboardTabProps {
  cards: Card[];
  progressMap: Record<string, CardProgress>;
  settings: UserSettings;
  todayStats: DailyStats;
  dailyQueue: DailyQueueResult;
  streakDays: number;
  bannerDismissed: boolean;
  onDismissBanner: () => void;
  onGoToBackup: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onStartDailyStudy: () => void;
  onStartExtraStudy: () => void;
  onStartCram: (config: CramConfig) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  cards,
  progressMap,
  settings,
  todayStats,
  dailyQueue,
  streakDays,
  bannerDismissed,
  onGoToBackup,
  onUpdateSettings,
  onStartDailyStudy,
  onStartExtraStudy,
  onStartCram,
}) => {
  const now = new Date();
  const learnedCount = Object.values(progressMap).filter(
    (p) => p.isNewLearned || p.suspended,
  ).length;

  const daysSinceBackup = settings.lastBackupAt
    ? (now.getTime() - new Date(settings.lastBackupAt).getTime()) / 86400000
    : Infinity;
  const showQuietBackupLink =
    !bannerDismissed &&
    ((!settings.lastBackupAt && learnedCount > 10) ||
      (Boolean(settings.lastBackupAt) && daysSinceBackup > 7));

  const cramCounts = {
    recent_wrong: cards.filter(
      (c) => !progressMap[c.id]?.suspended && isRecentWrong(progressMap[c.id], now),
    ).length,
    starred: cards.filter(
      (c) => !progressMap[c.id]?.suspended && progressMap[c.id]?.starred,
    ).length,
    syllabus_new: cards.filter((c) => {
      if (progressMap[c.id]?.suspended) return false;
      return mergeCardWithPatch(c, progressMap[c.id]).syllabusTag === 'new';
    }).length,
    exam_only: cards.filter(
      (c) =>
        !progressMap[c.id]?.suspended &&
        (c.sourceType === 'real_exam' || c.sourceType === 'simulated'),
    ).length,
  };

  const subjectBreakdown = getSubjectBreakdown(cards, progressMap);
  const todayNewDone = todayStats.newCompletedIds.length;
  const todayMasteredTotal =
    todayStats.newCompletedIds.length + todayStats.reviewedIds.length;
  const hasDailyTasks = dailyQueue.queue.length > 0;
  const hasMoreNewCards = dailyQueue.totalRemainingNewPoolCount > 0;

  const subjectPills: { key: Subject | 'ALL'; label: string }[] = [
    { key: 'ALL', label: '全部 408' },
    { key: 'DS', label: `数据结构 ${SUBJECT_META.DS.scoreWeight}` },
    { key: 'CO', label: `计组 ${SUBJECT_META.CO.scoreWeight}` },
    { key: 'OS', label: `操作系统 ${SUBJECT_META.OS.scoreWeight}` },
    { key: 'CN', label: `计网 ${SUBJECT_META.CN.scoreWeight}` },
  ];

  return (
    <div className="px-4 pt-4 pb-24 space-y-5">
      {/* Minimal Header */}
      <header className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-[#EAEAEF]">
            408 闪记
          </h1>
          {showQuietBackupLink && (
            <button
              type="button"
              onClick={onGoToBackup}
              className="text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] underline underline-offset-4 mt-0.5 cursor-pointer"
            >
              建议备份学习进度
            </button>
          )}
        </div>
        <span
          className="text-xs font-medium text-[#71717A] tabular-nums shrink-0"
          aria-label={`连续打卡 ${streakDays} 天`}
        >
          连续 {streakDays} 天
        </span>
      </header>

      {/* Core Daily Task Card */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-4">
        {/* Subject Filter Tabs */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="学科筛选"
        >
          {subjectPills.map((item) => {
            const active = settings.activeSubjectFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onUpdateSettings({ activeSubjectFilter: item.key })}
                className={`px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 min-h-[34px] transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#1E293B] text-[#FFFFFF] dark:bg-[#EAEAEF] dark:text-[#111214] font-medium'
                    : 'bg-[#F7F7F8] text-[#71717A] hover:text-[#18181B] dark:bg-[#111214] dark:text-[#9CA3AF] dark:hover:text-[#EAEAEF]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Today Numbers with Hairline Dividers */}
        <div className="grid grid-cols-3 divide-x divide-[#E5E7EB] dark:divide-[#27272A] py-1">
          <div className="text-center px-2">
            <div className="text-[11px] text-[#71717A]">今日新学</div>
            <div className="text-xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
              {todayNewDone}
              <span className="text-xs font-normal text-[#71717A]">
                /{settings.dailyNewLimit}
              </span>
            </div>
          </div>
          <div className="text-center px-2">
            <div className="text-[11px] text-[#71717A]">待复习</div>
            <div className="text-xl font-semibold text-[#1E293B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
              {dailyQueue.dueReviewIds.length}
            </div>
          </div>
          <div className="text-center px-2">
            <div className="text-[11px] text-[#71717A]">今日已掌握</div>
            <div className="text-xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
              {todayMasteredTotal}
            </div>
          </div>
        </div>

        {/* Primary CTA */}
        {hasDailyTasks ? (
          <button
            type="button"
            onClick={onStartDailyStudy}
            className="w-full min-h-[48px] rounded-xl bg-[#1E293B] hover:bg-[#0F172A] dark:bg-[#EAEAEF] dark:hover:bg-white text-[#FFFFFF] dark:text-[#111214] font-medium text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            <span>开始背诵（本轮 {dailyQueue.queue.length} 张）</span>
          </button>
        ) : hasMoreNewCards ? (
          <button
            type="button"
            onClick={onStartExtraStudy}
            className="w-full min-h-[48px] rounded-xl bg-[#1E293B] hover:bg-[#0F172A] dark:bg-[#EAEAEF] dark:hover:bg-white text-[#FFFFFF] dark:text-[#111214] font-medium text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.75} />
            <span>今日任务已完成 · 加练一组新卡 (+10)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              onStartCram({ source: 'exam_only', title: '真题实战突击' })
            }
            className="w-full min-h-[48px] rounded-xl bg-[#F7F7F8] hover:bg-[#EFEFF1] dark:bg-[#111214] dark:hover:bg-[#22242A] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] font-medium text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <GraduationCap className="w-4 h-4" strokeWidth={1.75} />
            <span>当前范围已学完 · 进入真题突击</span>
          </button>
        )}

        {/* Compact Switch Bar */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E5E7EB] dark:border-[#27272A]">
          <div className="inline-flex p-0.5 rounded-lg bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => onUpdateSettings({ newCardOrder: 'sequential' })}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors duration-150 min-h-[30px] cursor-pointer ${
                settings.newCardOrder === 'sequential'
                  ? 'bg-[#FFFFFF] dark:bg-[#191B1F] text-[#18181B] dark:text-[#EAEAEF] font-medium'
                  : 'text-[#71717A]'
              }`}
            >
              按章节顺序
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ newCardOrder: 'random' })}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors duration-150 min-h-[30px] cursor-pointer ${
                settings.newCardOrder === 'random'
                  ? 'bg-[#FFFFFF] dark:bg-[#191B1F] text-[#18181B] dark:text-[#EAEAEF] font-medium'
                  : 'text-[#71717A]'
              }`}
            >
              乱序抽取
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.includeExamCards}
            onClick={() =>
              onUpdateSettings({ includeExamCards: !settings.includeExamCards })
            }
            className="inline-flex items-center gap-2 min-h-[36px] text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] cursor-pointer"
          >
            <span>含真题与仿题</span>
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                settings.includeExamCards
                  ? 'bg-[#1E293B] dark:bg-[#EAEAEF]'
                  : 'bg-[#D4D4D8] dark:bg-[#3F3F46]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
                  settings.includeExamCards
                    ? 'translate-x-4.5 bg-[#FFFFFF] dark:bg-[#111214]'
                    : 'translate-x-1 bg-[#FFFFFF]'
                }`}
              />
            </span>
          </button>
        </div>
      </section>

      {/* Clean 2x2 Cram Mode Cells */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-medium text-[#71717A]">
            专项突击（不扰动记忆周期）
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            {
              source: 'recent_wrong' as const,
              title: '近期错卡',
              sub: `${cramCounts.recent_wrong} 张 · 近 7 天`,
              cramTitle: '近期错卡突击',
              Icon: RotateCcw,
            },
            {
              source: 'starred' as const,
              title: '星标收藏',
              sub: `${cramCounts.starred} 张 · 重点卡`,
              cramTitle: '星标收藏突击',
              Icon: Bookmark,
            },
            {
              source: 'syllabus_new' as const,
              title: '考纲新增',
              sub: `${cramCounts.syllabus_new} 张 · 新考点`,
              cramTitle: '考纲新增突击',
              Icon: Sparkles,
            },
            {
              source: 'exam_only' as const,
              title: '真题实战',
              sub: `${cramCounts.exam_only} 张 · 真题/仿题`,
              cramTitle: '真题实战突击',
              Icon: GraduationCap,
            },
          ].map(({ source, title, sub, cramTitle, Icon }) => (
            <button
              key={source}
              type="button"
              onClick={() => onStartCram({ source, title: cramTitle })}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] hover:border-[#CBD5E1] dark:hover:border-[#3F3F46] text-left transition-colors duration-150 min-h-[64px] cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
                  {title}
                </div>
                <div className="text-xs text-[#71717A] tabular-nums mt-0.5">
                  {sub}
                </div>
              </div>
              <Icon
                className="w-4 h-4 text-[#71717A] shrink-0"
                strokeWidth={1.75}
              />
            </button>
          ))}
        </div>
      </section>

      {/* Slim Four-Subject Progress Bars */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#71717A]">
            四科掌握度与考纲覆盖率
          </h2>
          <span className="text-[11px] text-[#71717A]">已掌握 / 总量</span>
        </div>

        <div className="space-y-3">
          {subjectBreakdown.map((item) => {
            const meta = SUBJECT_META[item.subject];
            const total = Math.max(1, item.total);
            const pDone = ((item.suspended + item.mastered) / total) * 100;
            const pLearn = (item.learning / total) * 100;
            return (
              <div key={item.subject} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-[#18181B] dark:text-[#EAEAEF]">
                    <span>{meta.name}</span>
                    <span className="text-[#71717A] font-normal tabular-nums">
                      {item.suspended + item.mastered}/{item.total}
                    </span>
                  </div>
                  <span className="font-medium tabular-nums text-[#71717A]">
                    {item.coveragePercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#F4F4F5] dark:bg-[#27272A] overflow-hidden flex">
                  {pDone > 0 && (
                    <div
                      style={{ width: `${pDone}%` }}
                      className="bg-[#1E293B] dark:bg-[#EAEAEF] h-full"
                    />
                  )}
                  {pLearn > 0 && (
                    <div
                      style={{ width: `${pLearn}%` }}
                      className="bg-[#94A3B8] dark:bg-[#52525B] h-full"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
