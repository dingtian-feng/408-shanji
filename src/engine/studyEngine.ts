import {
  Card as FSRSCard,
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
} from 'ts-fsrs';
import {
  Card,
  CardProgress,
  CramConfig,
  DailyStats,
  RatingValue,
  Subject,
  UserSettings,
} from '../types/card';
import {
  createInitialProgress,
  getLocalDateString,
} from '../storage/StorageAdapter';

export function createScheduler(requestRetention: number) {
  const clamped = Math.min(0.95, Math.max(0.85, requestRetention || 0.9));
  return fsrs(
    generatorParameters({
      request_retention: clamped,
      enable_fuzz: true,
    }),
  );
}

export function normalizeFsrsCard(raw?: Record<string, any>): FSRSCard {
  if (!raw || typeof raw !== 'object' || !raw.due) {
    return createEmptyCard();
  }
  return {
    due: raw.due instanceof Date ? raw.due : new Date(raw.due),
    stability: Number(raw.stability ?? 0),
    difficulty: Number(raw.difficulty ?? 0),
    elapsed_days: Number(raw.elapsed_days ?? 0),
    scheduled_days: Number(raw.scheduled_days ?? 0),
    learning_steps: Number(raw.learning_steps ?? 0),
    reps: Number(raw.reps ?? 0),
    lapses: Number(raw.lapses ?? 0),
    state: Number(raw.state ?? 0),
    last_review: raw.last_review
      ? raw.last_review instanceof Date
        ? raw.last_review
        : new Date(raw.last_review)
      : undefined,
  } as FSRSCard;
}

export function serializeFsrsCard(card: FSRSCard): Record<string, any> {
  return {
    ...card,
    due: card.due instanceof Date ? card.due.toISOString() : card.due,
    last_review:
      card.last_review instanceof Date
        ? card.last_review.toISOString()
        : card.last_review,
  };
}

export function mergeCardWithPatch(card: Card, progress?: CardProgress): Card {
  if (!progress?.customPatch) return card;
  return {
    ...card,
    ...progress.customPatch,
  };
}

export function cardMatchesFilter(
  card: Card,
  progress: CardProgress | undefined,
  settings: Pick<UserSettings, 'activeSubjectFilter' | 'includeExamCards'>,
): boolean {
  if (progress?.suspended) return false;
  if (
    settings.activeSubjectFilter !== 'ALL' &&
    card.subject !== settings.activeSubjectFilter
  ) {
    return false;
  }
  if (!settings.includeExamCards && card.sourceType !== 'textbook') {
    return false;
  }
  return true;
}

function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface DailyQueueResult {
  queue: string[];
  dueReviewIds: string[];
  newCardIds: string[];
  totalDueCount: number;
  totalRemainingNewPoolCount: number;
}

