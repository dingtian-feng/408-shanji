import React from 'react';
import { Bookmark, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { Card, CardProgress, DiagramItem, SUBJECT_META } from '../types/card';
import { CardMarkdownRenderer } from './CardMarkdownRenderer';

interface CardPreviewModalProps {
  card: Card | null;
  progress?: CardProgress;
  onClose: () => void;
  onToggleSuspend: (cardId: string) => Promise<void>;
  onToggleStar: (cardId: string) => Promise<void>;
  onOpenLightbox: (diagram: DiagramItem) => void;
}

export const CardPreviewModal: React.FC<CardPreviewModalProps> = ({
  card,
  progress,
  onClose,
  onToggleSuspend,
  onToggleStar,
  onOpenLightbox,
}) => {
  if (!card) return null;

  const isSuspended = Boolean(progress?.suspended);
  const isStarred = Boolean(progress?.starred);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="w-full max-w-[460px] max-h-[88dvh] rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] flex flex-col overflow-hidden safe-bottom">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E7EB] dark:border-[#27272A]">
          <div className="min-w-0">
            <h3
              id="preview-modal-title"
              className="text-sm font-semibold text-[#18181B] dark:text-[#EAEAEF] truncate"
            >
              {SUBJECT_META[card.subject].name} · 卡片详情
            </h3>
            <p className="text-[11px] text-[#71717A] truncate">
              {card.syllabusPath.join(' / ')}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleStar(card.id)}
              aria-label={isStarred ? '取消星标' : '加星标'}
              className={`min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center cursor-pointer ${
                isStarred
                  ? 'text-[#18181B] dark:text-[#EAEAEF]'
                  : 'text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF]'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${isStarred ? 'fill-current' : ''}`}
                strokeWidth={1.75}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭卡片详情"
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-2.5">
            <CardMarkdownRenderer content={card.front} revealAllClozes />
            {card.cardType === 'choice' && card.options && (
              <div className="space-y-1.5 pt-1">
                {card.options.map((opt) => (
                  <div
                    key={opt.label}
                    className={`px-3 py-2 rounded-lg border text-xs ${
                      opt.label === card.correctOption
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] dark:border-[#244230] dark:bg-[#142019] text-[#14532D] dark:text-[#BBF7D0]'
                        : 'border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] dark:bg-[#191B1F]'
                    }`}
                  >
                    <span className="font-semibold mr-1.5">{opt.label}.</span>
                    <CardMarkdownRenderer
                      content={opt.text}
                      compact
                      className="inline-block text-xs"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#71717A]">核心结论</div>
            <CardMarkdownRenderer content={card.backConclusion} />
          </div>

          <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#71717A]">
              王道原理解析与真题考法
            </div>
            <CardMarkdownRenderer content={card.backDetail} />
          </div>

          {card.diagrams && card.diagrams.length > 0 && (
            <div className="space-y-2">
              {card.diagrams.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onOpenLightbox(d)}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] p-2 text-left cursor-pointer"
                >
                  <img
                    src={d.url}
                    alt={d.caption || '示意图'}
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

          {progress?.note && (
            <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-3 text-xs text-[#18181B] dark:text-[#EAEAEF]">
              <span className="text-[#71717A]">我的口诀：</span>
              {progress.note}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#E5E7EB] dark:border-[#27272A]">
          <button
            type="button"
            onClick={() => onToggleSuspend(card.id)}
            className={`w-full min-h-[44px] rounded-xl text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 ${
              isSuspended
                ? 'bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214]'
                : 'bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF]'
            }`}
          >
            {isSuspended ? (
              <>
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                <span>取消标熟，恢复到日常队列</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                <span>标熟跳过（移出日常背诵）</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
