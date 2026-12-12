import React, { useEffect, useState } from 'react';
import { Eye, Pencil, RotateCcw, X } from 'lucide-react';
import {
  Card,
  CardPatch,
  ChoiceOption,
  SyllabusTag,
} from '../types/card';
import { CardMarkdownRenderer } from './CardMarkdownRenderer';

interface QuickEditModalProps {
  open: boolean;
  originalCard: Card | null;
  currentCard: Card | null;
  hasCustomPatch: boolean;
  onClose: () => void;
  onSavePatch: (patch: CardPatch) => Promise<void>;
  onResetToOfficial: () => Promise<void>;
}

export const QuickEditModal: React.FC<QuickEditModalProps> = ({
  open,
  originalCard,
  currentCard,
  hasCustomPatch,
  onClose,
  onSavePatch,
  onResetToOfficial,
}) => {
  const [previewMode, setPreviewMode] = useState(false);
  const [front, setFront] = useState('');
  const [backConclusion, setBackConclusion] = useState('');
  const [backDetail, setBackDetail] = useState('');
  const [syllabusTag, setSyllabusTag] = useState<SyllabusTag>('core');
  const [options, setOptions] = useState<ChoiceOption[]>([]);
  const [correctOption, setCorrectOption] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && currentCard) {
      setPreviewMode(false);
      setFront(currentCard.front);
      setBackConclusion(currentCard.backConclusion);
      setBackDetail(currentCard.backDetail);
      setSyllabusTag(currentCard.syllabusTag);
      setOptions(currentCard.options ? currentCard.options.map((o) => ({ ...o })) : []);
      setCorrectOption(currentCard.correctOption ?? 'A');
    }
  }, [open, currentCard]);

  if (!open || !currentCard || !originalCard) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const patch: CardPatch = {
        front,
        backConclusion,
        backDetail,
        syllabusTag,
      };
      if (currentCard.cardType === 'choice') {
        patch.options = options;
        patch.correctOption = correctOption;
      }
      await onSavePatch(patch);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-edit-title"
    >
      <div className="w-full max-w-[460px] max-h-[90dvh] rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] flex flex-col overflow-hidden safe-bottom">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E7EB] dark:border-[#27272A]">
          <h3
            id="quick-edit-title"
            className="text-sm font-semibold text-[#18181B] dark:text-[#EAEAEF]"
          >
            快速编辑卡片
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] flex items-center gap-1 cursor-pointer"
            >
              {previewMode ? (
                <>
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>编辑</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>预览</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭编辑弹窗"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#EAEAEF] cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {previewMode ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 space-y-2">
                <div className="text-[11px] text-[#71717A]">正面预览</div>
                <CardMarkdownRenderer content={front} revealAllClozes />
                {currentCard.cardType === 'choice' && options.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    {options.map((opt) => (
                      <div
                        key={opt.label}
                        className={`px-3 py-2 rounded-lg border text-xs ${
                          opt.label === correctOption
                            ? 'border-[#BBF7D0] bg-[#F0FDF4] dark:border-[#244230] dark:bg-[#142019]'
                            : 'border-[#E5E7EB] dark:border-[#27272A] bg-[#FFFFFF] dark:bg-[#191B1F]'
                        }`}
                      >
                        <span className="font-semibold mr-2">{opt.label}.</span>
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
              <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 space-y-1.5">
                <div className="text-[11px] text-[#71717A]">核心结论预览</div>
                <CardMarkdownRenderer content={backConclusion} />
              </div>
              <div className="rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-3.5 space-y-1.5">
                <div className="text-[11px] text-[#71717A]">原理解析预览</div>
                <CardMarkdownRenderer content={backDetail} />
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#71717A]">
                  考纲属性标签
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A]">
                  {[
                    { key: 'core' as const, label: '考纲核心' },
                    { key: 'new' as const, label: '考纲新增' },
                    { key: 'extension' as const, label: '王道拓展' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSyllabusTag(item.key)}
                      className={`min-h-[34px] rounded-lg text-xs cursor-pointer ${
                        syllabusTag === item.key
                          ? 'bg-[#FFFFFF] dark:bg-[#191B1F] text-[#18181B] dark:text-[#EAEAEF] font-semibold'
                          : 'text-[#71717A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-front"
                  className="block text-xs font-medium text-[#71717A]"
                >
                  正面题干（支持 Markdown / $LaTeX$ / {"{{c1::填空}}"}）
                </label>
                <textarea
                  id="edit-front"
                  rows={4}
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  className="w-full rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-2.5 text-sm text-[#18181B] dark:text-[#EAEAEF] focus:outline-none focus:border-[#1E293B]"
                />
              </div>

              {currentCard.cardType === 'choice' && options.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#71717A]">
                      选项与正确答案
                    </span>
                    <div className="flex items-center gap-1">
                      {(['A', 'B', 'C', 'D'] as const).map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setCorrectOption(lbl)}
                          className={`w-7 h-7 rounded-md text-xs font-semibold cursor-pointer ${
                            correctOption === lbl
                              ? 'bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214]'
                              : 'bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#71717A]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  {options.map((opt, idx) => (
                    <div key={opt.label} className="flex items-center gap-2">
                      <span className="text-xs font-semibold w-5 text-[#71717A]">
                        {opt.label}.
                      </span>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = { ...opt, text: e.target.value };
                          setOptions(next);
                        }}
                        className="flex-1 h-9 px-2.5 rounded-lg bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-xs text-[#18181B] dark:text-[#EAEAEF]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="edit-conclusion"
                  className="block text-xs font-medium text-[#71717A]"
                >
                  核心结论 / 陷阱直击
                </label>
                <textarea
                  id="edit-conclusion"
                  rows={3}
                  value={backConclusion}
                  onChange={(e) => setBackConclusion(e.target.value)}
                  className="w-full rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-2.5 text-sm text-[#18181B] dark:text-[#EAEAEF] focus:outline-none focus:border-[#1E293B]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-detail"
                  className="block text-xs font-medium text-[#71717A]"
                >
                  王道原理解析与真题考法
                </label>
                <textarea
                  id="edit-detail"
                  rows={5}
                  value={backDetail}
                  onChange={(e) => setBackDetail(e.target.value)}
                  className="w-full rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] p-2.5 text-sm text-[#18181B] dark:text-[#EAEAEF] focus:outline-none focus:border-[#1E293B]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#E5E7EB] dark:border-[#27272A] flex items-center justify-between gap-2.5">
          {hasCustomPatch ? (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onResetToOfficial();
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="min-h-[42px] px-3 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>还原官方原版</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#71717A]">
              修改仅存于本地补丁
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[42px] px-6 rounded-xl bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214] text-sm font-medium cursor-pointer"
          >
            保存修改
          </button>
        </div>
      </div>
    </div>
  );
};