export function buildDailyQueue(
  cards: Card[],
  progressMap: Record<string, CardProgress>,
  settings: UserSettings,
  todayStats: DailyStats,
  now: Date = new Date(),
  extraNewCount: number = 0,
  rng: () => number = Math.random,
): DailyQueueResult {
  const nowMs = now.getTime();
  const eligible = cards.filter((c) =>
    cardMatchesFilter(c, progressMap[c.id], settings),
  );

  // 1. Due review cards (already graduated into FSRS)
  const allDue = eligible
    .filter((c) => {
      const p = progressMap[c.id];
      if (!p || !p.isNewLearned) return false;
      const fsrsCard = normalizeFsrsCard(p.fsrsCard);
      return fsrsCard.due.getTime() <= nowMs;
    })
    .sort((a, b) => {
      const dueA = normalizeFsrsCard(progressMap[a.id]?.fsrsCard).due.getTime();
      const dueB = normalizeFsrsCard(progressMap[b.id]?.fsrsCard).due.getTime();
      if (dueA !== dueB) return dueA - dueB;
      return a.orderIndex - b.orderIndex;
    });

  const remainingReviewBudget = Math.max(
    0,
    settings.dailyReviewLimit - todayStats.reviewedIds.length,
  );
  const dueReviewIds = allDue.slice(0, remainingReviewBudget).map((c) => c.id);

  // 2. New cards (not yet graduated)
  const completedTodaySet = new Set(todayStats.newCompletedIds);
  let newPool = eligible.filter((c) => {
    const p = progressMap[c.id];
    if (p?.isNewLearned) return false;
    if (completedTodaySet.has(c.id)) return false;
    return true;
  });

  if (settings.newCardOrder === 'sequential') {
    newPool = [...newPool].sort((a, b) => {
      // Cards already started in-progress (sessionHits > 0) stay ahead
      const hitsA = progressMap[a.id]?.sessionHits ?? 0;
      const hitsB = progressMap[b.id]?.sessionHits ?? 0;
      if (hitsA > 0 && hitsB === 0) return -1;
      if (hitsB > 0 && hitsA === 0) return 1;
      return a.orderIndex - b.orderIndex;
    });
  } else {
    const started = newPool.filter((c) => (progressMap[c.id]?.sessionHits ?? 0) > 0);
    const unstarted = shuffleArray(
      newPool.filter((c) => (progressMap[c.id]?.sessionHits ?? 0) === 0),
      rng,
    );
    newPool = [...started, ...unstarted];
  }

  const baseNewBudget = Math.max(
    0,
    settings.dailyNewLimit - todayStats.newCompletedIds.length,
  );
  const totalNewBudget = baseNewBudget + Math.max(0, extraNewCount);
  const newCardIds = newPool.slice(0, totalNewBudget).map((c) => c.id);

  // 3. Interleave reviews and new cards (review-first with gentle 3:1 mix)
  const queue: string[] = [];
  let rIdx = 0;
  let nIdx = 0;
  while (rIdx < dueReviewIds.length || nIdx < newCardIds.length) {
    for (let k = 0; k < 3 && rIdx < dueReviewIds.length; k++) {
      queue.push(dueReviewIds[rIdx++]);
    }
    if (nIdx < newCardIds.length) {
      queue.push(newCardIds[nIdx++]);
    }
    if (rIdx >= dueReviewIds.length) {
      while (nIdx < newCardIds.length) {
        queue.push(newCardIds[nIdx++]);
      }
    }
  }

  return {
    queue,
    dueReviewIds,
    newCardIds,
    totalDueCount: allDue.length,
    totalRemainingNewPoolCount: newPool.length,
  };
}

function insertAtOffset(
  restQueue: string[],
  cardId: string,
  minOffset: number,
  maxOffset: number,
  rng: () => number = Math.random,
): string[] {
  if (restQueue.length === 0) {
    return [cardId];
  }
  const offset =
    minOffset + Math.floor(rng() * (maxOffset - minOffset + 1));
  const insertPos = Math.min(restQueue.length, offset);
  const next = [...restQueue];
  next.splice(insertPos, 0, cardId);
  return next;
}

export interface RateSessionResult {
  nextQueue: string[];
  updatedProgress: CardProgress;
  updatedStats: DailyStats;
  nextReconfirmIds: string[];
  graduatedNow: boolean;
}

