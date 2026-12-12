import React, { useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { DiagramItem } from '../types/card';

interface LightboxModalProps {
  diagram: DiagramItem | null;
  onClose: () => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  diagram,
  onClose,
}) => {
  const [scale, setScale] = useState(1);

  if (!diagram) return null;

  const zoomIn = () => setScale((s) => Math.min(3, Number((s + 0.4).toFixed(1))));
  const zoomOut = () => setScale((s) => Math.max(0.6, Number((s - 0.4).toFixed(1))));
  const resetZoom = () => setScale(1);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex flex-col safe-top safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-label="原书插图缩放查看"
    >
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={zoomOut}
            aria-label="缩小图片"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <span className="px-2 text-xs font-mono tabular-nums text-white/80">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            aria-label="放大图片"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            aria-label="重置缩放比例"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setScale(1);
            onClose();
          }}
          aria-label="关闭看图弹窗"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
          className="transition-transform duration-150 bg-white rounded-2xl p-2 max-w-full"
        >
          <img
            src={diagram.url}
            alt={diagram.caption || '408 考点示意图'}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[70vh] object-contain rounded-xl select-none"
          />
        </div>
      </div>

      {diagram.caption && (
        <div className="px-5 pb-5 pt-2 text-center text-xs text-zinc-300 leading-relaxed">
          {diagram.caption}
        </div>
      )}
    </div>
  );
};
