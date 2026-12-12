import React from 'react';
import {
  Card,
  CardProgress,
  DailyStats,
} from '../types/card';
import {
  get14DayHistory,
  get7DayForecast,
} from '../engine/studyEngine';

interface StatsTabProps {
  cards: Card[];
  progressMap: Record<string, CardProgress>;
  allDailyStats: Record<string, DailyStats>;
}

export const StatsTab: React.FC<StatsTabProps> = ({
  cards,
  progressMap,
  allDailyStats,
}) => {
  const now = new Date();
  const history14 = get14DayHistory(allDailyStats, now);
  const forecast7 = get7DayForecast(cards, progressMap, now);

  let masteredCount = 0;
  let suspendedCount = 0;
  let learningCount = 0;
  let unseenCount = 0;

  for (const c of cards) {
    const p = progressMap[c.id];
    if (p?.suspended) suspendedCount += 1;
    else if (p?.isNewLearned) masteredCount += 1;
    else if (p && (p.sessionHits > 0 || p.lastReviewedAt)) learningCount += 1;
    else unseenCount += 1;
  }

  let totalAgain = 0;
  let totalHard = 0;
  let totalGood = 0;
  for (const stat of Object.values(allDailyStats)) {
    totalAgain += stat.ratingCounts?.again ?? 0;
    totalHard += stat.ratingCounts?.hard ?? 0;
    totalGood += stat.ratingCounts?.good ?? 0;
  }
  const totalRatings = totalAgain + totalHard + totalGood;
  const retentionRate =
    totalRatings > 0
      ? `${Math.round(((totalHard + totalGood) / totalRatings) * 100)}%`
      : '—';

  const max14 = Math.max(
    4,
    ...history14.map((d) => d.newCount + d.reviewCount),
  );
  const maxForecast = Math.max(4, ...forecast7.map((d) => d.count));

  const totalCards = Math.max(1, cards.length);
  const pctSuspended = (suspendedCount / totalCards) * 100;
  const pctMastered = (masteredCount / totalCards) * 100;
  const pctLearning = (learningCount / totalCards) * 100;
  const pctUnseen = Math.max(0, 100 - pctSuspended - pctMastered - pctLearning);

  return (
    <div className="px-4 pt-4 pb-24 space-y-4">
      <header>
        <h1 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-[#EAEAEF]">
          记忆统计
        </h1>
        <p className="text-xs text-[#71717A] mt-0.5">
          FSRS 记忆负荷与复习保持率概览
        </p>
      </header>

      {/* Top 3 Overview Metrics */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 text-center">
          <div className="text-[11px] text-[#71717A]">累计已掌握</div>
          <div className="text-2xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-1">
            {masteredCount}
          </div>
        </div>
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 text-center">
          <div className="text-[11px] text-[#71717A]">标熟跳过</div>
          <div className="text-2xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-1">
            {suspendedCount}
          </div>
        </div>
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 text-center">
          <div className="text-[11px] text-[#71717A]">记忆保持率</div>
          <div className="text-2xl font-semibold text-[#1E293B] dark:text-[#EAEAEF] tabular-nums mt-1">
            {retentionRate}
          </div>
        </div>
      </div>

      {/* 14-Day History Monochrome SVG Bar Chart */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF]">
            近 14 天每日刷卡量
          </h2>
          <div className="flex items-center gap-3 text-[11px] text-[#71717A]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-[#1E293B] dark:bg-[#EAEAEF]" />
              新学
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-[#94A3B8] dark:bg-[#52525B]" />
              复习
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 364 136"
          className="w-full h-36 overflow-visible"
          role="img"
          aria-label="近 14 天每日刷卡量柱状图"
        >
          <line
            x1="4"
            y1="108"
            x2="360"
            y2="108"
            className="stroke-[#E5E7EB] dark:stroke-[#27272A]"
            strokeWidth="1"
          />
          {history14.map((item, idx) => {
            const x = 8 + idx * 25;
            const total = item.newCount + item.reviewCount;
            const maxBarH = 88;
            const reviewH = (item.reviewCount / max14) * maxBarH;
            const newH = (item.newCount / max14) * maxBarH;
            const showLabel = idx === 0 || idx === 6 || idx === 13;

            return (
              <g key={item.date}>
                <rect
                  x={x}
                  y={20}
                  width={15}
                  height={88}
                  rx={3}
                  className="fill-[#F4F4F5] dark:fill-[#22242A]"
                />
                {reviewH > 0 && (
                  <rect
                    x={x}
                    y={108 - reviewH}
                    width={15}
                    height={reviewH}
                    rx={newH > 0 ? 0 : 3}
                    className="fill-[#94A3B8] dark:fill-[#52525B]"
                  />
                )}
                {newH > 0 && (
                  <rect
                    x={x}
                    y={108 - reviewH - newH}
                    width={15}
                    height={newH}
                    rx={3}
                    className="fill-[#1E293B] dark:fill-[#EAEAEF]"
                  />
                )}
                {total > 0 && (
                  <text
                    x={x + 7.5}
                    y={104 - reviewH - newH}
                    textAnchor="middle"
                    className="fill-[#18181B] dark:fill-[#EAEAEF] text-[9px] font-medium tabular-nums"
                  >
                    {total}
                  </text>
                )}
                {showLabel && (
                  <text
                    x={x + 7.5}
                    y={125}
                    textAnchor="middle"
                    className="fill-[#71717A] text-[10px] tabular-nums"
                  >
                    {item.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </section>

      {/* 7-Day FSRS Forecast Monochrome SVG Bar Chart */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF]">
            未来 7 天到期复习预测
          </h2>
          <span className="text-[11px] text-[#71717A]">张</span>
        </div>

        <svg
          viewBox="0 0 350 132"
          className="w-full h-32 overflow-visible"
          role="img"
          aria-label="未来 7 天到期复习预测柱状图"
        >
          <line
            x1="4"
            y1="102"
            x2="346"
            y2="102"
            className="stroke-[#E5E7EB] dark:stroke-[#27272A]"
            strokeWidth="1"
          />
          {forecast7.map((item, idx) => {
            const x = 14 + idx * 48;
            const barH = (item.count / maxForecast) * 78;
            return (
              <g key={item.date}>
                <rect
                  x={x}
                  y={24}
                  width={28}
                  height={78}
                  rx={4}
                  className="fill-[#F4F4F5] dark:fill-[#22242A]"
                />
                {barH > 0 && (
                  <rect
                    x={x}
                    y={102 - barH}
                    width={28}
                    height={barH}
                    rx={4}
                    className={
                      idx === 0
                        ? 'fill-[#1E293B] dark:fill-[#EAEAEF]'
                        : 'fill-[#64748B] dark:fill-[#71717A]'
                    }
                  />
                )}
                <text
                  x={x + 14}
                  y={Math.min(96, 98 - barH)}
                  textAnchor="middle"
                  className="fill-[#18181B] dark:fill-[#EAEAEF] text-[10px] font-medium tabular-nums"
                >
                  {item.count}
                </text>
                <text
                  x={x + 14}
                  y={120}
                  textAnchor="middle"
                  className="fill-[#71717A] text-[10px] tabular-nums"
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* Monochrome Card Status Distribution */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF]">
            全库卡片状态分布
          </h2>
          <span className="text-xs text-[#71717A] tabular-nums">
            共 {cards.length} 张
          </span>
        </div>

        <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#F4F4F5] dark:bg-[#27272A]">
          {pctMastered > 0 && (
            <div
              style={{ width: `${pctMastered}%` }}
              className="bg-[#1E293B] dark:bg-[#EAEAEF] h-full"
            />
          )}
          {pctSuspended > 0 && (
            <div
              style={{ width: `${pctSuspended}%` }}
              className="bg-[#64748B] dark:bg-[#71717A] h-full"
            />
          )}
          {pctLearning > 0 && (
            <div
              style={{ width: `${pctLearning}%` }}
              className="bg-[#CBD5E1] dark:bg-[#3F3F46] h-full"
            />
          )}
          {pctUnseen > 0 && (
            <div style={{ width: `${pctUnseen}%` }} className="h-full" />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F7F8] dark:bg-[#111214]">
            <span className="inline-flex items-center gap-1.5 text-[#71717A]">
              <span className="w-2 h-2 rounded-xs bg-[#1E293B] dark:bg-[#EAEAEF]" />
              已掌握
            </span>
            <span className="font-medium text-[#18181B] dark:text-[#EAEAEF]">
              {masteredCount}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F7F8] dark:bg-[#111214]">
            <span className="inline-flex items-center gap-1.5 text-[#71717A]">
              <span className="w-2 h-2 rounded-xs bg-[#64748B] dark:bg-[#71717A]" />
              标熟跳过
            </span>
            <span className="font-medium text-[#18181B] dark:text-[#EAEAEF]">
              {suspendedCount}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F7F8] dark:bg-[#111214]">
            <span className="inline-flex items-center gap-1.5 text-[#71717A]">
              <span className="w-2 h-2 rounded-xs bg-[#CBD5E1] dark:bg-[#3F3F46]" />
              巩固中
            </span>
            <span className="font-medium text-[#18181B] dark:text-[#EAEAEF]">
              {learningCount}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F7F8] dark:bg-[#111214]">
            <span className="inline-flex items-center gap-1.5 text-[#71717A]">
              <span className="w-2 h-2 rounded-xs bg-[#E5E7EB] dark:bg-[#27272A]" />
              未学习
            </span>
            <span className="font-medium text-[#18181B] dark:text-[#EAEAEF]">
              {unseenCount}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
