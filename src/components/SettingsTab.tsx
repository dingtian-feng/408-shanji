import React, { useRef, useState } from 'react';
import {
  Download,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { SUBJECT_META, Subject, UserSettings } from '../types/card';
import {
  BackupPreviewInfo,
  inspectBackupPayload,
} from '../storage/StorageAdapter';

interface SettingsTabProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onExportBackup: () => Promise<void>;
  onConfirmImportBackup: (jsonStr: string) => Promise<void>;
  onResetProgress: (scope: 'ALL' | Subject) => Promise<void>;
  onNotify: (message: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onUpdateSettings,
  onExportBackup,
  onConfirmImportBackup,
  onResetProgress,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<{
    raw: string;
    preview: BackupPreviewInfo;
  } | null>(null);
  const [resetTarget, setResetTarget] = useState<'ALL' | Subject | null>(null);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { preview } = inspectBackupPayload(text);
      setPendingBackup({ raw: text, preview });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '无法解析该备份文件');
    }
  };

  const formatLastBackup = (iso?: string) => {
    if (!iso) return '尚未导出';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '尚未导出';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes(),
    ).padStart(2, '0')}`;
  };

  const stepNewLimit = (delta: number) => {
    const next = Math.min(100, Math.max(5, settings.dailyNewLimit + delta));
    onUpdateSettings({ dailyNewLimit: next });
  };

  const stepReviewLimit = (delta: number) => {
    const next = Math.min(500, Math.max(50, settings.dailyReviewLimit + delta));
    onUpdateSettings({ dailyReviewLimit: next });
  };

  const stepRetention = (delta: number) => {
    const next = Number(
      Math.min(0.95, Math.max(0.85, settings.requestRetention + delta)).toFixed(2),
    );
    onUpdateSettings({ requestRetention: next });
  };

  return (
    <div className="px-4 pt-4 pb-24 space-y-4">
      <header>
        <h1 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-[#EAEAEF]">
          设置与备份
        </h1>
        <p className="text-xs text-[#71717A] mt-0.5">
          本地 IndexedDB 存储 · 建议定期导出备份
        </p>
      </header>

      {/* Study Parameters */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] divide-y divide-[#E5E7EB] dark:divide-[#27272A]">
        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
              每日新卡上限
            </div>
            <div className="text-xs text-[#71717A] mt-0.5">5 ~ 100 张</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepNewLimit(-5)}
              aria-label="减少每日新卡上限"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <span className="w-10 text-center text-sm font-semibold tabular-nums text-[#18181B] dark:text-[#EAEAEF]">
              {settings.dailyNewLimit}
            </span>
            <button
              type="button"
              onClick={() => stepNewLimit(5)}
              aria-label="增加每日新卡上限"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
              每日复习上限
            </div>
            <div className="text-xs text-[#71717A] mt-0.5">50 ~ 500 张</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepReviewLimit(-25)}
              aria-label="减少每日复习上限"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <span className="w-10 text-center text-sm font-semibold tabular-nums text-[#18181B] dark:text-[#EAEAEF]">
              {settings.dailyReviewLimit}
            </span>
            <button
              type="button"
              onClick={() => stepReviewLimit(25)}
              aria-label="增加每日复习上限"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
              FSRS 目标保留率
            </div>
            <div className="text-xs text-[#71717A] mt-0.5">
              范围 0.85 ~ 0.95
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepRetention(-0.01)}
              aria-label="降低目标保留率"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <span className="w-10 text-center text-sm font-semibold tabular-nums text-[#18181B] dark:text-[#EAEAEF]">
              {settings.requestRetention.toFixed(2)}
            </span>
            <button
              type="button"
              onClick={() => stepRetention(0.01)}
              aria-label="提高目标保留率"
              className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] flex items-center justify-center text-[#18181B] dark:text-[#EAEAEF] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-2.5">
          <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
            外观主题
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A]">
            {[
              { key: 'system' as const, label: '跟随系统', Icon: Monitor },
              { key: 'light' as const, label: '护眼浅色', Icon: Sun },
              { key: 'dark' as const, label: '深夜暗黑', Icon: Moon },
            ].map(({ key, label, Icon }) => {
              const active = settings.theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: key })}
                  className={`min-h-[36px] rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#FFFFFF] dark:bg-[#191B1F] text-[#18181B] dark:text-[#EAEAEF] font-semibold'
                      : 'text-[#71717A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
            进度备份与恢复
          </h2>
          <span className="text-[11px] text-[#71717A] tabular-nums">
            {formatLastBackup(settings.lastBackupAt)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onExportBackup();
              } finally {
                setBusy(false);
              }
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#1E293B] hover:bg-[#0F172A] dark:bg-[#EAEAEF] dark:hover:bg-white text-[#FFFFFF] dark:text-[#111214] text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" strokeWidth={1.75} />
            <span>一键导出进度备份 (.json)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] rounded-xl bg-[#F7F7F8] hover:bg-[#EFEFF1] dark:bg-[#111214] dark:hover:bg-[#22242A] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            <span>从 .json 文件恢复进度</span>
          </button>
        </div>
      </section>

      {/* Reset Progress */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-4 space-y-3">
        <div className="text-sm font-medium text-[#18181B] dark:text-[#EAEAEF]">
          清空学习记录
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['DS', 'CO', 'OS', 'CN'] as Subject[]).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setResetTarget(subj);
                setResetConfirmText('');
              }}
              className="min-h-[40px] px-3 rounded-xl bg-[#F7F7F8] hover:bg-[#EFEFF1] dark:bg-[#111214] dark:hover:bg-[#22242A] border border-[#E5E7EB] dark:border-[#27272A] text-xs font-medium text-[#18181B] dark:text-[#EAEAEF] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#71717A]" strokeWidth={1.75} />
              <span>重置 {SUBJECT_META[subj].shortName}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setResetTarget('ALL');
            setResetConfirmText('');
          }}
          className="w-full min-h-[42px] rounded-xl border border-[#FECACA] dark:border-[#5C2629] bg-[#FEF2F2] dark:bg-[#221618] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>清空全部学习记录（含统计与笔记）</span>
        </button>
      </section>

      {/* Import Confirmation Modal */}
      {pendingBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-5 space-y-4">
            <h3
              id="import-modal-title"
              className="text-base font-semibold text-[#18181B] dark:text-[#EAEAEF]"
            >
              确认恢复备份？
            </h3>
            <p className="text-sm text-[#71717A] leading-relaxed">
              将恢复{' '}
              <strong className="text-[#18181B] dark:text-[#EAEAEF] tabular-nums">
                {pendingBackup.preview.recordCount}
              </strong>{' '}
              条学习记录、
              <strong className="text-[#18181B] dark:text-[#EAEAEF] tabular-nums">
                {pendingBackup.preview.noteOrPatchCount}
              </strong>{' '}
              条笔记与修改补丁（覆盖当前本地进度）。
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="min-h-[42px] rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] text-sm font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onConfirmImportBackup(pendingBackup.raw);
                    setPendingBackup(null);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[42px] rounded-xl bg-[#1E293B] dark:bg-[#EAEAEF] text-[#FFFFFF] dark:text-[#111214] text-sm font-medium cursor-pointer"
              >
                确认覆盖恢复
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#191B1F] border border-[#E5E7EB] dark:border-[#27272A] p-5 space-y-4">
            <h3
              id="reset-modal-title"
              className="text-base font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
            >
              {resetTarget === 'ALL'
                ? '确认清空全部学习记录？'
                : `确认重置「${SUBJECT_META[resetTarget].name}」进度？`}
            </h3>
            <p className="text-xs text-[#71717A] leading-relaxed">
              此操作不可撤销。
              {resetTarget === 'ALL'
                ? '请输入 RESET 确认清空全部进度、统计和个人笔记。'
                : '将清空该科目的 FSRS 记忆调度与标熟状态。'}
            </p>
            {resetTarget === 'ALL' && (
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="输入 RESET 以确认"
                className="w-full h-11 px-3 rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-sm text-[#18181B] dark:text-[#EAEAEF]"
              />
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="min-h-[42px] rounded-xl bg-[#F7F7F8] dark:bg-[#111214] border border-[#E5E7EB] dark:border-[#27272A] text-[#18181B] dark:text-[#EAEAEF] text-sm font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={
                  busy || (resetTarget === 'ALL' && resetConfirmText.trim() !== 'RESET')
                }
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onResetProgress(resetTarget);
                    setResetTarget(null);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[42px] rounded-xl bg-[#B91C1C] text-white text-sm font-medium disabled:opacity-40 cursor-pointer"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
