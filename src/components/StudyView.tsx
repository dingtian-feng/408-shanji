import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  Card,
  CardProgress,
  DiagramItem,
  RatingValue,
  UserSettings,
} from '../types/card';
import {
  getRatingPreviews,
  mergeCardWithPatch,
} from '../engine/studyEngine';
import { CardMarkdownRenderer } from './CardMarkdownRenderer';

interface StudyViewProps {
  mode: 'daily' | 'cram';
  modeTitle: string;
  queue: string[];
  cardsById: Record<string, Card>;
  progressMap: Record<string, CardProgress>;
  settings: UserSettings;
  reconfirmIds: string[];
  sessionCompletedCount: number;
  sessionGoodOrHardCount: number;
  sessionTotalRatings: number;
  sessionSuspendedCount: number;
  hasMoreNewCards: boolean;
  onExit: () => void;
  onRateDaily: (cardId: string, rating: RatingValue) => Promise<void>;
  onRateCram: (cardId: string, remembered: boolean) => void;
  onToggleStar: (cardId: string) => Promise<void>;
  onSuspendCard: (cardId: string) => Promise<void>;
  onSaveNote: (cardId: string, note: string) => Promise<void>;
  onOpenQuickEdit: (card: Card) => void;
  onOpenLightbox: (diagram: DiagramItem) => void;
  onExtraNewCards: () => void;
}

