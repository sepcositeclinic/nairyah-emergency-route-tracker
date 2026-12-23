"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Layers, Upload, X } from "lucide-react";
import { UI_STRINGS, type UiLang } from "@/lib/i18n";
import type { SiteLayout } from "@/types/database";

interface LayoutManagerModalProps {
  open: boolean;
  layouts: SiteLayout[];
  activeLayoutId: string;
  onActivateLayout: (layoutId: string) => Promise<void>;
  onUploadLayout: (name: string, file: File) => Promise<void>;
  onClose: () => void;
  uiLang?: UiLang;
}

export default function LayoutManagerModal({
  open,
  layouts,
  activeLayoutId,
  onActivateLayout,
  onUploadLayout,
  onClose,
  uiLang = "en",
}: LayoutManagerModalProps) {
  const [name, setName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;
  const t = UI_STRINGS[uiLang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError(
        uiLang === "zh"
          ? "请选择 PNG 或 JPG 格式的厂区总图。"
          : "Please select a PNG or JPG site layout image."
      );
      return;
    }
    const layoutName =
      name.trim() || selectedFile.name.replace(/\.[^.]+$/, "");
    setUploading(true);
    setError(null);
    try {
      await onUploadLayout(layoutName, selectedFile);
      setName("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : uiLang === "zh"
          ? "上传失败。"
          : "Upload failed."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center">
              <Layers className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {t.layoutModalTitle}
              </h2>
              <p className="text-xs text-slate-400">{t.layoutModalSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-5 overflow-y-auto flex-1">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4" />
              {t.uploadNewLayout}
            </p>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.layoutNamePlaceholder}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="flex-1 text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 file:font-semibold hover:file:bg-slate-700 cursor-pointer"
              />
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? t.uploading : t.uploadActivate}
              </button>
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
          </form>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t.savedArchivedLayouts} ({layouts.length})
            </p>
            {layouts.map((layout) => {
              const isActive = layout.id === activeLayoutId;
              return (
                <div
                  key={layout.id}
                  className={`rounded-xl p-3 border flex items-center justify-between gap-3 ${
                    isActive
                      ? "bg-emerald-500/10 border-emerald-500/40"
                      : "bg-slate-950/60 border-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={layout.image_url}
                      alt={layout.name}
                      className="w-16 h-10 object-cover rounded-lg border border-slate-700 shrink-0 bg-slate-900"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {layout.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {t.byLabel} {layout.uploaded_by_email} •{" "}
                        {new Date(layout.created_at).toLocaleDateString(
                          uiLang === "zh" ? "zh-CN" : undefined
                        )}
                      </p>
                    </div>
                  </div>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.activeBadge}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onActivateLayout(layout.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {t.setActive}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
