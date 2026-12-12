import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyCard } from 'ts-fsrs';
import {
  buildCramQueue,
  buildDailyQueue,
  getRatingPreviews,
  rateCardInSession,
} from './studyEngine';
import {
  createEmptyDailyStats,
  createInitialProgress,
  inspectBackupPayload,
} from '../storage/StorageAdapter';
import {
  Card,
  CardProgress,
  DEFAULT_USER_SETTINGS,
  UserSettings,
} from '../types/card';

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  return {
    subject: 'DS',
    wangdaoPath: ['数据结构', '第1章', '1.1'],
    syllabusPath: ['数据结构', '一', '1'],
    orderIndex: 1,
    syllabusTag: 'core',
    sourceType: 'textbook',
    cardType: 'qa',
    front: '问题',
    backConclusion: '结论',
    backDetail: '详情',
    ...overrides,
  };
}

test('buildDailyQueue respects subject filter, includeExamCards, suspended, and sequential order', () => {
  const cards: Card[] = [
    makeCard({ id: 'c1', subject: 'DS', orderIndex: 2, sourceType: 'textbook' }),
    makeCard({ id: 'c2', subject: 'DS', orderIndex: 1, sourceType: 'real_exam', examYear: '2021-408' }),
    makeCard({ id: 'c3', subject: 'CO', orderIndex: 3, sourceType: 'textbook' }),
    makeCard({ id: 'c4', subject: 'DS', orderIndex: 4, sourceType: 'textbook' }),
  ];

  const progressMap: Record<string, CardProgress> = {
    c4: { ...createInitialProgress('c4'), suspended: true },
  };
  const settings: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    activeSubjectFilter: 'DS',
    includeExamCards: false,
  };
  const stats = createEmptyDailyStats('2026-12-11');

  const res = buildDailyQueue(cards, progressMap, settings, stats, new Date('2026-12-11T10:00:00Z'));
  assert.deepEqual(res.queue, ['c1']);

  const resWithExam = buildDailyQueue(
    cards,
    progressMap,
    { ...settings, includeExamCards: true },
    stats,
    new Date('2026-12-11T10:00:00Z'),
  );
  assert.deepEqual(resWithExam.queue, ['c2', 'c1']);
});

test('new card 3-hit consolidation graduates on 3rd Good and never deadlocks on last card', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const settings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  let stats = createEmptyDailyStats('2026-12-11');
  let queue = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
  let progressMap: Record<string, CardProgress> = {};
  let reconfirmIds: string[] = [];

  // Hit 1: Good on c1 -> sessionHits = 1, reinserted 5..8 ahead
  const r1 = rateCardInSession(queue, 'c1', 'good', progressMap, stats, settings, reconfirmIds, now, () => 0);
  assert.equal(r1.graduatedNow, false);
  assert.equal(r1.updatedProgress.sessionHits, 1);
  assert.equal(r1.updatedProgress.isNewLearned, false);
  assert.equal(r1.nextQueue.indexOf('c1'), 5);

  // Hit 2: Hard on c1 (when c1 at front) -> keeps sessionHits = 1
  progressMap = { c1: r1.updatedProgress };
  stats = r1.updatedStats;
  const r2 = rateCardInSession(['c1', 'c2', 'c3', 'c4', 'c5'], 'c1', 'hard', progressMap, stats, settings, reconfirmIds, now, () => 0);
  assert.equal(r2.updatedProgress.sessionHits, 1);
  assert.equal(r2.nextQueue.indexOf('c1'), 4);

  // Again resets sessionHits to 0 and reinserts 2..3 ahead
  progressMap = { c1: r2.updatedProgress };
  const rAgain = rateCardInSession(['c1', 'c2', 'c3', 'c4'], 'c1', 'again', progressMap, r2.updatedStats, settings, reconfirmIds, now, () => 0);
  assert.equal(rAgain.updatedProgress.sessionHits, 0);
  assert.equal(rAgain.nextQueue.indexOf('c1'), 2);

  // Single-card remaining must allow completing 3 hits without deadlock
  let singleQueue = ['c1'];
  let p = createInitialProgress('c1');
  for (let step = 1; step <= 3; step++) {
    const res = rateCardInSession(singleQueue, 'c1', 'good', { c1: p }, stats, settings, [], now, () => 0);
    p = res.updatedProgress;
    stats = res.updatedStats;
    singleQueue = res.nextQueue;
    if (step < 3) {
      assert.deepEqual(singleQueue, ['c1']);
      assert.equal(res.graduatedNow, false);
    } else {
      assert.deepEqual(singleQueue, []);
      assert.equal(res.graduatedNow, true);
      assert.equal(p.isNewLearned, true);
      assert.ok(new Date(p.fsrsCard.due).getTime() > now.getTime());
      assert.ok(stats.newCompletedIds.includes('c1'));
    }
  }
});