export const StudyView: React.FC<StudyViewProps> = ({
  mode,
  modeTitle,
  queue,
  cardsById,
  progressMap,
  settings,
  reconfirmIds,
  sessionCompletedCount,
  sessionGoodOrHardCount,
  sessionTotalRatings,
  sessionSuspendedCount,
  hasMoreNewCards,
  onExit,
  onRateDaily,
  onRateCram,
  onToggleStar,
  onSuspendCard,
  onSaveNote,
  onOpenQuickEdit,
  onOpenLightbox,
  onExtraNewCards,
}) => {
  const currentCardId = queue[0];
  const rawCard = currentCardId ? cardsById[currentCardId] : undefined;
  const progress = currentCardId ? progressMap[currentCardId] : undefined;
  const card = useMemo(
    () => (rawCard ? mergeCardWithPatch(rawCard, progress) : undefined),
    [rawCard, progress],
  );

  const [revealed, setRevealed] = useState(false);
  const [revealedClozes, setRevealedClozes] = useState<Record<string, boolean>>({});
  const [selectedChoice, setSelectedChoice] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRevealed(false);
    setRevealedClozes({});
    setSelectedChoice(null);
    setDetailOpen(false);
    setEditingNote(false);
    setNoteDraft(progress?.note ?? '');
  }, [currentCardId, progress?.note]);

  // Completed Summary Screen
  if (!card) {
    const accuracy =
      sessionTotalRatings > 0
        ? Math.round((sessionGoodOrHardCount / sessionTotalRatings) * 100)
        : 100;

    return (
      <div className="h-full flex-1 min-h-0 overflow-y-auto flex flex-col justify-between px-5 py-6 safe-top safe-bottom bg-[#F7F7F8] dark:bg-[#111214]">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onExit}
            aria-label="返回首页"
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-6 text-center space-y-5 my-auto">
          <div className="w-11 h-11 mx-auto rounded-xl border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] text-[#18181B] dark:text-[#EAEAEF] flex items-center justify-center">
            <Check className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#18181B] dark:text-[#EAEAEF]">
              {mode === 'daily' ? '本轮背诵已完成' : '专项突击完成'}
            </h2>
            <p className="text-xs text-[#71717A]">
              {mode === 'daily'
                ? 'FSRS 已安排好下一次复习时间'
                : '本轮突击未扰动原有 FSRS 记忆周期'}
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#E5E7EB] dark:divide-[#27272A] py-2">
            <div>
              <div className="text-[11px] text-[#71717A]">完成卡片</div>
              <div className="text-xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
                {sessionCompletedCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">记忆通过率</div>
              <div className="text-xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
                {accuracy}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">本轮标熟</div>
              <div className="text-xl font-semibold text-[#18181B] dark:text-[#EAEAEF] tabular-nums mt-0.5">
                {sessionSuspendedCount}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {mode === 'daily' && hasMoreNewCards && (
              <button
                type="button"
                onClick={onExtraNewCards}
                className="w-full min-h-[46px] rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                <span>再加学 10 张新卡</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-[46px] rounded-xl bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214] text-sm font-medium transition-colors duration-150 cursor-pointer"
            >
              回到首页
            </button>
          </div>
        </div>

        <div className="h-6" />
      </div>
    );
  }

  const isStarred = Boolean(progress?.starred);
  const isNewCard = !progress?.isNewLearned;
  const sessionHits = progress?.sessionHits ?? 0;
  const isReconfirm = reconfirmIds.includes(card.id);
  const previews = getRatingPreviews(
    progress,
    settings,
    isReconfirm,
    new Date(),
  );
  const fsrsReps = Number(progress?.fsrsCard?.reps ?? 0);

  const frontDiagrams = (card.diagrams ?? []).filter(
    (d) => d.placement === 'front',
  );
  const backDiagrams = card.diagrams ?? [];

  const handleToggleCloze = (key: string) => {
    setRevealedClozes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectChoice = (label: 'A' | 'B' | 'C' | 'D') => {
    if (selectedChoice) return;
    setSelectedChoice(label);
    setRevealed(true);
  };

  const handleDailyRate = async (rating: RatingValue) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onRateDaily(card.id, rating);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCramRate = (remembered: boolean) => {
    if (submitting) return;
    onRateCram(card.id, remembered);
  };

  const handleSaveNoteSubmit = async () => {
    await onSaveNote(card.id, noteDraft.trim());
    setEditingNote(false);
  };

  const sourceLabel =
    card.sourceType === 'real_exam'
      ? `408历年真题${card.examYear ? ` · ${card.examYear}` : ''}`
      : card.sourceType === 'simulated'
        ? '仿制真题'
        : '王道精讲';

  const syllabusLabel =
    card.syllabusTag === 'new'
      ? '考纲新增'
      : card.syllabusTag === 'core'
        ? '考纲核心'
        : '王道拓展';

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col bg-[#F7F7F8] dark:bg-[#111214]">
      {/* Minimal Top Bar */}
      <header className="shrink-0 safe-top bg-[#F7F7F8] dark:bg-[#111214] border-b border-[#E5E7EB] dark:border-[#27272A] px-2.5 h-[52px] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="退出刷卡"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] transition-colors duration-150 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
        </button>

        <div className="text-center min-w-0">
          <div className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] truncate">
            {modeTitle}
          </div>
          <div className="text-[11px] text-[#71717A] tabular-nums">
            剩余 {queue.length} 张{isReconfirm ? ' · 再确认' : ''}
          </div>
        </div>

        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onToggleStar(card.id)}
            aria-label={isStarred ? '取消星标' : '星标收藏'}
            className={`min-w-[40px] min-h-[44px] flex items-center justify-center transition-colors duration-150 cursor-pointer ${
              isStarred
                ? 'text-[#18181B] dark:text-[#EAEAEF]'
                : 'text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF]'
            }`}
          >
            <Bookmark
              className={`w-[18px] h-[18px] ${isStarred ? 'fill-current' : ''}`}
              strokeWidth={1.75}
            />
          </button>
          <button
            type="button"
            onClick={() => onOpenQuickEdit(card)}
            aria-label="快速编辑卡片"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] transition-colors duration-150 cursor-pointer"
          >
            <Pencil className="w-[17px] h-[17px]" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onSuspendCard(card.id)}
            aria-label="标熟跳过此卡"
            title="标熟跳过"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] transition-colors duration-150 cursor-pointer"
          >
            <Check className="w-[19px] h-[19px]" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Scrollable Reading Canvas */}
      <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
        {/* Single Quiet 12px Meta Line */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#71717A] px-0.5">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="truncate">{card.wangdaoPath.slice(-2).join(' · ')}</span>
            <span className="shrink-0 px-1.5 py-0.5 rounded border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] dark:bg-[#191B1F] text-[10.5px] text-[#71717A]">
              {sourceLabel}
            </span>
            <span className="shrink-0 px-1.5 py-0.5 rounded border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] dark:bg-[#191B1F] text-[10.5px] text-[#71717A]">
              {syllabusLabel}
            </span>
          </div>

          {mode === 'daily' && (
            <span className="shrink-0 tabular-nums text-[11px]">
              {isNewCard ? (
                <span
                  className="inline-flex items-center gap-1"
                  aria-label={`新卡三连进度 ${sessionHits} / 3`}
                >
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className={`w-1.5 h-1.5 rounded-full ${
                        dot < sessionHits
                          ? 'bg-[#1E293B] dark:bg-[#EAEAEF]'
                          : 'bg-[#D4D4D8] dark:bg-[#3F3F46]'
                      }`}
                    />
                  ))}
                  <span className="ml-0.5">({sessionHits}/3)</span>
                </span>
              ) : (
                <span>复习 {fsrsReps} 次</span>
              )}
            </span>
          )}
        </div>

        {/* Main Front Card */}
        <article className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-5 space-y-4">
          <CardMarkdownRenderer
            content={card.front}
            revealedClozes={revealedClozes}
            revealAllClozes={revealed}
            onToggleCloze={handleToggleCloze}
          />

          {frontDiagrams.length > 0 && (
            <div className="space-y-2">
              {frontDiagrams.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onOpenLightbox(d)}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] p-2 text-left cursor-pointer"
                >
                  <img
                    src={d.url}
                    alt={d.caption || '题干插图'}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-48 object-contain rounded-lg"
                  />
                  {d.caption && (
                    <div className="text-[11px] text-[#71717A] mt-1.5 px-1">
                      {d.caption}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Choice Options */}
          {card.cardType === 'choice' && card.options && (
            <div className="space-y-2 pt-1">
              {card.options.map((opt) => {
                const isSelected = selectedChoice === opt.label;
                const isCorrect = opt.label === card.correctOption;
                let stateCls =
                  'bg-[#F7F7F8] dark:bg-[#111214] border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] hover:border-[#CBD5E1] dark:hover:border-[#3F3F46]';
                let badgeCls =
                  'bg-[#FFFFFF] dark:bg-[#191B1F] text-[#71717A] border border-[#E5E7EB] dark:border-[#27272A]';

                if (revealed) {
                  if (isCorrect) {
                    stateCls =
                      'bg-[#F0FDF4] dark:bg-[#142019] border-[#BBF7D0] dark:border-[#244230] text-[#14532D] dark:text-[#BBF7D0]';
                    badgeCls =
                      'bg-[#15803D] text-white border border-transparent';
                  } else if (isSelected && !isCorrect) {
                    stateCls =
                      'bg-[#FEF2F2] dark:bg-[#221618] border-[#FECACA] dark:border-[#5C2629] text-[#7F1D1D] dark:text-[#FECACA]';
                    badgeCls =
                      'bg-[#B91C1C] text-white border border-transparent';
                  }
                }

                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleSelectChoice(opt.label)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors duration-150 flex items-start gap-2.5 min-h-[48px] cursor-pointer ${stateCls}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md text-xs font-medium flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}`}
                    >
                      {opt.label}
                    </span>
                    <div className="flex-1 min-w-0 text-sm">
                      <CardMarkdownRenderer content={opt.text} compact />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!revealed && card.cardType === 'qa' && (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="w-full py-2.5 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] transition-colors duration-150 cursor-pointer"
            >
              先在脑中回忆结论，再点击翻看答案
            </button>
          )}
        </article>

        {/* Back Expansion Area (Pure Paper-Ink) */}
        {revealed && (
          <div className="space-y-3 pb-4 transition-opacity duration-150">
            {/* Core Conclusion */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-5 space-y-2">
              <div className="text-xs font-medium text-[#71717A]">
                核心结论 / 陷阱直击
              </div>
              <CardMarkdownRenderer content={card.backConclusion} />
            </section>

            {/* Diagrams */}
            {backDiagrams.length > 0 && (
              <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 space-y-2">
                <div className="text-xs text-[#71717A] px-0.5">
                  原理图解（点击放大）
                </div>
                {backDiagrams.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onOpenLightbox(d)}
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] p-2 text-left cursor-pointer hover:border-[#94A3B8] transition-colors duration-150"
                  >
                    <img
                      src={d.url}
                      alt={d.caption || '408 图解'}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-52 object-contain rounded-lg"
                    />
                    {d.caption && (
                      <div className="text-[11px] text-[#71717A] mt-1.5 px-1">
                        {d.caption}
                      </div>
                    )}
                  </button>
                ))}
              </section>
            )}

            {/* Collapsible Wangdao Detail Drawer */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] overflow-hidden">
              <button
                type="button"
                onClick={() => setDetailOpen((o) => !o)}
                aria-expanded={detailOpen}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left min-h-[46px] hover:bg-[#F7F7F8] dark:hover:bg-[#22242A] transition-colors duration-150 cursor-pointer"
              >
                <span className="text-xs font-medium text-[#18181B] dark:text-[#EAEAEF]">
                  王道原理解析与真题考法
                </span>
                {detailOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                )}
              </button>
              {detailOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-[#E5E7EB] dark:border-[#27272A]">
                  <CardMarkdownRenderer content={card.backDetail} />
                </div>
              )}
            </section>

            {/* Personal Mnemonic / Note */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-3.5">
              {editingNote ? (
                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="记一句顺口溜、易错点或联想记忆..."
                    className="w-full rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-2.5 text-xs text-[#18181B] dark:text-[#EAEAEF] focus:outline-none focus:border-[#1E293B]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft(progress?.note ?? '');
                        setEditingNote(false);
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-xs text-[#71717A] cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveNoteSubmit}
                      className="min-h-[34px] px-4 rounded-lg bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214] text-xs font-medium cursor-pointer"
                    >
                      保存口诀
                    </button>
                  </div>
                </div>
              ) : progress?.note ? (
                <button
                  type="button"
                  onClick={() => setEditingNote(true)}
                  className="w-full text-left rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-3 text-xs text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
                >
                  <span className="text-[#71717A]">助记口诀：</span>
                  {progress.note}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingNote(true)}
                  className="w-full min-h-[38px] rounded-xl text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] flex items-center justify-center gap-1 transition-colors duration-150 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>记一句助记口诀</span>
                </button>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Bottom Fixed Thumb Action Zone */}
      <footer className="shrink-0 safe-bottom bg-[#FFFFFF] dark:bg-[#191B1F] border-t border-[#E5E7EB] dark:border-[#27272A] px-4 py-3">
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className={`w-full min-h-[48px] rounded-xl text-sm font-medium transition-colors duration-150 cursor-pointer ${
              card.cardType === 'choice'
                ? 'bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF]'
                : 'bg-[#1E293B] hover:bg-[#0F172A] dark:bg-[#EAEAEF] dark:hover:bg-white text-[#FFFFFF] dark:text-[#111214]'
            }`}
          >
            {card.cardType === 'cloze'
              ? '全部揭晓'
              : card.cardType === 'choice'
                ? '直接看解析'
                : '查看答案'}
          </button>
        ) : mode === 'cram' ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleCramRate(false)}
              className="min-h-[50px] rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] dark:bg-[#221618] dark:hover:bg-[#2B1B1E] border border-[#FECACA] dark:border-[#5C2629] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer"
            >
              <span className="text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                没记住
              </span>
              <span className="text-[11px] text-[#71717A]">本轮重刷</span>
            </button>
            <button
              type="button"
              onClick={() => handleCramRate(true)}
              className="min-h-[50px] rounded-xl bg-[#F0FDF4] hover:bg-[#DCFCE7] dark:bg-[#142019] dark:hover:bg-[#192920] border border-[#BBF7D0] dark:border-[#244230] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer"
            >
              <span className="text-sm font-medium text-[#15803D] dark:text-[#86EFAC]">
                记住了
              </span>
              <span className="text-[11px] text-[#71717A]">下一张</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDailyRate('again')}
              className="min-h-[52px] px-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] dark:bg-[#221618] dark:hover:bg-[#2B1B1E] border border-[#FECACA] dark:border-[#5C2629] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              <span className="text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                忘记
              </span>
              <span className="text-[10.5px] text-[#71717A] tabular-nums truncate max-w-full">
                {previews.again}
              </span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDailyRate('hard')}
              className="min-h-[52px] px-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] dark:bg-[#221E15] dark:hover:bg-[#2B261A] border border-[#FDE68A] dark:border-[#524322] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              <span className="text-sm font-medium text-[#B45309] dark:text-[#FCD34D]">
                模糊
              </span>
              <span className="text-[10.5px] text-[#71717A] tabular-nums truncate max-w-full">
                {previews.hard}
              </span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDailyRate('good')}
              className="min-h-[52px] px-2 rounded-xl bg-[#F0FDF4] hover:bg-[#DCFCE7] dark:bg-[#142019] dark:hover:bg-[#192920] border border-[#BBF7D0] dark:border-[#244230] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              <span className="text-sm font-medium text-[#15803D] dark:text-[#86EFAC]">
                认识
              </span>
              <span className="text-[10.5px] text-[#71717A] tabular-nums truncate max-w-full">
                {previews.good}
              </span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};
