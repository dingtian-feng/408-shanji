import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Search,
  X,
  Zap,
} from 'lucide-react';
import {
  Card,
  CardProgress,
  CramConfig,
  SUBJECT_META,
  Subject,
} from '../types/card';
import { mergeCardWithPatch } from '../engine/studyEngine';

interface DirectoryTabProps {
  cards: Card[];
  progressMap: Record<string, CardProgress>;
  onStartCram: (config: CramConfig) => void;
  onPreviewCard: (card: Card) => void;
}

interface SectionNode {
  name: string;
  cards: Card[];
  hasNew: boolean;
  learnedCount: number;
}

interface ChapterNode {
  name: string;
  sections: SectionNode[];
  cards: Card[];
  hasNew: boolean;
  learnedCount: number;
}

interface SubjectNode {
  subject: Subject;
  name: string;
  chapters: ChapterNode[];
  cards: Card[];
  hasNew: boolean;
  learnedCount: number;
}

function getPlainPreviewText(raw: string): string {
  return raw
    .replace(/\{\{c\d+::([\s\S]*?)\}\}/g, '$1')
    .replace(/```[\s\S]*?```/g, '[代码块]')
    .replace(/\$\$[\s\S]*?\$\$/g, '[公式]')
    .replace(/\s+/g, ' ')
    .trim();
}

