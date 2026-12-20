import React, { useState } from 'react';
import { SlidersHorizontal, RotateCw, ZoomIn, AlertCircle } from 'lucide-react';

const OVERLAY_TEMPLATES = {
  'classic-side-part': {
    label: 'Classic Side Part',
    path: 'M30,85 C28,42 58,20 102,20 C148,20 174,44 170,86 C164,68 148,55 126,56 C100,58 76,46 54,58 C40,65 34,74 30,85 Z',
    fill: '#1E1B18',
  },
  'textured-crop-fade': {
    label: 'Textured Crop Fade',
    path: 'M35,80 C38,38 66,22 100,22 C136,22 162,38 165,80 L152,72 L138,80 L122,70 L106,80 L90,70 L72,80 L54,72 Z',
    fill: '#231F1D',
  },
  'classic-pompadour': {
    label: 'Classic Pompadour',
    path: 'M32,88 C24,48 52,12 104,10 C152,8 178,42 168,88 C158,64 134,50 100,50 C66,50 42,64 32,88 Z',
    fill: '#1A1715',
  },
  'beard-sculpt': {
    label: 'Beard Sculpt Guide',
    path: 'M46,120 C52,162 72,184 100,186 C128,184 148,162 154,120 C144,136 126,144 100,144 C74,144 56,136 46,120 Z',
    fill: '#2B2420',
  },
};

export default function HairstyleOverlayCanvas({ imageUrl, landmarks, templateKey = 'classic-side-part' }) {
  const [activeKey, setActiveKey] = useState(templateKey);
  const [scale, setScale] = useState(1.0);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(landmarks?.tiltDegrees || 0);
  const [opacity, setOpacity] = useState(0.82);

  const template = OVERLAY_TEMPLATES[activeKey] || OVERLAY_TEMPLATES['classic-side-part'];

  const baseTopPct = landmarks?.foreheadTop?.y ? landmarks.foreheadTop.y * 100 - 18 : 8;
  const baseLeftPct = landmarks?.foreheadTop?.x ? landmarks.foreheadTop.x * 100 : 50;

  return (
    <div className="space-y-4">
      <div className="relative w-full max-w-sm mx-auto aspect-[3/4] rounded-xl overflow-hidden bg-obsidian border border-gray-300">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt="Customer portrait for illustrative 2D hairstyle preview"
            className="w-full h-full object-cover select-none"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs">
            No photo loaded
          </div>
        )}

        <svg
          viewBox="0 0 200 200"
          style={{
            position: 'absolute',
            top: `${baseTopPct + offsetY}%`,
            left: `${baseLeftPct + offsetX}%`,
            width: '56%',
            transform: `translate(-50%, 0) scale(${scale}) rotate(${rotation}deg)`,
            opacity,
            pointerEvents: 'none',
          }}
        >
          <path d={template.path} fill={template.fill} />
        </svg>
      </div>

      {/* Mandatory SRS Section 6.3 disclaimer */}
      <div className="p-2.5 rounded-lg bg-amber/10 border border-amber/30 text-[11px] text-amber flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>Illustrative hairstyle preview; actual results may differ.</span>
      </div>

      <div className="bg-canvas rounded-xl border border-gray-200 p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(OVERLAY_TEMPLATES).map(([key, item]) => (
            <button
              type="button"
              key={key}
              onClick={() => setActiveKey(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                activeKey === key
                  ? 'bg-obsidian text-brass'
                  : 'bg-white border border-gray-200 text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-muted font-medium">
              <ZoomIn className="w-3.5 h-3.5" /> Scale ({scale.toFixed(2)}x)
            </span>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.05"
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              className="w-full accent-brass"
            />
          </label>
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-muted font-medium">
              <RotateCw className="w-3.5 h-3.5" /> Tilt ({rotation} deg)
            </span>
            <input
              type="range"
              min="-25"
              max="25"
              step="1"
              value={rotation}
              onChange={(e) => setRotation(Number(e.target.value))}
              className="w-full accent-brass"
            />
          </label>
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-muted font-medium">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Vertical Offset
            </span>
            <input
              type="range"
              min="-25"
              max="25"
              step="1"
              value={offsetY}
              onChange={(e) => setOffsetY(Number(e.target.value))}
              className="w-full accent-brass"
            />
          </label>
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-muted font-medium">
              Opacity ({Math.round(opacity * 100)}%)
            </span>
            <input
              type="range"
              min="0.3"
              max="1"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="w-full accent-brass"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
