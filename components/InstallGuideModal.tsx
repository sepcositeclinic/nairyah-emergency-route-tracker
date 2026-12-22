"use client";

import React from "react";
import { Share, PlusSquare, Smartphone, X, Monitor, Laptop } from "lucide-react";

interface InstallGuideModalProps {
  open: boolean;
  isIos: boolean;
  onClose: () => void;
}

export default function InstallGuideModal({
  open,
  isIos,
  onClose,
}: InstallGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Install Nairyah-1 IPP Emergency Route Tracking
              </h2>
              <p className="text-xs text-slate-400">
                Works on iPhone, Android, Mac, Windows &amp; tablets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close install guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-300">
          <div
            className={`rounded-xl p-3.5 border ${
              isIos
                ? "bg-sky-500/10 border-sky-500/40"
                : "bg-slate-950/70 border-slate-800"
            }`}
          >
            <p className="font-semibold text-white mb-2 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-sky-400" />
              iPhone &amp; iPad (Safari)
            </p>
            <ol className="space-y-1.5 text-slate-300">
              <li className="flex items-center gap-1.5 flex-wrap">
                <span>1. Tap the</span>
                <Share className="w-3.5 h-3.5 text-sky-400 inline" />
                <strong className="text-white">Share</strong>
                <span>button in Safari&apos;s toolbar.</span>
              </li>
              <li className="flex items-center gap-1.5 flex-wrap">
                <span>2. Scroll down and tap</span>
                <PlusSquare className="w-3.5 h-3.5 text-sky-400 inline" />
                <strong className="text-white">Add to Home Screen</strong>.
              </li>
              <li>
                3. Tap <strong className="text-white">Add</strong> to place the
                Nairyah-1 ERT icon on your Home Screen.
              </li>
            </ol>
          </div>

          <div className="rounded-xl p-3.5 bg-slate-950/70 border border-slate-800">
            <p className="font-semibold text-white mb-1.5 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              Android (Chrome / Samsung Internet)
            </p>
            <p className="text-slate-300 leading-relaxed">
              Tap the <strong className="text-white">⋮</strong> menu in the top-right
              corner and choose <strong className="text-white">Add to Home screen</strong>{" "}
              or <strong className="text-white">Install app</strong>.
            </p>
          </div>

          <div className="rounded-xl p-3.5 bg-slate-950/70 border border-slate-800">
            <p className="font-semibold text-white mb-1.5 flex items-center gap-1.5">
              <Laptop className="w-4 h-4 text-violet-400" />
              Mac (Safari / Chrome)
            </p>
            <p className="text-slate-300 leading-relaxed">
              In Safari, click <strong className="text-white">File → Add to Dock</strong>.
              In Chrome, click the install icon in the right side of the address bar.
            </p>
          </div>

          <div className="rounded-xl p-3.5 bg-slate-950/70 border border-slate-800">
            <p className="font-semibold text-white mb-1.5 flex items-center gap-1.5">
              <Monitor className="w-4 h-4 text-amber-400" />
              Windows PC / Laptop (Chrome / Edge)
            </p>
            <p className="text-slate-300 leading-relaxed">
              Click the <strong className="text-white">Install</strong> icon in the
              address bar (or menu <strong className="text-white">⋮ → Save and share → Install</strong>)
              to pin Nairyah-1 IPP Emergency Route Tracking to your Desktop &amp; Taskbar.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
