import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  VideoAspectRatio,
  VideoModelDescriptor,
  VideoProject,
  VideoProjectAsset
} from '../../types/video';
import {
  createEmptyVideoProject,
  deleteVideoProject,
  fetchVideoModels,
  listVideoProjects,
  probeVideoModels,
  saveVideoProject,
  uploadDataUrlAsVideoAsset
} from '../../services/videoProjectService';
import { VideoStudioHome } from './VideoStudioHome';
import { VideoProjectWorkspace } from './VideoProjectWorkspace';
import { VideoModelSelectorPopover } from './VideoModelSelectorPopover';

export interface VideoStudioSeed {
  prompt?: string;
  referenceImageUrl?: string;
  seedKey: number;
}

interface VideoStudioProps {
  userId?: string | null;
  onOpenMenu: () => void;
  onSwitchToImages?: () => void;
  pendingSeed?: VideoStudioSeed | null;
  onConsumeSeed?: () => void;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
}

export const VideoStudio: React.FC<VideoStudioProps> = ({
  userId,
  onOpenMenu,
  onSwitchToImages,
  pendingSeed,
  onConsumeSeed,
  theme,
  uiStyle
}) => {
  const [models, setModels] = useState<VideoModelDescriptor[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('gemini-omni-flash-preview');
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [autoGenerateProjectId, setAutoGenerateProjectId] = useState<string | null>(null);
  const [isModelsModalOpen, setIsModelsModalOpen] = useState(false);
  const [modelsAnchorRect, setModelsAnchorRect] = useState<DOMRect | null>(null);
  const [isProbing, setIsProbing] = useState(false);

  const [seedPrompt, setSeedPrompt] = useState<string>('');
  const [seedAssets, setSeedAssets] = useState<VideoProjectAsset[]>([]);

  const loadModels = useCallback(async (refresh = false) => {
    try {
      const data = await fetchVideoModels(refresh);
      if (data.models.length > 0) {
        setModels(data.models);
        setSelectedModelId((prev) =>
          data.models.some((m) => m.id === prev) ? prev : data.models[0].id
        );
      }
    } catch (err) {
      console.warn('Could not load video models catalog:', err);
    }
  }, []);

  const loadProjects = useCallback(async () => {
    try {
      const items = await listVideoProjects(userId);
      setProjects(items);
    } catch (err) {
      console.warn('Could not load video projects:', err);
    }
  }, [userId]);

  useEffect(() => {
    void loadModels(false);
  }, [loadModels]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  // Handle cross-feature transfers from Gallery ("Use as Video Reference"), FullImagePreview, or Home suggestions
  useEffect(() => {
    if (!pendingSeed) return;
    let cancelled = false;

    const applySeed = async () => {
      setActiveProjectId(null);
      setSeedPrompt(pendingSeed.prompt || '');
      if (pendingSeed.referenceImageUrl) {
        try {
          const uploadedAsset = await uploadDataUrlAsVideoAsset(
            pendingSeed.referenceImageUrl,
            'gallery-reference.png',
            'start_frame'
          );
          if (!cancelled) {
            setSeedAssets([uploadedAsset]);
          }
        } catch (err) {
          console.warn('Could not convert reference image to video asset:', err);
        }
      } else {
        setSeedAssets([]);
      }
      if (!cancelled) {
        onConsumeSeed?.();
      }
    };

    void applySeed();
    return () => {
      cancelled = true;
    };
  }, [pendingSeed, onConsumeSeed]);

  const selectedModel = useMemo<VideoModelDescriptor>(() => {
    return (
      models.find((m) => m.id === selectedModelId) ||
      models[0] || {
        id: 'gemini-omni-flash-preview',
        name: 'Gemini Omni Flash Preview',
        version: 'Omni Preview',
        providerId: 'google-gemini',
        providerName: 'Google Gemini',
        rankingScore: 95,
        qualityTier: 'TOP',
        accessBadge: 'PAID',
        isConfigured: true,
        isVerifiedRunnable: false,
        supportedModes: ['text_to_video', 'image_to_video', 'storyboard_multi_clip'],
        supportedAspectRatios: ['16:9', '9:16'],
        supportedResolutions: ['120p', '360p', '420p', '480p', '720p', '1080p', '4k', '6k', '8k'],
        maxNativeResolution: '1080p',
        minDurationSec: 3,
        maxDurationSec: 15,
        supportsAudio: true,
        supportsReferenceImages: true,
        maxReferenceImages: 6,
        supportsFirstLastFrame: true,
        supportsExtension: true,
        supportsEditing: true,
        supportsMotionControl: true,
        supportsMultiClipOrchestration: true,
        description: 'Gemini Interactions API video generation model.',
        endpointSummary: 'ai.interactions.create',
        category: 'omni'
      }
    );
  }, [models, selectedModelId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const openModelsPopover = useCallback((anchorRect?: DOMRect) => {
    setModelsAnchorRect(anchorRect || null);
    setIsModelsModalOpen(true);
  }, []);

  const handleCreateAndOpenProject = useCallback(
    async (params: {
      prompt?: string;
      aspectRatio?: VideoAspectRatio;
      durationSec?: number;
      assets?: VideoProjectAsset[];
      autoGenerate?: boolean;
    }) => {
      const newProj = createEmptyVideoProject({
        userId,
        prompt: params.prompt,
        modelId: selectedModel.id,
        providerId: selectedModel.providerId,
        aspectRatio: params.aspectRatio || '16:9',
        resolution: '1080p',
        durationSec: params.durationSec || 60,
        initialAssets: params.assets
      });

      setProjects((prev) => [newProj, ...prev]);
      setActiveProjectId(newProj.id);
      if (params.autoGenerate) {
        setAutoGenerateProjectId(newProj.id);
      }
      setSeedPrompt('');
      setSeedAssets([]);

      try {
        await saveVideoProject(newProj);
      } catch {}
    },
    [userId, selectedModel]
  );

  const handleUpdateProject = useCallback((updated: VideoProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      if (exists) {
        return prev.map((p) => (p.id === updated.id ? updated : p));
      }
      return [updated, ...prev];
    });
    void saveVideoProject(updated);
  }, []);

  const handleDuplicateProject = useCallback(async (source: VideoProject) => {
    const now = Date.now();
    const copy: VideoProject = {
      ...source,
      id: `vp-${now}-${Math.random().toString(36).slice(2, 8)}`,
      title: `${source.title || 'UNTITLED'} COPY`,
      createdAt: now,
      updatedAt: now
    };
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    await saveVideoProject(copy);
  }, []);

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      await deleteVideoProject(userId, projectId);
    },
    [activeProjectId, userId]
  );

  const handleRunLiveProbe = useCallback(async () => {
    setIsProbing(true);
    try {
      const res = await probeVideoModels();
      if (Array.isArray(res.models) && res.models.length > 0) {
        setModels(res.models);
      }
    } catch (err) {
      console.warn('Live probe failed:', err);
    } finally {
      setIsProbing(false);
    }
  }, []);

  const handleSelectModel = useCallback(
    (model: VideoModelDescriptor) => {
      setSelectedModelId(model.id);
      if (activeProject) {
        const updated: VideoProject = {
          ...activeProject,
          modelId: model.id,
          providerId: model.providerId,
          aspectRatio: model.supportedAspectRatios.includes(activeProject.aspectRatio)
            ? activeProject.aspectRatio
            : model.supportedAspectRatios[0] || '16:9',
          updatedAt: Date.now()
        };
        handleUpdateProject(updated);
      }
    },
    [activeProject, handleUpdateProject]
  );

  return (
    <>
      {activeProject ? (
        <VideoProjectWorkspace
          project={activeProject}
          onUpdateProject={handleUpdateProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onBackHome={() => setActiveProjectId(null)}
          models={models}
          onOpenModelsModal={openModelsPopover}
          autoGenerateInitial={autoGenerateProjectId === activeProject.id}
          onConsumedAutoGenerate={() => setAutoGenerateProjectId(null)}
          theme={theme}
          uiStyle={uiStyle}
        />
      ) : (
        <VideoStudioHome
          projects={projects}
          models={models}
          selectedModel={selectedModel}
          onOpenModelsModal={openModelsPopover}
          onCreateAndOpenProject={handleCreateAndOpenProject}
          onOpenProject={(proj) => setActiveProjectId(proj.id)}
          onDeleteProject={handleDeleteProject}
          onOpenMenu={onOpenMenu}
          onSwitchToImages={onSwitchToImages}
          onRefreshCatalog={() => void loadModels(true)}
          initialPrompt={seedPrompt}
          initialAssets={seedAssets}
          theme={theme}
          uiStyle={uiStyle}
        />
      )}

      <VideoModelSelectorPopover
        isOpen={isModelsModalOpen}
        onClose={() => setIsModelsModalOpen(false)}
        anchorRect={modelsAnchorRect}
        models={models}
        selectedModelId={activeProject?.modelId || selectedModel.id}
        onSelectModel={handleSelectModel}
        onRunLiveProbe={handleRunLiveProbe}
        isProbing={isProbing}
        theme={theme}
        uiStyle={uiStyle}
      />
    </>
  );
};

export default VideoStudio;
