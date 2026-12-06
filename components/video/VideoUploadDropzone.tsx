import React, { useRef, useState } from 'react';
import {
  Upload,
  X,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  AlertCircle,
  ShieldCheck,
  Pencil,
  Check,
  Eye,
  RefreshCw,
  HardDrive,
  Cloud
} from 'lucide-react';
import type { VideoAssetRole, VideoProjectAsset } from '../../types/video';
import { uploadVideoStudioFile } from '../../services/videoProjectService';
import { VideoCustomDropdown } from './VideoCustomDropdown';

interface VideoUploadDropzoneProps {
  projectId?: string;
  assets: VideoProjectAsset[];
  onAssetsChange: (next: VideoProjectAsset[]) => void;
  onUseAssetOnCanvas?: (asset: VideoProjectAsset) => void;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
  compact?: boolean;
}

const ROLE_OPTIONS: Array<{ value: VideoAssetRole; label: string }> = [
  { value: 'start_frame', label: 'Start Frame' },
  { value: 'end_frame', label: 'End Frame' },
  { value: 'reference_image', label: 'Reference Image' },
  { value: 'character_reference', label: 'Character Ref' },
  { value: 'style_reference', label: 'Style Ref' },
  { value: 'reference_video', label: 'Reference Video' },
  { value: 'audio_track', label: 'Audio Track' },
  { value: 'script_document', label: 'Script / Doc' }
];