test('review card Again triggers reconfirm without double-counting FSRS on reconfirm', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const settings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  const stats = createEmptyDailyStats('2026-12-11');
  const graduatedCard = createEmptyCard(now);
  graduatedCard.reps = 2;
  graduatedCard.stability = 4;
  graduatedCard.difficulty = 5;
  graduatedCard.state = 2;

  const p: CardProgress = {
    cardId: 'r1',
    fsrsCard: graduatedCard as unknown as Record<string, any>,
    isNewLearned: true,
    sessionHits: 3,
    suspended: false,
    starred: false,
    note: '',
  };

  const first = rateCardInSession(
    ['r1', 'r2', 'r3', 'r4', 'r5'],
    'r1',
    'again',
    { r1: p },
    stats,
    settings,
    [],
    now,
    () => 0,
  );
  assert.equal(first.nextReconfirmIds.includes('r1'), true);
  assert.equal(first.nextQueue.indexOf('r1'), 3);
  assert.equal(first.updatedStats.ratingCounts.again, 1);
  assert.equal(first.updatedStats.reviewedIds.includes('r1'), false);

  const fsrsAfterAgain = first.updatedProgress.fsrsCard;

  const second = rateCardInSession(
    ['r1', 'r2'],
    'r1',
    'good',
    { r1: first.updatedProgress },
    first.updatedStats,
    settings,
    first.nextReconfirmIds,
    now,
    () => 0,
  );
  assert.equal(second.nextReconfirmIds.includes('r1'), false);
  assert.deepEqual(second.nextQueue, ['r2']);
  assert.deepEqual(second.updatedProgress.fsrsCard, fsrsAfterAgain);
  assert.equal(second.updatedStats.reviewedIds.includes('r1'), true);
  assert.equal(second.updatedStats.ratingCounts.good, 0);
});

test('getRatingPreviews formats new-card and FSRS intervals accurately', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const p2: CardProgress = {
    ...createInitialProgress('c1'),
    sessionHits: 2,
  };
  const previews = getRatingPreviews(p2, DEFAULT_USER_SETTINGS, false, now);
  assert.equal(previews.again, '重置 0/3');
  assert.equal(previews.hard, '保持 2/3');
  assert.ok(previews.good.startsWith('3/3 毕业 · 下次 '));
});

test('buildCramQueue filters starred, recent_wrong, syllabus_new, exam_only, and chapter without suspended', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const cards = [
    makeCard({ id: 'c1', syllabusTag: 'new', sourceType: 'textbook', orderIndex: 1 }),
    makeCard({ id: 'c2', syllabusTag: 'core', sourceType: 'real_exam', examYear: '2020-408', orderIndex: 2 }),
    makeCard({ id: 'c3', syllabusTag: 'extension', sourceType: 'simulated', orderIndex: 3 }),
    makeCard({ id: 'c4', syllabusTag: 'new', sourceType: 'textbook', orderIndex: 4 }),
  ];
  const progressMap: Record<string, CardProgress> = {
    c1: { ...createInitialProgress('c1'), starred: true },
    c2: { ...createInitialProgress('c2'), lastWrongAt: '2026-12-10T10:00:00Z', lastRating: 'good' },
    c3: { ...createInitialProgress('c3'), lastWrongAt: '2026-11-01T10:00:00Z', lastRating: 'again' },
    c4: { ...createInitialProgress('c4'), suspended: true },
  };

  assert.deepEqual(buildCramQueue({ source: 'starred', title: '星标' }, cards, progressMap, now), ['c1']);
  assert.deepEqual(buildCramQueue({ source: 'recent_wrong', title: '错卡' }, cards, progressMap, now), ['c2']);
  assert.deepEqual(buildCramQueue({ source: 'syllabus_new', title: '新增' }, cards, progressMap, now), ['c1']);
  assert.deepEqual(buildCramQueue({ source: 'exam_only', title: '真题' }, cards, progressMap, now), ['c2', 'c3']);
});

test('inspectBackupPayload validates schema and counts notes/patches', () => {
  const validJson = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-11T08:00:00Z',
    settings: DEFAULT_USER_SETTINGS,
    progressMap: {
      'ds-01': {
        ...createInitialProgress('ds-01'),
        note: '口诀：左右根',
      },
      'co-01': {
        ...createInitialProgress('co-01'),
        customPatch: { front: '修改后问题' },
      },
    },
    dailyStatsMap: {
      '2026-12-11': createEmptyDailyStats('2026-12-11'),
    },
  });

  const result = inspectBackupPayload(validJson);
  assert.equal(result.preview.recordCount, 2);
  assert.equal(result.preview.noteOrPatchCount, 2);
  assert.equal(result.preview.dailyStatsCount, 1);

  assert.throws(() => inspectBackupPayload('not json'), /有效的 JSON/);
  assert.throws(() => inspectBackupPayload(JSON.stringify({ version: 1 })), /缺少设置数据/);
});