export const DirectoryTab: React.FC<DirectoryTabProps> = ({
  cards,
  progressMap,
  onStartCram,
  onPreviewCard,
}) => {
  const [query, setQuery] = useState('');
  const [treeMode, setTreeMode] = useState<'syllabus' | 'wangdao'>('syllabus');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({
    DS: true,
    CO: true,
    OS: false,
    CN: false,
  });
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const mergedCards = useMemo(
    () => cards.map((c) => mergeCardWithPatch(c, progressMap[c.id])),
    [cards, progressMap],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return mergedCards.filter((c) => {
      const hay = [
        c.front,
        c.backConclusion,
        c.backDetail,
        c.examYear ?? '',
        ...c.wangdaoPath,
        ...c.syllabusPath,
        ...(c.options?.map((o) => o.text) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [mergedCards, query]);

  const treeData = useMemo<SubjectNode[]>(() => {
    const subjects: Subject[] = ['DS', 'CO', 'OS', 'CN'];
    return subjects.map((subject) => {
      const subjCards = mergedCards
        .filter((c) => c.subject === subject)
        .sort((a, b) => a.orderIndex - b.orderIndex);

      const chapterMap = new Map<string, Card[]>();
      for (const card of subjCards) {
        const path = treeMode === 'syllabus' ? card.syllabusPath : card.wangdaoPath;
        const chName = path[1] || '其他章节';
        if (!chapterMap.has(chName)) chapterMap.set(chName, []);
        chapterMap.get(chName)!.push(card);
      }

      const chapters: ChapterNode[] = [];
      for (const [chName, chCards] of chapterMap.entries()) {
        const sectionMap = new Map<string, Card[]>();
        for (const card of chCards) {
          const path = treeMode === 'syllabus' ? card.syllabusPath : card.wangdaoPath;
          const secName = path[2] || '核心考点';
          if (!sectionMap.has(secName)) sectionMap.set(secName, []);
          sectionMap.get(secName)!.push(card);
        }

        const sections: SectionNode[] = [];
        for (const [secName, secCards] of sectionMap.entries()) {
          sections.push({
            name: secName,
            cards: secCards,
            hasNew: secCards.some((c) => c.syllabusTag === 'new'),
            learnedCount: secCards.filter((c) => {
              const p = progressMap[c.id];
              return p?.isNewLearned || p?.suspended;
            }).length,
          });
        }

        chapters.push({
          name: chName,
          sections,
          cards: chCards,
          hasNew: chCards.some((c) => c.syllabusTag === 'new'),
          learnedCount: chCards.filter((c) => {
            const p = progressMap[c.id];
            return p?.isNewLearned || p?.suspended;
          }).length,
        });
      }

      return {
        subject,
        name: SUBJECT_META[subject].name,
        chapters,
        cards: subjCards,
        hasNew: subjCards.some((c) => c.syllabusTag === 'new'),
        learnedCount: subjCards.filter((c) => {
          const p = progressMap[c.id];
          return p?.isNewLearned || p?.suspended;
        }).length,
      };
    });
  }, [mergedCards, progressMap, treeMode]);

  const toggle = (
    setter: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
    key: string,
  ) => {
    setter((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderCardRow = (card: Card) => {
    const p = progressMap[card.id];
    const statusText = p?.suspended
      ? '已标熟'
      : p?.isNewLearned
        ? '已掌握'
        : p && p.sessionHits > 0
          ? `巩固 ${p.sessionHits}/3`
          : '未学';

    return (
      <button
        key={card.id}
        type="button"
        onClick={() => onPreviewCard(card)}
        className="w-full text-left px-3 py-2.5 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] hover:bg-[#EFEFF1] dark:hover:bg-[#22242A] transition-colors duration-150 flex items-start justify-between gap-2.5 min-h-[50px] cursor-pointer"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] line-clamp-2 leading-snug">
            {getPlainPreviewText(card.front)}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#71717A]">
            <span>
              {card.sourceType === 'real_exam'
                ? card.examYear || '真题'
                : card.sourceType === 'simulated'
                  ? '仿题'
                  : '王道精讲'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {card.cardType === 'qa'
                ? '问答'
                : card.cardType === 'cloze'
                  ? '填空'
                  : '选择'}
            </span>
            {card.syllabusTag === 'new' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#18181B] dark:text-[#EAEAEF] font-medium">
                  考纲新增
                </span>
              </>
            )}
          </div>
        </div>
        <span className="text-[11px] font-medium whitespace-nowrap shrink-0 mt-0.5 tabular-nums text-[#71717A]">
          {statusText}
        </span>
      </button>
    );
  };

  return (
    <div className="px-4 pt-4 pb-24 space-y-3.5">
      {/* Search & Mode Switcher */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索题干、结论、年份（如 2021）或考点..."
            aria-label="搜索卡片"
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] text-sm text-[#18181B] dark:text-[#EAEAEF] placeholder:text-[#71717A] focus:outline-none focus:border-[#1E293B] dark:focus:border-[#52525B]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清除搜索"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Tree Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFEFF1] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A]">
          <button
            type="button"
            onClick={() => setTreeMode('syllabus')}
            className={`min-h-[36px] rounded-lg text-xs transition-colors duration-150 cursor-pointer ${
              treeMode === 'syllabus'
                ? 'bg-[#FFFFFF] dark:bg-[#27272A] text-[#18181B] dark:text-[#EAEAEF] font-semibold'
                : 'text-[#71717A]'
            }`}
          >
            最新考纲目录
          </button>
          <button
            type="button"
            onClick={() => setTreeMode('wangdao')}
            className={`min-h-[36px] rounded-lg text-xs transition-colors duration-150 cursor-pointer ${
              treeMode === 'wangdao'
                ? 'bg-[#FFFFFF] dark:bg-[#27272A] text-[#18181B] dark:text-[#EAEAEF] font-semibold'
                : 'text-[#71717A]'
            }`}
          >
            王道四本书目录
          </button>
        </div>
      </div>

      {/* Search Results vs Directory Tree */}
      {query.trim() ? (
        <div className="space-y-2.5">
          <div className="text-xs text-[#71717A] px-0.5 tabular-nums">
            找到 {searchResults.length} 张匹配卡片
          </div>
          {searchResults.length === 0 ? (
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-8 text-center text-sm text-[#71717A]">
              未找到匹配「{query}」的考点卡片
            </div>
          ) : (
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3 space-y-2">
              {searchResults.map(renderCardRow)}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {treeData.map((subj) => {
            const subjOpen = Boolean(expandedSubjects[subj.subject]);
            return (
              <div
                key={subj.subject}
                className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] overflow-hidden"
              >
                {/* Level 1: Subject Row */}
                <button
                  type="button"
                  onClick={() => toggle(setExpandedSubjects, subj.subject)}
                  aria-expanded={subjOpen}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left min-h-[52px] hover:bg-[#F7F7F8] dark:hover:bg-[#22242A] transition-colors duration-150 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {subjOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" strokeWidth={1.75} />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" strokeWidth={1.75} />
                    )}
                    <span className="text-sm font-semibold text-[#18181B] dark:text-[#EAEAEF] truncate">
                      {subj.name}
                    </span>
                    {subj.hasNew && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0"
                        title="含考纲新增考点"
                      />
                    )}
                  </div>
                  <span className="text-xs text-[#71717A] tabular-nums shrink-0">
                    {subj.learnedCount}/{subj.cards.length}
                  </span>
                </button>

                {/* Level 2: Chapters */}
                {subjOpen && (
                  <div className="border-t border-[#E5E7EB] dark:border-[#27272A] divide-y divide-[#E5E7EB] dark:divide-[#27272A]">
                    {subj.chapters.map((chap) => {
                      const chKey = `${treeMode}:${subj.subject}:${chap.name}`;
                      const chOpen = Boolean(expandedChapters[chKey]);
                      return (
                        <div key={chKey}>
                          <button
                            type="button"
                            onClick={() => toggle(setExpandedChapters, chKey)}
                            aria-expanded={chOpen}
                            className="w-full pl-7 pr-4 py-3 flex items-center justify-between gap-2 text-left min-h-[46px] hover:bg-[#F7F7F8] dark:hover:bg-[#22242A] transition-colors duration-150 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {chOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.75} />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.75} />
                              )}
                              <span className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] truncate">
                                {chap.name}
                              </span>
                              {chap.hasNew && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0"
                                  title="含考纲新增考点"
                                />
                              )}
                            </div>
                            <span className="text-[11px] text-[#71717A] tabular-nums shrink-0">
                              {chap.learnedCount}/{chap.cards.length}
                            </span>
                          </button>

                          {/* Level 3: Sections */}
                          {chOpen && (
                            <div className="bg-[#FAFAFA] dark:bg-[#141518] divide-y divide-[#E5E7EB]/80 dark:divide-[#27272A]">
                              {chap.sections.map((sec) => {
                                const secKey = `${chKey}:${sec.name}`;
                                const secOpen = Boolean(expandedSections[secKey]);
                                const chapterPath =
                                  treeMode === 'syllabus'
                                    ? sec.cards[0].syllabusPath.slice(0, 3)
                                    : sec.cards[0].wangdaoPath.slice(0, 3);
                                return (
                                  <div key={secKey} className="pl-9 pr-3 py-2">
                                    <div className="flex items-center justify-between gap-2 min-h-[42px]">
                                      <button
                                        type="button"
                                        onClick={() => toggle(setExpandedSections, secKey)}
                                        aria-expanded={secOpen}
                                        className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-1.5 cursor-pointer"
                                      >
                                        {secOpen ? (
                                          <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.75} />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.75} />
                                        )}
                                        <span className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] truncate">
                                          {sec.name}
                                        </span>
                                        {sec.hasNew && (
                                          <span className="text-[10px] text-[#18181B] dark:text-[#EAEAEF] border border-[#E5E7EB] dark:border-[#27272A] px-1 rounded shrink-0">
                                            新增
                                          </span>
                                        )}
                                        <span className="text-[11px] text-[#71717A] tabular-nums shrink-0 ml-1">
                                          ({sec.learnedCount}/{sec.cards.length})
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          onStartCram({
                                            source: 'chapter',
                                            title: `${sec.name} · 突击`,
                                            chapterPath,
                                            treeMode,
                                            subject: subj.subject,
                                          })
                                        }
                                        aria-label={`直接突击本节：${sec.name}`}
                                        title="直接突击本节"
                                        className="min-w-[36px] min-h-[34px] px-2.5 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] dark:bg-[#191B1F] hover:bg-[#F7F7F8] dark:hover:bg-[#22242A] text-[#18181B] dark:text-[#EAEAEF] flex items-center gap-1 text-[11px] font-medium shrink-0 cursor-pointer"
                                      >
                                        <Zap className="w-3 h-3" strokeWidth={1.75} />
                                        <span>突击</span>
                                      </button>
                                    </div>

                                    {secOpen && (
                                      <div className="pt-1.5 pb-1 space-y-1.5">
                                        {sec.cards.map(renderCardRow)}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