export function rateCardInSession(
  queue: string[],
  currentCardId: string,
  rating: RatingValue,
  progressMap: Record<string, CardProgress>,
  todayStats: DailyStats,
  settings: UserSettings,
  reconfirmIds: string[],
  now: Date = new Date(),
  rng: () => number = Math.random,
): RateSessionResult {
  const prev = progressMap[currentCardId] ?? createInitialProgress(currentCardId);
  // Remove current occurrence (at index 0 or first match)
  const idx = queue.indexOf(currentCardId);
  const restQueue =
    idx >= 0
      ? [...queue.slice(0, idx), ...queue.slice(idx + 1)]
      : [...queue];

  const stats: DailyStats = {
    ...todayStats,
    newCompletedIds: [...todayStats.newCompletedIds],
    reviewedIds: [...todayStats.reviewedIds],
    ratingCounts: { ...todayStats.ratingCounts },
  };
  const reconfirmSet = new Set(reconfirmIds);
  const scheduler = createScheduler(settings.requestRetention);
  const nowIso = now.toISOString();

  // Case A: New card 3-hit consolidation stage
  if (!prev.isNewLearned) {
    stats.ratingCounts[rating] += 1;

    if (rating === 'again') {
      const updatedProgress: CardProgress = {
        ...prev,
        sessionHits: 0,
        lastRating: 'again',
        lastReviewedAt: nowIso,
        lastWrongAt: nowIso,
      };
      const nextQueue = insertAtOffset(restQueue, currentCardId, 2, 3, rng);
      return {
        nextQueue,
        updatedProgress,
        updatedStats: stats,
        nextReconfirmIds: Array.from(reconfirmSet),
        graduatedNow: false,
      };
    }

    if (rating === 'hard') {
      const updatedProgress: CardProgress = {
        ...prev,
        sessionHits: prev.sessionHits,
        lastRating: 'hard',
        lastReviewedAt: nowIso,
      };
      const nextQueue = insertAtOffset(restQueue, currentCardId, 4, 6, rng);
      return {
        nextQueue,
        updatedProgress,
        updatedStats: stats,
        nextReconfirmIds: Array.from(reconfirmSet),
        graduatedNow: false,
      };
    }

    // rating === 'good'
    const nextHits = prev.sessionHits + 1;
    if (nextHits < 3) {
      const updatedProgress: CardProgress = {
        ...prev,
        sessionHits: nextHits,
        lastRating: 'good',
        lastReviewedAt: nowIso,
      };
      // Prevent deadlock when only 1 card remains; otherwise insert 5~8 ahead or end if < 5
      let nextQueue: string[];
      if (restQueue.length === 0) {
        nextQueue = [currentCardId];
      } else if (restQueue.length < 5) {
        nextQueue = [...restQueue, currentCardId];
      } else {
        nextQueue = insertAtOffset(restQueue, currentCardId, 5, 8, rng);
      }
      return {
        nextQueue,
        updatedProgress,
        updatedStats: stats,
        nextReconfirmIds: Array.from(reconfirmSet),
        graduatedNow: false,
      };
    }

    // Graduate! (sessionHits >= 3)
    const graduatedRecord = scheduler.repeat(createEmptyCard(now), now)[
      Rating.Good
    ];
    if (!stats.newCompletedIds.includes(currentCardId)) {
      stats.newCompletedIds.push(currentCardId);
    }
    const updatedProgress: CardProgress = {
      ...prev,
      isNewLearned: true,
      sessionHits: 3,
      fsrsCard: serializeFsrsCard(graduatedRecord.card),
      lastRating: 'good',
      lastReviewedAt: nowIso,
    };
    return {
      nextQueue: restQueue,
      updatedProgress,
      updatedStats: stats,
      nextReconfirmIds: Array.from(reconfirmSet),
      graduatedNow: true,
    };
  }

  // Case B: Review card (FSRS scheduled)
  const isReconfirm = reconfirmSet.has(currentCardId);
  if (isReconfirm) {
    if (rating === 'again') {
      const updatedProgress: CardProgress = {
        ...prev,
        lastRating: 'again',
        lastReviewedAt: nowIso,
        lastWrongAt: nowIso,
      };
      const nextQueue = insertAtOffset(restQueue, currentCardId, 3, 5, rng);
      return {
        nextQueue,
        updatedProgress,
        updatedStats: stats,
        nextReconfirmIds: Array.from(reconfirmSet),
        graduatedNow: false,
      };
    }

    // Reconfirm passed with Hard or Good — do NOT double-call FSRS
    reconfirmSet.delete(currentCardId);
    if (!stats.reviewedIds.includes(currentCardId)) {
      stats.reviewedIds.push(currentCardId);
    }
    const updatedProgress: CardProgress = {
      ...prev,
      lastRating: rating,
      lastReviewedAt: nowIso,
    };
    return {
      nextQueue: restQueue,
      updatedProgress,
      updatedStats: stats,
      nextReconfirmIds: Array.from(reconfirmSet),
      graduatedNow: false,
    };
  }

  // First FSRS review of this card in this session
  stats.ratingCounts[rating] += 1;
  const currentFsrs = normalizeFsrsCard(prev.fsrsCard);
  const fsrsRating =
    rating === 'again'
      ? Rating.Again
      : rating === 'hard'
        ? Rating.Hard
        : Rating.Good;
  const scheduled = scheduler.repeat(currentFsrs, now)[fsrsRating];

  if (rating === 'again') {
    reconfirmSet.add(currentCardId);
    const nextQueue = insertAtOffset(restQueue, currentCardId, 3, 5, rng);
    const updatedProgress: CardProgress = {
      ...prev,
      fsrsCard: serializeFsrsCard(scheduled.card),
      lastRating: 'again',
      lastReviewedAt: nowIso,
      lastWrongAt: nowIso,
    };
    return {
      nextQueue,
      updatedProgress,
      updatedStats: stats,
      nextReconfirmIds: Array.from(reconfirmSet),
      graduatedNow: false,
    };
  }

  if (!stats.reviewedIds.includes(currentCardId)) {
    stats.reviewedIds.push(currentCardId);
  }
  const updatedProgress: CardProgress = {
    ...prev,
    fsrsCard: serializeFsrsCard(scheduled.card),
    lastRating: rating,
    lastReviewedAt: nowIso,
  };
  return {
    nextQueue: restQueue,
    updatedProgress,
    updatedStats: stats,
    nextReconfirmIds: Array.from(reconfirmSet),
    graduatedNow: false,
  };
}