export const VideoUploadDropzone: React.FC<VideoUploadDropzoneProps> = ({
  projectId,
  assets,
  onAssetsChange,
  onUseAssetOnCanvas,
  theme,
  uiStyle,
  compact = false
}) => {
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingAssetId, setReplacingAssetId] = useState<string | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [previewAsset, setPreviewAsset] = useState<VideoProjectAsset | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    const added: VideoProjectAsset[] = [];
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const asset = await uploadVideoStudioFile(file, undefined, projectId);
        added.push(asset);
      } catch (err: any) {
        errors.push(err?.message || `Failed to upload ${file.name}`);
      }
    }

    if (added.length > 0) {
      onAssetsChange([...assets, ...added]);
    }
    if (errors.length > 0) {
      setUploadError(errors.join(' '));
    }
    setIsUploading(false);
  };

  const handleReplaceFile = async (files: FileList | null) => {
    const targetId = replacingAssetId;
    setReplacingAssetId(null);
    if (!targetId || !files || files.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    try {
      const existing = assets.find((a) => a.id === targetId);
      const nextAsset = await uploadVideoStudioFile(files[0], existing?.role, projectId);
      onAssetsChange(assets.map((a) => (a.id === targetId ? { ...nextAsset, id: targetId } : a)));
    } catch (err: any) {
      setUploadError(err?.message || 'Could not replace asset.');
    } finally {
      setIsUploading(false);
    }
  };

  const updateRole = (assetId: string, role: VideoAssetRole) => {
    onAssetsChange(assets.map((a) => (a.id === assetId ? { ...a, role } : a)));
  };

  const commitRename = (assetId: string) => {
    const clean = nameDraft.trim();
    if (clean) {
      onAssetsChange(assets.map((a) => (a.id === assetId ? { ...a, name: clean.slice(0, 120) } : a)));
    }
    setEditingAssetId(null);
  };

  const removeAsset = (assetId: string) => {
    onAssetsChange(assets.filter((a) => a.id !== assetId));
  };

  const renderAssetIcon = (kind: VideoProjectAsset['kind']) => {
    if (kind === 'image') return <ImageIcon className="w-4 h-4 text-blue-400" />;
    if (kind === 'video') return <Film className="w-4 h-4 text-indigo-400" />;
    if (kind === 'audio') return <Music className="w-4 h-4 text-emerald-400" />;
    return <FileText className="w-4 h-4 text-amber-400" />;
  };

  return (
    <div style={{ fontFamily: 'var(--font-main)' }} className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.mp3,.wav,.pdf,.txt,.html,.htm"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <input
        ref={replaceInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.mp3,.wav,.pdf,.txt,.html,.htm"
        className="hidden"
        onChange={(e) => {
          void handleReplaceFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-2xl border border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center ${
          compact ? 'p-3.5' : 'p-5'
        } ${
          isDragging
            ? 'border-blue-500 bg-blue-500/[0.12]'
            : isDark
              ? 'border-white/[0.15] bg-white/[0.02] hover:border-blue-400/50 hover:bg-white/[0.04]'
              : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/40'
        }`}
      >
        <Upload className={`w-5 h-5 mb-1.5 ${isDragging ? 'text-blue-400' : 'opacity-60'}`} />
        <p className="text-xs font-semibold">
          {isUploading ? 'Validating & uploading media...' : 'Drop images, videos, audio, scripts, PDFs or click to upload'}
        </p>
        <p className={`text-[10px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          PNG, JPG, WebP, GIF, sanitized SVG, MP4, WebM, MOV, MP3, WAV, PDF, TXT, sandboxed HTML
        </p>
      </div>

      {uploadError && (
        <div className="p-2.5 rounded-xl bg-rose-500/[0.12] border border-rose-500/30 text-rose-400 text-[11px] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {assets.length > 0 && (
        <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pr-0.5">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className={`p-2.5 rounded-2xl border space-y-2 ${
                isDark ? 'border-white/[0.10] bg-white/[0.03]' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {asset.kind === 'image' && asset.previewUrl ? (
                  <img
                    src={asset.previewUrl}
                    alt={asset.name}
                    onClick={() => setPreviewAsset(asset)}
                    className="w-10 h-10 rounded-lg object-cover shrink-0 cursor-pointer hover:opacity-85"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                      isDark ? 'bg-white/[0.08] hover:bg-white/[0.14]' : 'bg-slate-100 hover:bg-slate-200'
                    }`}
                    title="Preview asset"
                  >
                    {renderAssetIcon(asset.kind)}
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {editingAssetId === asset.id ? (
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <input
                          type="text"
                          value={nameDraft}
                          autoFocus
                          onChange={(e) => setNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(asset.id);
                            if (e.key === 'Escape') setEditingAssetId(null);
                          }}
                          className={`w-full px-1.5 py-0.5 rounded text-xs outline-none border ${
                            isDark ? 'bg-black/40 border-blue-500/50 text-white' : 'bg-slate-50 border-blue-400 text-slate-900'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(asset.id)}
                          className="p-1 rounded text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                          title="Save name"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-xs font-semibold truncate">{asset.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssetId(asset.id);
                            setNameDraft(asset.name);
                          }}
                          className="p-0.5 rounded opacity-45 hover:opacity-100 cursor-pointer shrink-0"
                          title="Rename asset"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                      </>
                    )}
                    {(asset.kind === 'html' || asset.extension === '.svg') && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium shrink-0"
                        title="Untrusted markup is sanitized and isolated from the main application DOM"
                      >
                        <ShieldCheck className="w-2.5 h-2.5" /> Sandboxed
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <VideoCustomDropdown<VideoAssetRole>
                      value={asset.role}
                      onChange={(role) => updateRole(asset.id, role)}
                      options={ROLE_OPTIONS}
                      size="xs"
                      theme={theme}
                      uiStyle={uiStyle}
                      ariaLabel="Asset Role"
                    />
                    <span className="text-[10px] opacity-55">
                      {Math.max(1, Math.round(asset.sizeBytes / 1024))} KB
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded ${
                        asset.storageProvider === 'firebase'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : isDark
                            ? 'bg-white/[0.06] text-slate-400'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                      title={asset.uploadError || (asset.storageProvider === 'firebase' ? 'Synced to Firebase Storage' : 'Staged in Studio Session')}
                    >
                      {asset.storageProvider === 'firebase' ? <Cloud className="w-2.5 h-2.5" /> : <HardDrive className="w-2.5 h-2.5" />}
                      {asset.storageProvider === 'firebase' ? 'Cloud' : 'Session'}
                    </span>
                  </div>

                  {asset.uploadError && (
                    <div className="text-[10px] text-amber-400 mt-1 leading-tight">
                      {asset.uploadError}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                    title="Preview asset"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingAssetId(asset.id);
                      replaceInputRef.current?.click();
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
                    title="Replace file"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAsset(asset.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    title="Remove asset"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {onUseAssetOnCanvas && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onUseAssetOnCanvas(asset)}
                    className="px-2.5 py-1 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 text-[10px] font-semibold cursor-pointer"
                  >
                    Add to Canvas
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lightweight Asset Preview Modal */}
      {previewAsset && (
        <div
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-[250] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border p-4 space-y-3 ${
              isDark ? 'bg-[#12151e] border-white/[0.14] text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold truncate">{previewAsset.name}</div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="p-1 rounded-lg hover:bg-white/[0.10] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewAsset.kind === 'image' && previewAsset.previewUrl && (
              <img src={previewAsset.previewUrl} alt={previewAsset.name} className="w-full max-h-80 object-contain rounded-xl bg-black/40" />
            )}
            {previewAsset.kind === 'audio' && (previewAsset.previewUrl || previewAsset.mediaUrl) && (
              <audio controls src={previewAsset.previewUrl || previewAsset.mediaUrl} className="w-full" />
            )}
            {previewAsset.kind === 'video' && (previewAsset.previewUrl || previewAsset.mediaUrl) && (
              <video controls src={previewAsset.previewUrl || previewAsset.mediaUrl} className="w-full max-h-80 rounded-xl bg-black" />
            )}
            {(previewAsset.kind === 'text' || previewAsset.kind === 'pdf' || previewAsset.kind === 'html') && (
              <div className={`p-3 rounded-xl text-xs max-h-64 overflow-y-auto whitespace-pre-wrap border ${
                isDark ? 'bg-black/40 border-white/[0.10] text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}>
                {previewAsset.extractedText || 'Binary document staged for production context.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