export function formatIntervalText(due: Date, now: Date): string {
  const diffMs = Math.max(0, due.getTime() - now.getTime());
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 10) return '<10分钟';
  if (minutes < 60) return `${minutes}分钟`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}小时`;
  const days = Math.max(1, Math.round(diffMs / 86400000));
  if (days < 30) return `${days}天`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}个月`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, '');
  return `${years}年`;
}

export interface RatingPreviews {
  again: string;
  hard: string;
  good: string;
}

export function getRatingPreviews(
  progress: CardProgress | undefined,
  settings: UserSettings,
  isReconfirm: boolean,
  now: Date = new Date(),
): RatingPreviews {
  const p = progress;
  const scheduler = createScheduler(settings.requestRetention);

  if (!p || !p.isNewLearned) {
    const hits = p?.sessionHits ?? 0;
    if (hits >= 2) {
      const grad = scheduler.repeat(createEmptyCard(now), now)[Rating.Good];
      return {
        again: '重置 0/3',
        hard: `保持 ${hits}/3`,
        good: `3/3 毕业 · 下次 ${formatIntervalText(grad.card.due, now)}`,
      };
    }
    return {
      again: '重置 0/3',
      hard: `保持 ${hits}/3`,
      good: `认识 (${hits + 1}/3)`,
    };
  }

  if (isReconfirm) {
    return {
      again: '继续巩固',
      hard: '完成本轮',
      good: '完成本轮',
    };
  }

  const record = scheduler.repeat(normalizeFsrsCard(p.fsrsCard), now);
  return {
    again: formatIntervalText(record[Rating.Again].card.due, now),
    hard: formatIntervalText(record[Rating.Hard].card.due, now),
    good: formatIntervalText(record[Rating.Good].card.due, now),
  };
}

export function isRecentWrong(
  progress: CardProgress | undefined,
  now: Date = new Date(),
): boolean {
  if (!progress) return false;
  const sevenDaysMs = 7 * 86400000;
  const refTime = progress.lastWrongAt ?? (progress.lastRating === 'again' ? progress.lastReviewedAt : undefined);
  if (!refTime) return false;
  const ts = new Date(refTime).getTime();
  if (Number.isNaN(ts)) return false;
  return now.getTime() - ts <= sevenDaysMs;
}

export function buildCramQueue(
  config: CramConfig,
  cards: Card[],
  progressMap: Record<string, CardProgress>,
  now: Date = new Date(),
): string[] {
  const active = cards.filter((c) => !progressMap[c.id]?.suspended);

  let matched: Card[] = [];
  switch (config.source) {
    case 'starred':
      matched = active.filter((c) => progressMap[c.id]?.starred);
      break;
    case 'recent_wrong':
      matched = active.filter((c) => isRecentWrong(progressMap[c.id], now));
      break;
    case 'syllabus_new':
      matched = active.filter((c) => {
        const merged = mergeCardWithPatch(c, progressMap[c.id]);
        return merged.syllabusTag === 'new';
      });
      break;
    case 'exam_only':
      matched = active.filter(
        (c) => c.sourceType === 'real_exam' || c.sourceType === 'simulated',
      );
      break;
    case 'chapter': {
      const target = config.chapterPath ?? [];
      const mode = config.treeMode ?? 'syllabus';
      matched = active.filter((c) => {
        const path = mode === 'syllabus' ? c.syllabusPath : c.wangdaoPath;
        return target.every((seg, i) => path[i] === seg);
      });
      break;
    }
  }

  return matched.sort((a, b) => a.orderIndex - b.orderIndex).map((c) => c.id);
}

export function calculateStreakDays(
  allDailyStats: Record<string, DailyStats>,
  now: Date = new Date(),
): number {
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = getLocalDateString(cursor);
  const todayStats = allDailyStats[todayKey];
  const hasActivity = (s?: DailyStats) =>
    Boolean(s && (s.newCompletedIds.length > 0 || s.reviewedIds.length > 0));

  if (!hasActivity(todayStats)) {
    // Check starting from yesterday so streak doesn't drop to 0 before today's first session
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = getLocalDateString(cursor);
    if (!hasActivity(allDailyStats[key])) {
      break;
    }
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function get14DayHistory(
  allDailyStats: Record<string, DailyStats>,
  now: Date = new Date(),
): { date: string; label: string; newCount: number; reviewCount: number }[] {
  const result: { date: string; label: string; newCount: number; reviewCount: number }[] = [];
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = getLocalDateString(d);
    const stat = allDailyStats[key];
    result.push({
      date: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      newCount: stat?.newCompletedIds.length ?? 0,
      reviewCount: stat?.reviewedIds.length ?? 0,
    });
  }
  return result;
}

export function get7DayForecast(
  cards: Card[],
  progressMap: Record<string, CardProgress>,
  now: Date = new Date(),
): { date: string; label: string; count: number }[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const buckets: { date: string; label: string; count: number }[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(
      startOfToday.getFullYear(),
      startOfToday.getMonth(),
      startOfToday.getDate() + offset,
    );
    buckets.push({
      date: getLocalDateString(d),
      label: offset === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`,
      count: 0,
    });
  }

  const endOfDay0 = startOfToday.getTime() + 86400000;
  for (const card of cards) {
    const p = progressMap[card.id];
    if (!p || !p.isNewLearned || p.suspended) continue;
    const dueMs = normalizeFsrsCard(p.fsrsCard).due.getTime();
    if (dueMs < endOfDay0) {
      buckets[0].count += 1;
    } else {
      const diffDays = Math.floor((dueMs - startOfToday.getTime()) / 86400000);
      if (diffDays >= 1 && diffDays < 7) {
        buckets[diffDays].count += 1;
      }
    }
  }
  return buckets;
}

export interface SubjectMastery {
  subject: Subject;
  total: number;
  suspended: number;
  mastered: number;
  learning: number;
  unseen: number;
  coveragePercent: number;
}

export function getSubjectBreakdown(
  cards: Card[],
  progressMap: Record<string, CardProgress>,
): SubjectMastery[] {
  const subjects: Subject[] = ['DS', 'CO', 'OS', 'CN'];
  return subjects.map((subject) => {
    const list = cards.filter((c) => c.subject === subject);
    let suspended = 0;
    let mastered = 0;
    let learning = 0;
    let unseen = 0;

    for (const c of list) {
      const p = progressMap[c.id];
      if (p?.suspended) {
        suspended += 1;
      } else if (p?.isNewLearned) {
        mastered += 1;
      } else if (p && (p.sessionHits > 0 || p.lastReviewedAt)) {
        learning += 1;
      } else {
        unseen += 1;
      }
    }

    const total = list.length;
    const coveragePercent =
      total > 0 ? Math.round(((suspended + mastered) / total) * 100) : 0;

    return {
      subject,
      total,
      suspended,
      mastered,
      learning,
      unseen,
      coveragePercent,
    };
  });
}
