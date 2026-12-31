import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  Grid,
  Heart,
  Image as ImageIcon,
  LayoutTemplate,
  Link as LinkIcon,
  Loader2,
  MessageSquare,
  Monitor,
  Palette,
  Play,
  Redo2,
  Send,
  Settings,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorProjectsApi,
  type GalleryCoverStyle,
  type GalleryDesignDto,
  type GalleryDesignUpdateDto,
  type GalleryGridStyle,
  type GallerySceneHeaderStyle,
  type ProjectAssetDto,
  type ProjectCommentDto,
  type ProjectDetail,
  type ProjectFolderDto,
  type ProjectShareDto,
} from '@cabmora/api-client';
import { Modal } from '@cabmora/ui';
import {
  COLOR_PALETTES,
  DEFAULT_CUSTOM_COLORS,
  DEFAULT_GALLERY_DESIGN,
  LOOK_AND_FEEL_PRESETS,
} from '@/shared/gallery/galleryDesignPresets';
import { GalleryCanvasPreview } from '@/shared/gallery/GalleryCanvasPreview';
import { inferMediaContentType, isVideo } from '@/shared/media';

type GalleryStep = 'details' | 'media' | 'design' | 'setup' | 'share';

const STEPS: { id: GalleryStep; label: string; icon: typeof Sliders }[] = [
  { id: 'details', label: 'Details', icon: Sliders },
  { id: 'media', label: 'Photos & Media', icon: ImageIcon },
  { id: 'design', label: 'Design', icon: Palette },
  { id: 'setup', label: 'Gallery Setup', icon: Settings },
  { id: 'share', label: 'Share', icon: Share2 },
];

const TEMPLATE_STORAGE_KEY = 'cabmora_saved_gallery_template_v1';

interface UploadProgressItem {
  id: string;
  name: string;
  progress: number;
  status: 'hashing' | 'uploading' | 'finishing' | 'done' | 'failed';
  error?: string;
}

async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function uploadPart(url: string, blob: Blob): Promise<string> {
  const isCrossOrigin = /^https?:\/\//i.test(url);
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'PUT',
        body: blob,
        credentials: isCrossOrigin ? 'omit' : 'same-origin',
      });
      if (!res.ok) throw new Error(`Upload rejected (${res.status})`);
      const etag = res.headers.get('ETag');
      if (!etag && isCrossOrigin) {
        throw new Error(
          'Cloudflare R2 CORS is missing ExposeHeaders: ["ETag"]. Add ETag to your R2 bucket CORS rule.',
        );
      }
      return etag || `"part-${attempt}"`;
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
  throw new Error('Upload failed');
}

interface ProjectGalleryStudioProps {
  project: ProjectDetail;
  comments: ProjectCommentDto[];
  onProjectUpdated?: () => Promise<void> | void;
  onNotify?: (message: string) => void;
}

export function ProjectGalleryStudio({
  project,
  comments,
  onProjectUpdated,
  onNotify,
}: ProjectGalleryStudioProps) {
  const [step, setStep] = useState<GalleryStep>('design');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [playingVideoAssetId, setPlayingVideoAssetId] = useState<string | null>(null);
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);

  const [design, setDesign] = useState<GalleryDesignUpdateDto>({
    ...DEFAULT_GALLERY_DESIGN,
    gallery_title: project.title,
    event_date_label: project.event_date
      ? new Date(project.event_date).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      : '',
  });
  const [history, setHistory] = useState<GalleryDesignUpdateDto[]>([]);
  const [future, setFuture] = useState<GalleryDesignUpdateDto[]>([]);
  const [dirty, setDirty] = useState(false);
  const [savingDesign, setSavingDesign] = useState(false);

  const [assets, setAssets] = useState<ProjectAssetDto[]>([]);
  const [folders, setFolders] = useState<ProjectFolderDto[]>([]);
  const [shares, setShares] = useState<ProjectShareDto[]>([]);
  const [favoriteCounts, setFavoriteCounts] = useState<Record<string, number>>({});
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Photos & Scenes management
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [activeFolderFilter, setActiveFolderFilter] = useState<string>('all');
  const [newSceneName, setNewSceneName] = useState('');
  const [creatingScene, setCreatingScene] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Gallery Setup toggles (synced with Project + GalleryDesign + ProjectSettings)
  const [disableScreenshots, setDisableScreenshots] = useState(true);
  const [enableWatermark, setEnableWatermark] = useState(
    project.watermark_policy !== 'never',
  );
  const [allowDownloads, setAllowDownloads] = useState(project.allow_downloads);
  const [allowSharing, setAllowSharing] = useState(project.allow_client_sharing);
  const [savingSetup, setSavingSetup] = useState(false);

  // Share & Send to Client state
  const [shareLabel, setShareLabel] = useState(
    project.customer_name ? `${project.customer_name} Gallery` : 'Client Gallery',
  );
  const [sendNote, setSendNote] = useState('');
  const [releaseAllOnSend, setReleaseAllOnSend] = useState(true);
  const [sendingToClient, setSendingToClient] = useState(false);
  const [latestShareUrl, setLatestShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Direct Share Selected Gallery Media to Community Wall & Bulk Delete
  const [selectedCommunityIds, setSelectedCommunityIds] = useState<string[]>([]);
  const [brokenAssetIds, setBrokenAssetIds] = useState<Record<string, boolean>>({});
  const [communityShareModalOpen, setCommunityShareModalOpen] = useState(false);
  const [communityShareCaption, setCommunityShareCaption] = useState('');
  const [publishingToCommunity, setPublishingToCommunity] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [bulkDeleteProgress, setBulkDeleteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  // Reset selection & broken state whenever switching projects
  useEffect(() => {
    setSelectedCommunityIds([]);
    setBrokenAssetIds({});
  }, [project.id]);

  // Keep selection strictly pruned to assets that currently exist in this project
  const validSelectedIds = useMemo(() => {
    const existingIds = new Set(assets.map((a) => a.id));
    return selectedCommunityIds.filter((id) => existingIds.has(id));
  }, [assets, selectedCommunityIds]);

  const toggleSelectForCommunity = (assetId: string) => {
    setSelectedCommunityIds((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId],
    );
  };

  const openCommunityShareModal = () => {
    if (validSelectedIds.length === 0) return;
    setCommunityShareCaption((prev) =>
      prev.trim()
        ? prev
        : `Sharing selected highlights from "${project.title}"${project.location ? ` in ${project.location}` : ''}.`,
    );
    setCommunityShareModalOpen(true);
  };

  const handlePublishSelectedToCommunity = async (e: FormEvent) => {
    e.preventDefault();
    if (validSelectedIds.length === 0 || publishingToCommunity) return;
    setPublishingToCommunity(true);
    setError(null);
    try {
      const selectedAssets = assets.filter((a) => validSelectedIds.includes(a.id));
      const videoCount = selectedAssets.filter((a) => isVideo(a)).length;
      const photoCount = selectedAssets.length - videoCount;
      const summaryParts: string[] = [];
      if (photoCount > 0) summaryParts.push(`${photoCount} Photo${photoCount === 1 ? '' : 's'}`);
      if (videoCount > 0) summaryParts.push(`${videoCount} Video${videoCount === 1 ? '' : 's'}`);
      await collaborationApi.shareCompletedJobToCommunity({
        project_id: project.id,
        project_title: project.title,
        project_type: project.event_type || 'Editorial',
        client_name: project.customer_name || 'Studio Client',
        location: project.location || '',
        deliverables_summary: `${summaryParts.join(' & ')} • Selected from Gallery`,
        caption:
          communityShareCaption.trim() ||
          `Sharing ${selectedAssets.length} selected highlight${selectedAssets.length === 1 ? '' : 's'} from "${project.title}".`,
        asset_ids: validSelectedIds,
      });
      setCommunityShareModalOpen(false);
      setSelectedCommunityIds([]);
      setCommunityShareCaption('');
      notify(
        `Shared ${selectedAssets.length} selected gallery item${selectedAssets.length === 1 ? '' : 's'} directly to the Community Wall!`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not share selected media to the Community Wall.',
      );
    } finally {
      setPublishingToCommunity(false);
    }
  };

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const loadGalleryData = useCallback(async () => {
    try {
      const [designDto, settingsDto, assetRows, folderRows, shareRows, favRes] = await Promise.all([
        collaborationApi.getProjectGalleryDesign(project.id).catch(() => null),
        collaborationApi.getProjectSettings(project.id).catch(() => null),
        collaborationApi.listProjectAssets(project.id).catch(() => []),
        collaborationApi.listProjectFolders(project.id).catch(() => []),
        collaborationApi.listProjectShares(project.id).catch(() => []),
        collaborationApi.listProjectFavorites(project.id).catch(() => null),
      ]);
      if (designDto) {
        const { project_id: _pid, ...rest } = designDto as GalleryDesignDto;
        setDesign(rest);
      }
      if (settingsDto) {
        setDisableScreenshots(settingsDto.disable_screenshots !== false);
        setEnableWatermark(settingsDto.enable_watermarks !== false);
      }
      setAssets(assetRows);
      setBrokenAssetIds({});
      const validIds = new Set(assetRows.map((a) => a.id));
      setSelectedCommunityIds((prev) => prev.filter((id) => validIds.has(id)));
      setFolders(folderRows);
      setShares(shareRows);
      if (favRes?.favorite_counts) {
        setFavoriteCounts(favRes.favorite_counts);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load gallery data.');
    } finally {
      setLoadingData(false);
    }
  }, [project.id]);

  const lastAssetRefreshRef = useRef<number>(0);

  const refreshAssetUrls = useCallback(() => {
    const now = Date.now();
    if (now - lastAssetRefreshRef.current < 10_000) return;
    lastAssetRefreshRef.current = now;
    void collaborationApi
      .listProjectAssets(project.id)
      .then((fresh) => setAssets(fresh))
      .catch(() => undefined);
  }, [project.id]);

  useEffect(() => {
    void loadGalleryData();
  }, [loadGalleryData]);

  // Keep presigned media URLs fresh during long editing sessions or after tab sleep/wake
  useEffect(() => {
    const timer = window.setInterval(() => {
      void collaborationApi
        .listProjectAssets(project.id)
        .then(setAssets)
        .catch(() => undefined);
    }, 10 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshAssetUrls();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [project.id, refreshAssetUrls]);

  // Poll briefly if any uploaded photos are still rendering watermarked previews
  const hasPendingPreviews = useMemo(
    () => assets.some((a) => a.preview_pending),
    [assets],
  );
  useEffect(() => {
    if (!hasPendingPreviews) return;
    const timer = window.setInterval(() => {
      void collaborationApi
        .listProjectAssets(project.id)
        .then(setAssets)
        .catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasPendingPreviews, project.id]);

  const patchDesign = (partial: Partial<GalleryDesignUpdateDto>) => {
    setHistory((prev) => [...prev.slice(-19), design]);
    setFuture([]);
    setDesign((prev) => ({ ...prev, ...partial }));
    setDirty(true);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1]!;
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [design, ...prev]);
    setDesign(previous);
    setDirty(true);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0]!;
    setFuture((prev) => prev.slice(1));
    setHistory((prev) => [...prev, design]);
    setDesign(next);
    setDirty(true);
  };

  const saveDesignToServer = async (override?: GalleryDesignUpdateDto) => {
    setSavingDesign(true);
    try {
      const payload = override ?? design;
      const saved = await collaborationApi.updateProjectGalleryDesign(project.id, payload);
      const { project_id: _pid, ...rest } = saved;
      setDesign(rest);
      setDirty(false);
      notify('Gallery design saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save gallery design.');
    } finally {
      setSavingDesign(false);
    }
  };

  const handleContinue = async () => {
    if (dirty) {
      await saveDesignToServer();
    }
    const order: GalleryStep[] = ['details', 'media', 'design', 'setup', 'share'];
    const idx = order.indexOf(step);
    if (idx < order.length - 1) {
      setStep(order[idx + 1]!);
    }
  };

  const handleSaveAsTemplate = () => {
    try {
      window.localStorage.setItem(
        TEMPLATE_STORAGE_KEY,
        JSON.stringify({
          look_and_feel: design.look_and_feel,
          color_palette: design.color_palette,
          custom_colors: design.custom_colors,
          cover_style: design.cover_style,
          scene_header_style: design.scene_header_style,
          grid_style: design.grid_style,
        }),
      );
      notify('Saved current gallery design as your reusable studio template.');
    } catch {
      notify('Could not save template locally.');
    }
  };

  const handleApplySavedTemplate = () => {
    try {
      const raw = window.localStorage.getItem(TEMPLATE_STORAGE_KEY);
      if (!raw) {
        notify('No saved gallery template found yet.');
        return;
      }
      const parsed = JSON.parse(raw) as Partial<GalleryDesignUpdateDto>;
      patchDesign(parsed);
      notify('Applied your saved gallery template.');
    } catch {
      notify('Could not load saved template.');
    }
  };

  // Real multipart upload to project assets
  const handleFilesChosen = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const targetFolder = activeFolderFilter !== 'all' && activeFolderFilter !== 'unfiled' ? activeFolderFilter : null;

    const queued: UploadProgressItem[] = files.map((f) => ({
      id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      progress: 5,
      status: 'hashing',
    }));
    setUploads((prev) => [...queued, ...prev]);

    const uploadedAssetIds: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i]!;
      const item = queued[i]!;
      const updateItem = (patch: Partial<UploadProgressItem>) =>
        setUploads((prev) => prev.map((u) => (u.id === item.id ? { ...u, ...patch } : u)));

      try {
        updateItem({ status: 'hashing', progress: 15 });
        const contentHash = await computeSha256Hex(file);
        const reqBody = {
          content_hash: contentHash,
          filename: file.name,
          content_type: inferMediaContentType(file),
          byte_size: file.size,
        };
        const auth = await collaborationApi.requestProjectUpload(project.id, reqBody);
        let finalAsset = auth.asset;
        if (!finalAsset && auth.ticket) {
          updateItem({ status: 'uploading', progress: 35 });
          const etags: string[] = [];
          for (let part = 0; part < auth.ticket.part_urls.length; part += 1) {
            const chunk = file.slice(
              part * auth.ticket.part_size,
              (part + 1) * auth.ticket.part_size,
            );
            const etag = await uploadPart(auth.ticket.part_urls[part]!, chunk);
            etags.push(etag);
            updateItem({
              progress: 35 + Math.round(((part + 1) / auth.ticket.part_urls.length) * 55),
            });
          }
          updateItem({ status: 'finishing', progress: 95 });
          finalAsset = await collaborationApi.confirmProjectUpload(project.id, {
            ...reqBody,
            upload_id: auth.ticket.upload_id,
            etags,
          });
        }
        if (finalAsset) {
          uploadedAssetIds.push(finalAsset.id);
        }
        updateItem({ status: 'done', progress: 100 });
      } catch (err) {
        updateItem({
          status: 'failed',
          error: err instanceof ApiError ? err.message : (err as Error).message,
        });
      }
    }

    if (targetFolder && uploadedAssetIds.length > 0) {
      await collaborationApi
        .fileProjectAssets(project.id, uploadedAssetIds, targetFolder)
        .catch(() => undefined);
    }

    await loadGalleryData();
    if (uploadedAssetIds.length > 0) {
      notify(
        `Uploaded ${uploadedAssetIds.length} ${uploadedAssetIds.length === 1 ? 'file' : 'files'} to the gallery.`,
      );
    }
  };

  const handleCreateScene = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSceneName.trim();
    if (!trimmed) return;
    setCreatingScene(true);
    try {
      const created = await collaborationApi.createProjectFolder(project.id, trimmed);
      setFolders((prev) => [...prev, created]);
      setNewSceneName('');
      notify(`Scene "${created.name}" created.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create scene.');
    } finally {
      setCreatingScene(false);
    }
  };

  const handleDeleteScene = async (folderId: string) => {
    try {
      await collaborationApi.deleteProjectFolder(project.id, folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      if (activeFolderFilter === folderId) setActiveFolderFilter('all');
      await loadGalleryData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove scene.');
    }
  };

  const handleAssignAssetScene = async (assetId: string, folderId: string | null) => {
    try {
      await collaborationApi.fileProjectAssets(project.id, [assetId], folderId);
      setAssets((prev) =>
        prev.map((a) => (a.id === assetId ? { ...a, folder_id: folderId } : a)),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not move photo.');
    }
  };

  const handleToggleReleaseAsset = async (asset: ProjectAssetDto) => {
    try {
      await collaborationApi.releaseProjectAssets(project.id, [asset.id], !asset.released);
      setAssets((prev) =>
        prev.map((a) => (a.id === asset.id ? { ...a, released: !asset.released } : a)),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update photo visibility.');
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      await collaborationApi.deleteProjectAsset(project.id, assetId);
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      setSelectedCommunityIds((prev) => prev.filter((id) => id !== assetId));
      if (design.cover_asset_id === assetId) {
        patchDesign({ cover_asset_id: null });
      }
      notify('Photo removed from gallery.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete photo.');
    }
  };

  const handleBulkDeleteSelected = async () => {
    const idsToDelete = [...validSelectedIds];
    if (idsToDelete.length === 0 || deletingBulk) return;
    setDeletingBulk(true);
    setBulkDeleteProgress({ done: 0, total: idsToDelete.length });
    setError(null);

    const deletedIds: string[] = [];
    let failedCount = 0;
    const BATCH_SIZE = 5;

    try {
      for (let i = 0; i < idsToDelete.length; i += BATCH_SIZE) {
        const batch = idsToDelete.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((assetId) => collaborationApi.deleteProjectAsset(project.id, assetId)),
        );
        results.forEach((res, idx) => {
          if (res.status === 'fulfilled') {
            deletedIds.push(batch[idx]!);
          } else {
            failedCount += 1;
          }
        });
        setBulkDeleteProgress({
          done: Math.min(i + batch.length, idsToDelete.length),
          total: idsToDelete.length,
        });
      }

      if (deletedIds.length > 0) {
        const deletedSet = new Set(deletedIds);
        setAssets((prev) => prev.filter((a) => !deletedSet.has(a.id)));
        setSelectedCommunityIds((prev) => prev.filter((id) => !deletedSet.has(id)));
        if (design.cover_asset_id && deletedSet.has(design.cover_asset_id)) {
          patchDesign({ cover_asset_id: null });
        }
      }

      setConfirmBulkDeleteOpen(false);
      await Promise.all([loadGalleryData(), onProjectUpdated?.()]);

      if (failedCount > 0) {
        setError(
          `Deleted ${deletedIds.length} item${deletedIds.length === 1 ? '' : 's'}, but ${failedCount} could not be deleted.`,
        );
      } else {
        notify(
          `Deleted ${deletedIds.length} ${deletedIds.length === 1 ? 'item' : 'items'} from the gallery.`,
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete selected media.');
    } finally {
      setDeletingBulk(false);
      setBulkDeleteProgress(null);
    }
  };

  const handleSaveSetup = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSetup(true);
    try {
      const currentSettings = await collaborationApi
        .getProjectSettings(project.id)
        .catch(() => null);
      await Promise.all([
        collaborationApi.updateProjectGalleryDesign(project.id, design),
        collaborationApi.updateProjectSettings(project.id, {
          privacy_level: currentSettings?.privacy_level ?? 'Client & Team Only',
          access_password: currentSettings?.access_password ?? '',
          expiration_date: currentSettings?.expiration_date ?? '',
          disable_screenshots: disableScreenshots,
          enable_watermarks: enableWatermark,
          allow_downloads: allowDownloads,
          download_quality: currentSettings?.download_quality ?? 'Original High-Res',
          pin_protected: currentSettings?.pin_protected ?? false,
          pin_code: currentSettings?.pin_code ?? '',
          allow_commenting: design.allow_guest_comments,
          allow_proofing_notes: currentSettings?.allow_proofing_notes ?? true,
          require_client_auth: currentSettings?.require_client_auth ?? true,
          allow_sharing: allowSharing,
          allow_guest_reshare: currentSettings?.allow_guest_reshare ?? true,
          show_social_share: currentSettings?.show_social_share ?? false,
          assigned_team_member_ids: currentSettings?.assigned_team_member_ids ?? [],
        }),
        creatorProjectsApi.updateProject(project.id, {
          watermark_policy: enableWatermark ? 'until_paid' : 'never',
          allow_downloads: allowDownloads,
          allow_client_sharing: allowSharing,
        }),
      ]);
      setDirty(false);
      await onProjectUpdated?.();
      notify('Gallery setup & screenshot protection saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save gallery setup.');
    } finally {
      setSavingSetup(false);
    }
  };

  const handleSendGalleryToClient = async (e: FormEvent) => {
    e.preventDefault();
    setSendingToClient(true);
    setError(null);
    try {
      // Save latest design first so the client link immediately reflects every tweak
      await collaborationApi.updateProjectGalleryDesign(project.id, {
        ...design,
        status: 'live',
      });
      const res = await collaborationApi.sendGalleryToClient(project.id, {
        release_all: releaseAllOnSend,
        share_label: shareLabel.trim() || 'Client Gallery',
        message: sendNote.trim(),
      });
      setDesign((prev) => ({ ...prev, status: 'live' }));
      setDirty(false);
      setLatestShareUrl(res.share_url);
      await Promise.all([loadGalleryData(), onProjectUpdated?.()]);
      notify(
        `Gallery published live and sent to ${project.customer_name || 'your client'}! (${res.released_count} photo${res.released_count === 1 ? '' : 's'} released)`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send gallery to client.');
    } finally {
      setSendingToClient(false);
    }
  };

  const handleCreateQuickShareLink = async () => {
    try {
      const issued = await collaborationApi.createProjectShare(
        project.id,
        shareLabel.trim() || 'Gallery Share',
        null,
      );
      setLatestShareUrl(issued.url);
      await loadGalleryData();
      notify('New share link created.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create share link.');
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      await collaborationApi.revokeProjectShare(project.id, shareId);
      await loadGalleryData();
      notify('Share link revoked.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not revoke share link.');
    }
  };

  const handleCopyUrl = (url: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
    notify('Gallery link copied to clipboard.');
  };

  const commentCountsByAsset = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of comments) {
      if (c.asset_id) counts[c.asset_id] = (counts[c.asset_id] ?? 0) + 1;
    }
    return counts;
  }, [comments]);

  const previewPhotos = useMemo(
    () =>
      assets.map((a) => ({
        id: a.id,
        filename: a.filename,
        url: a.url,
        content_type: a.content_type,
        folder_id: a.folder_id,
        commentCount: commentCountsByAsset[a.id] ?? 0,
      })),
    [assets, commentCountsByAsset],
  );

  const filteredAssets = useMemo(() => {
    if (activeFolderFilter === 'all') return assets;
    if (activeFolderFilter === 'unfiled') return assets.filter((a) => !a.folder_id);
    return assets.filter((a) => a.folder_id === activeFolderFilter);
  }, [assets, activeFolderFilter]);

  const validSelectedSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
  const allFilteredSelected =
    filteredAssets.length > 0 && filteredAssets.every((a) => validSelectedSet.has(a.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredAssets.map((a) => a.id));
      setSelectedCommunityIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedCommunityIds((prev) => {
        const merged = new Set(prev);
        for (const a of filteredAssets) merged.add(a.id);
        return Array.from(merged);
      });
    }
  };

  const unreleasedCount = assets.filter((a) => !a.released).length;
  const coverAsset =
    assets.find((a) => a.id === design.cover_asset_id) ??
    assets.find((a) => a.url) ??
    null;
  const coverThumbUrl = coverAsset?.url ?? null;
  const playingVideoAsset = playingVideoAssetId
    ? assets.find((a) => a.id === playingVideoAssetId) ?? null
    : null;

  return (
    <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden shadow-sm">
      {error && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 text-red-800 px-5 py-3 text-[13px] flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-[12px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3-Column Pic-Time Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[215px_360px_1fr] min-h-[720px]">
        {/* ── COLUMN 1: LEFT STEP SIDEBAR ── */}
        <aside className="bg-canvas/70 border-b lg:border-b-0 lg:border-r border-ink/10 flex flex-col justify-between p-5">
          <div className="space-y-6">
            {/* Project title & Offline / Live status pill */}
            <div className="space-y-1.5">
              <div className="font-serif text-[19px] font-semibold text-ink leading-snug truncate">
                {design.gallery_title || project.title}
              </div>
              <button
                type="button"
                onClick={() =>
                  void saveDesignToServer({
                    ...design,
                    status: design.status === 'live' ? 'offline' : 'live',
                  })
                }
                className="inline-flex items-center gap-1.5 text-[12px] text-ink/60 hover:text-ink transition-colors cursor-pointer"
              >
                {design.status === 'live' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="font-medium text-emerald-700">Live</span>
                  </>
                ) : (
                  <>
                    <EyeOff size={13} />
                    <span>Offline</span>
                  </>
                )}
              </button>
            </div>

            {/* Step Nav */}
            <nav className="space-y-1">
              {STEPS.map((s) => {
                const Icon = s.icon;
                const active = step === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-[13.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer border-l-2 ${
                      active
                        ? 'border-ink bg-white text-ink font-semibold shadow-xs'
                        : 'border-transparent text-ink/60 hover:text-ink hover:bg-white/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon size={15} className={active ? 'text-gold-deep' : 'text-ink/45'} />
                      <span>{s.label}</span>
                    </span>
                    {s.id === 'media' && assets.length > 0 && (
                      <span className="text-[11px] text-ink/50 tabular-nums">{assets.length}</span>
                    )}
                    {s.id === 'share' && shares.filter((sh) => sh.active).length > 0 && (
                      <span className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                        {shares.filter((sh) => sh.active).length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Sidebar Actions (Exact Pic-Time pattern) */}
          <div className="pt-6 mt-6 border-t border-ink/10 space-y-2.5">
            {dirty && (
              <button
                type="button"
                disabled={savingDesign}
                onClick={() => void saveDesignToServer()}
                className="w-full py-2 px-3 rounded-lg bg-gold text-ink text-[12.5px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingDesign ? 'Saving changes…' : 'Save Design Changes'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleContinue()}
              className="w-full py-2.5 px-4 rounded-lg border border-ink/25 bg-white text-ink text-[13px] font-medium hover:border-ink transition-colors cursor-pointer"
            >
              {step === 'share' ? 'Save & Finish' : 'Continue'}
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
            >
              Preview gallery
            </button>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleSaveAsTemplate}
                className="text-[11.5px] text-ink/60 hover:text-ink underline underline-offset-2 cursor-pointer"
              >
                Save gallery as template
              </button>
            </div>
          </div>
        </aside>

        {/* ── COLUMN 2: CENTER STEP CONFIGURATION PANEL ── */}
        <section className="p-6 border-b lg:border-b-0 lg:border-r border-ink/10 overflow-y-auto max-h-[820px] bg-white">
          {/* STEP 1: DETAILS */}
          {step === 'details' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Gallery Details</h2>
                <p className="text-[12.5px] text-ink/55 mt-0.5">
                  Configure what your customer sees on the gallery cover and header.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Gallery Title
                  </label>
                  <input
                    type="text"
                    value={design.gallery_title}
                    onChange={(e) => patchDesign({ gallery_title: e.target.value })}
                    placeholder={project.title}
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] outline-none focus:border-gold"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Studio Credit / Subtitle
                  </label>
                  <input
                    type="text"
                    value={design.gallery_subtitle}
                    onChange={(e) => patchDesign({ gallery_subtitle: e.target.value })}
                    placeholder="Gallery by Cabmora Media"
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] outline-none focus:border-gold"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Event Date Label
                  </label>
                  <input
                    type="text"
                    value={design.event_date_label}
                    onChange={(e) => patchDesign({ event_date_label: e.target.value })}
                    placeholder="December 9, 2026"
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] outline-none focus:border-gold"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Welcome Note for Client
                  </label>
                  <textarea
                    rows={4}
                    value={design.welcome_note}
                    onChange={(e) => patchDesign({ welcome_note: e.target.value })}
                    placeholder="Welcome to your private gallery! Click any photograph to leave a comment or favorite your selects."
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] outline-none focus:border-gold"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingDesign}
                  onClick={() => void saveDesignToServer()}
                  className="w-full py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingDesign ? 'Saving…' : 'Save Details'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: PHOTOS & MEDIA */}
          {step === 'media' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Photos &amp; Media</h2>
                <p className="text-[12.5px] text-ink/55 mt-0.5">
                  Upload photos or videos, organize them into scenes, and pick your cover frame.
                </p>
              </div>

              {/* Upload Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFilesChosen(e.dataTransfer.files);
                }}
                className="border-2 border-dashed border-ink/20 hover:border-gold rounded-xl p-5 text-center bg-canvas/60 cursor-pointer transition-colors space-y-2"
              >
                <Upload size={22} className="mx-auto text-gold-deep" />
                <div className="text-[13px] font-semibold text-ink">
                  Click to upload or drop photos &amp; videos
                </div>
                <p className="text-[11.5px] text-ink/55">
                  JPG, PNG, WEBP, HEIC, or MP4 — uploaded directly to secure project storage
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesChosen(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Active Upload Progress */}
              {uploads.length > 0 && (
                <div className="space-y-1.5">
                  {uploads.slice(0, 5).map((u) => (
                    <div
                      key={u.id}
                      className="px-3 py-2 rounded-lg bg-canvas border border-ink/10 text-[12px] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-ink">{u.name}</span>
                        <span
                          className={
                            u.status === 'failed'
                              ? 'text-danger'
                              : u.status === 'done'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-ink/55'
                          }
                        >
                          {u.status === 'done'
                            ? 'Uploaded'
                            : u.status === 'failed'
                              ? 'Failed'
                              : `${u.progress}%`}
                        </span>
                      </div>
                      {u.status !== 'done' && u.status !== 'failed' && (
                        <div className="w-full h-1 rounded-full bg-ink/10 overflow-hidden">
                          <div
                            className="h-full bg-gold transition-all"
                            style={{ width: `${u.progress}%` }}
                          />
                        </div>
                      )}
                      {u.error && <div className="text-[11px] text-danger">{u.error}</div>}
                    </div>
                  ))}
                </div>
              )}

              {/* Scenes (Folders) Manager */}
              <div className="space-y-2.5 pt-2 border-t border-ink/10">
                <div className="text-[12px] font-semibold text-ink uppercase tracking-wider">
                  Scenes ({folders.length})
                </div>
                <form onSubmit={(e) => void handleCreateScene(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={newSceneName}
                    onChange={(e) => setNewSceneName(e.target.value)}
                    placeholder="e.g. Ceremony, Portraits, Reception"
                    className="flex-1 bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[12.5px] outline-none focus:border-gold"
                  />
                  <button
                    type="submit"
                    disabled={creatingScene || !newSceneName.trim()}
                    className="px-3 py-2 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FolderPlus size={13} /> Add
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveFolderFilter('all')}
                    className={`px-2.5 py-1 rounded-full text-[11.5px] cursor-pointer ${
                      activeFolderFilter === 'all'
                        ? 'bg-ink text-canvas font-semibold'
                        : 'bg-canvas text-ink/65 hover:text-ink'
                    }`}
                  >
                    All ({assets.length})
                  </button>
                  {folders.map((f) => (
                    <span
                      key={f.id}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] ${
                        activeFolderFilter === f.id
                          ? 'bg-ink text-canvas font-semibold'
                          : 'bg-canvas text-ink/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveFolderFilter(f.id)}
                        className="cursor-pointer"
                      >
                        {f.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove scene ${f.name}`}
                        onClick={() => void handleDeleteScene(f.id)}
                        className="opacity-60 hover:opacity-100 ml-0.5 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Uploaded Photos List */}
              <div className="space-y-2 pt-2 border-t border-ink/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-ink uppercase tracking-wider">
                    Uploaded Media ({filteredAssets.length})
                  </span>
                  <div className="flex items-center gap-2">
                    {filteredAssets.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors cursor-pointer ${
                          allFilteredSelected
                            ? 'bg-forest text-white border-forest'
                            : 'bg-canvas text-ink/80 border-ink/15 hover:border-gold hover:text-ink'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center ${
                            allFilteredSelected
                              ? 'bg-gold border-gold text-ink'
                              : 'border-ink/35 bg-white text-transparent'
                          }`}
                        >
                          <Check size={10} strokeWidth={3} />
                        </span>
                        <span>{allFilteredSelected ? 'Deselect all' : 'Select all'}</span>
                      </button>
                    )}
                    {unreleasedCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void collaborationApi
                            .releaseProjectAssets(project.id, null, true)
                            .then(() => {
                              void loadGalleryData();
                              notify('All photos released to client.');
                            })
                        }
                        className="text-[11.5px] text-gold-deep font-semibold hover:underline cursor-pointer"
                      >
                        Release all ({unreleasedCount})
                      </button>
                    )}
                  </div>
                </div>

                {/* Bulk Actions Bar: Delete Selected / Share to Community */}
                {validSelectedIds.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-forest text-canvas space-y-2 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium">
                        <strong className="text-gold">{validSelectedIds.length}</strong>{' '}
                        {validSelectedIds.length === 1 ? 'item' : 'items'} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedCommunityIds([])}
                        className="text-[11px] text-canvas/75 hover:text-canvas underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingBulk}
                        onClick={() => setConfirmBulkDeleteOpen(true)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-[11.5px] font-semibold hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 size={12} />
                        <span>
                          {validSelectedIds.length === assets.length && assets.length > 1
                            ? `Delete All (${validSelectedIds.length})`
                            : `Delete (${validSelectedIds.length})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={deletingBulk}
                        onClick={openCommunityShareModal}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-ink text-[11.5px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Share2 size={12} />
                        <span>Share to Community</span>
                      </button>
                    </div>
                  </div>
                )}

                {loadingData ? (
                  <div className="py-6 text-center text-[12.5px] text-ink/50">Loading media…</div>
                ) : filteredAssets.length === 0 ? (
                  <div className="py-6 text-center text-[12.5px] text-ink/50">
                    No photos in this view yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {filteredAssets.map((asset) => {
                      const isCover = design.cover_asset_id === asset.id;
                      const isSelectedForCommunity = validSelectedIds.includes(asset.id);
                      const isBroken = Boolean(brokenAssetIds[asset.id]);
                      return (
                        <div
                          key={asset.id}
                          className={`rounded-lg border overflow-hidden bg-canvas transition-all ${
                            isSelectedForCommunity
                              ? 'border-forest ring-2 ring-forest/60'
                              : isCover
                                ? 'border-gold ring-1 ring-gold'
                                : 'border-ink/10'
                          }`}
                        >
                          <div className="relative bg-ink/5 flex items-center justify-center min-h-[110px] max-h-[160px] overflow-hidden">
                            {asset.url ? (
                              isVideo(asset) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVideoPlaybackError(false);
                                    setPlayingVideoAssetId(asset.id);
                                  }}
                                  className="relative w-full h-[140px] bg-black flex items-center justify-center cursor-pointer group"
                                  title={`Play ${asset.filename}`}
                                >
                                  <video
                                    src={asset.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20 transition-colors">
                                    <span className="w-10 h-10 rounded-full bg-white/90 text-ink flex items-center justify-center shadow-lg">
                                      <Play size={16} className="fill-ink ml-0.5" />
                                    </span>
                                  </span>
                                </button>
                              ) : isBroken ? (
                                <div className="w-full h-[130px] flex flex-col items-center justify-center gap-1 px-3 text-center">
                                  <ImageIcon size={20} className="text-ink/35" />
                                  <span className="text-[10.5px] font-medium text-ink/60">
                                    File missing in storage
                                  </span>
                                  <span className="text-[9.5px] text-ink/45">
                                    Delete &amp; re-upload
                                  </span>
                                </div>
                              ) : (
                                <img
                                  src={asset.url}
                                  alt=""
                                  onError={() => {
                                    setBrokenAssetIds((prev) => ({ ...prev, [asset.id]: true }));
                                    refreshAssetUrls();
                                  }}
                                  className="w-full max-h-[160px] object-contain block"
                                />
                              )
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[11px] text-ink/45">
                                {asset.preview_pending ? 'Rendering…' : 'No preview'}
                              </div>
                            )}
                            <button
                              type="button"
                              aria-label={
                                isSelectedForCommunity
                                  ? `Deselect ${asset.filename} from community share`
                                  : `Select ${asset.filename} to share to community`
                              }
                              onClick={() => toggleSelectForCommunity(asset.id)}
                              className={`absolute top-1.5 left-1.5 z-10 w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer shadow-sm ${
                                isSelectedForCommunity
                                  ? 'bg-forest border-gold text-gold'
                                  : 'bg-white/90 border-ink/25 text-transparent hover:border-gold'
                              }`}
                            >
                              <Check size={13} strokeWidth={3} />
                            </button>
                            {isCover && (
                              <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-gold text-ink text-[9.5px] font-bold uppercase">
                                Cover
                              </span>
                            )}
                            {(favoriteCounts[asset.id] ?? 0) > 0 && (
                              <span
                                title="Client favorited this frame"
                                className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9.5px] font-bold shadow-sm"
                              >
                                <Heart size={9} className="fill-white" />
                                <span>{favoriteCounts[asset.id]}</span>
                              </span>
                            )}
                            <span
                              className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                asset.released
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-noir/70 text-white'
                              }`}
                            >
                              {asset.released ? 'Client' : 'Hidden'}
                            </span>
                          </div>
                          <div className="p-2 space-y-1.5">
                            <div className="text-[11px] font-medium text-ink truncate">
                              {asset.filename}
                            </div>
                            {folders.length > 0 && (
                              <select
                                value={asset.folder_id ?? ''}
                                onChange={(e) =>
                                  void handleAssignAssetScene(asset.id, e.target.value || null)
                                }
                                className="w-full text-[11px] bg-white border border-ink/15 rounded px-1.5 py-1 outline-none"
                              >
                                <option value="">No scene</option>
                                {folders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <div className="flex items-center justify-between gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => patchDesign({ cover_asset_id: asset.id })}
                                className="text-[10.5px] text-ink/70 hover:text-gold-deep inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <Star size={11} className={isCover ? 'fill-gold text-gold' : ''} />
                                <span>Cover</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleReleaseAsset(asset)}
                                className="text-[10.5px] text-ink/70 hover:text-ink cursor-pointer"
                              >
                                {asset.released ? 'Hide' : 'Release'}
                              </button>
                              <button
                                type="button"
                                aria-label="Delete photo"
                                onClick={() => void handleDeleteAsset(asset.id)}
                                className="text-ink/40 hover:text-danger cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: DESIGN (Exact Pic-Time Look & Feel, Cover, Scene Headers, Grid & Color Palettes) */}
          {step === 'design' && (
            <div className="space-y-6">
              {/* Look & feel */}
              <div className="space-y-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">Look &amp; feel</h2>
                  <p className="text-[12.5px] text-ink/55 mt-0.5">
                    Customize your gallery &amp; delivery style
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {LOOK_AND_FEEL_PRESETS.map((preset) => {
                    const selected = design.look_and_feel === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          patchDesign({
                            look_and_feel: preset.id,
                            cover_style: preset.defaultCover,
                            grid_style: preset.defaultGrid,
                            scene_header_style: preset.defaultSceneHeader,
                          })
                        }
                        className={`relative px-2.5 py-2.5 rounded-lg border text-left text-[12.5px] transition-all cursor-pointer ${
                          selected
                            ? 'border-ink bg-canvas font-semibold text-ink shadow-xs'
                            : 'border-ink/12 bg-white text-ink/75 hover:border-ink/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate">{preset.label}</span>
                          {selected && <Check size={12} className="text-gold-deep shrink-0" />}
                        </div>
                        {preset.isNew && (
                          <span className="mt-1 inline-block px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold uppercase leading-none">
                            New
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleApplySavedTemplate}
                  className="w-full py-2 px-3 rounded-lg bg-canvas border border-ink/12 hover:border-gold text-[12.5px] font-medium text-ink flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles size={13} className="text-gold-deep" />
                  <span>Apply Saved Template</span>
                </button>
              </div>

              {/* Gallery cover, Scene headers & Grid selectors */}
              <div className="space-y-4 pt-4 border-t border-ink/10">
                <div className="grid grid-cols-3 gap-2.5">
                  {/* Gallery Cover */}
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-medium text-ink">Gallery cover</div>
                    <div className="aspect-[16/10] rounded-lg border border-ink/15 overflow-hidden bg-noir flex items-center justify-center relative">
                      {coverThumbUrl && coverAsset ? (
                        isVideo(coverAsset) ? (
                          <video
                            src={coverThumbUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover opacity-85"
                          />
                        ) : (
                          <img
                            src={coverThumbUrl}
                            alt="Cover preview"
                            onError={refreshAssetUrls}
                            className="w-full h-full object-cover opacity-85"
                          />
                        )
                      ) : (
                        <LayoutTemplate size={16} className="text-gold" />
                      )}
                    </div>
                    <select
                      aria-label="Gallery cover layout"
                      value={design.cover_style}
                      onChange={(e) =>
                        patchDesign({ cover_style: e.target.value as GalleryCoverStyle })
                      }
                      className="w-full text-[11px] bg-canvas border border-ink/15 rounded-md px-2 py-1 outline-none focus:border-gold"
                    >
                      <option value="framed">Framed</option>
                      <option value="full-bleed">Full Bleed</option>
                      <option value="split">Split</option>
                      <option value="minimal">Minimal</option>
                    </select>
                  </div>

                  {/* Scene Headers */}
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-medium text-ink">Scene headers</div>
                    <div className="aspect-[16/10] rounded-lg border border-ink/15 bg-canvas flex flex-col items-center justify-center p-2 gap-1">
                      <div className="w-12 h-1.5 rounded bg-ink/70" />
                      <div className="w-8 h-1 rounded bg-gold" />
                    </div>
                    <select
                      aria-label="Scene header style"
                      value={design.scene_header_style}
                      onChange={(e) =>
                        patchDesign({
                          scene_header_style: e.target.value as GallerySceneHeaderStyle,
                        })
                      }
                      className="w-full text-[11px] bg-canvas border border-ink/15 rounded-md px-2 py-1 outline-none focus:border-gold"
                    >
                      <option value="centered">Centered</option>
                      <option value="editorial">Editorial</option>
                      <option value="banner">Banner</option>
                      <option value="minimal">Minimal</option>
                    </select>
                  </div>

                  {/* Grid */}
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-medium text-ink">Grid</div>
                    <div className="aspect-[16/10] rounded-lg border border-ink/15 bg-canvas flex items-center justify-center">
                      <Grid size={18} className="text-ink/55" />
                    </div>
                    <select
                      aria-label="Grid layout"
                      value={design.grid_style}
                      onChange={(e) =>
                        patchDesign({ grid_style: e.target.value as GalleryGridStyle })
                      }
                      className="w-full text-[11px] bg-canvas border border-ink/15 rounded-md px-2 py-1 outline-none focus:border-gold"
                    >
                      <option value="editorial">Editorial</option>
                      <option value="masonry">Masonry</option>
                      <option value="uniform">Uniform</option>
                      <option value="large">Large</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Color palettes (Preset swatches + Custom Color Mixer) */}
              <div className="space-y-3 pt-4 border-t border-ink/10">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-ink">Color palettes</h3>
                  <span className="text-[11.5px] text-ink/55">
                    {design.color_palette === 'custom'
                      ? 'Custom Mix'
                      : COLOR_PALETTES.find((p) => p.id === design.color_palette)?.label}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-3">
                  {COLOR_PALETTES.map((pal) => {
                    const selected = design.color_palette === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        title={pal.label}
                        onClick={() => patchDesign({ color_palette: pal.id })}
                        className={`w-10 h-10 rounded-full overflow-hidden border-2 transition-transform hover:scale-105 cursor-pointer flex flex-col mx-auto ${
                          selected
                            ? 'border-ink ring-2 ring-gold ring-offset-2'
                            : 'border-ink/15'
                        }`}
                      >
                        <span className={`w-full h-1/2 ${pal.swatchTop}`} />
                        <span className={`w-full h-1/2 ${pal.swatchBottom}`} />
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Palette Mixer */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      patchDesign({
                        color_palette: 'custom',
                        custom_colors: design.custom_colors ?? DEFAULT_CUSTOM_COLORS,
                      })
                    }
                    className={`w-full py-2 px-3 rounded-lg border text-[12.5px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      design.color_palette === 'custom'
                        ? 'border-ink bg-canvas text-ink font-semibold'
                        : 'border-ink/15 bg-white text-ink/75 hover:border-gold'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Palette size={14} className="text-gold-deep" />
                      <span>Custom Color Palette</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {(
                        [
                          (design.custom_colors ?? DEFAULT_CUSTOM_COLORS).background,
                          (design.custom_colors ?? DEFAULT_CUSTOM_COLORS).surface,
                          (design.custom_colors ?? DEFAULT_CUSTOM_COLORS).text,
                          (design.custom_colors ?? DEFAULT_CUSTOM_COLORS).accent,
                        ] as const
                      ).map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-ink/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </button>

                  {design.color_palette === 'custom' && (() => {
                    const customCols = design.custom_colors ?? DEFAULT_CUSTOM_COLORS;
                    const updateChannel = (
                      key: 'background' | 'surface' | 'text' | 'accent',
                      val: string,
                    ) => {
                      patchDesign({
                        color_palette: 'custom',
                        custom_colors: { ...customCols, [key]: val },
                      });
                    };
                    return (
                      <div className="mt-3 p-3.5 rounded-xl bg-canvas border border-ink/12 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold">
                            Mix Your Own Colors
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              patchDesign({
                                color_palette: 'custom',
                                custom_colors: { ...DEFAULT_CUSTOM_COLORS },
                              })
                            }
                            className="text-[11px] text-gold-deep hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {(
                            [
                              ['background', 'Background'],
                              ['surface', 'Card / Surface'],
                              ['text', 'Text'],
                              ['accent', 'Accent'],
                            ] as const
                          ).map(([key, label]) => (
                            <div
                              key={key}
                              className="bg-white border border-ink/10 rounded-lg p-2 space-y-1.5"
                            >
                              <div className="text-[11px] font-medium text-ink/65">{label}</div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  aria-label={`${label} color picker`}
                                  value={customCols[key]}
                                  onChange={(e) => updateChannel(key, e.target.value)}
                                  className="w-7 h-7 rounded cursor-pointer border border-ink/15 bg-transparent p-0 shrink-0"
                                />
                                <input
                                  type="text"
                                  aria-label={`${label} hex code`}
                                  value={customCols[key]}
                                  onChange={(e) => updateChannel(key, e.target.value)}
                                  className="w-full min-w-0 bg-canvas border border-ink/12 rounded px-1.5 py-1 text-[11px] font-mono text-ink outline-none focus:border-gold"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: GALLERY SETUP */}
          {step === 'setup' && (
            <form onSubmit={(e) => void handleSaveSetup(e)} className="space-y-5">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Gallery Setup</h2>
                <p className="text-[12.5px] text-ink/55 mt-0.5">
                  Control client commenting, favorites, downloads, and watermarking.
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Disable Screenshots &amp; Screen Capture
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Instantly shields client portal &amp; shared gallery links on screenshot
                      shortcuts, snipping tools, right-click, printing, and long-press saving.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={disableScreenshots}
                    onChange={(e) => setDisableScreenshots(e.target.checked)}
                    className="mt-1 accent-gold"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Allow Client Commenting &amp; Photo Pins
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Customers can comment on the gallery or click any photo to leave feedback.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={design.allow_guest_comments}
                    onChange={(e) =>
                      patchDesign({ allow_guest_comments: e.target.checked })
                    }
                    className="mt-1 accent-gold"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Allow Client Favorites
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Let customers heart their favorite images while browsing the gallery.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={design.allow_favorites}
                    onChange={(e) => patchDesign({ allow_favorites: e.target.checked })}
                    className="mt-1 accent-gold"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Watermark Until Paid
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Show watermarked proofs until the project invoice is settled.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableWatermark}
                    onChange={(e) => setEnableWatermark(e.target.checked)}
                    className="mt-1 accent-gold"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Allow High-Res Downloads
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Let the customer download their delivered photographs.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowDownloads}
                    onChange={(e) => setAllowDownloads(e.target.checked)}
                    className="mt-1 accent-gold"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-ink/10 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-semibold text-ink">
                      Enable Shareable Gallery Links
                    </div>
                    <p className="text-[11.5px] text-ink/55">
                      Allow shareable links for the client, family, and guests.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowSharing}
                    onChange={(e) => setAllowSharing(e.target.checked)}
                    className="mt-1 accent-gold"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={savingSetup}
                className="w-full py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingSetup ? 'Saving setup…' : 'Save Gallery Setup'}
              </button>
            </form>
          )}

          {/* STEP 5: SHARE & SEND TO CUSTOMER */}
          {step === 'share' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Share &amp; Send to Customer</h2>
                <p className="text-[12.5px] text-ink/55 mt-0.5">
                  Publish this gallery live, generate a shareable client link, and deliver it
                  directly to {project.customer_name || 'your client'}.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSendGalleryToClient(e)}
                className="p-4 rounded-xl bg-canvas border border-gold/35 space-y-3.5"
              >
                <div className="text-[11px] uppercase tracking-[0.16em] font-bold text-gold-deep flex items-center gap-1.5">
                  <Send size={13} /> Direct Client Delivery
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-ink/70 mb-1">
                    Recipient
                  </label>
                  <div className="px-3 py-2 rounded-lg bg-white border border-ink/10 text-[12.5px] text-ink">
                    {project.customer_name
                      ? `${project.customer_name} (${project.customer_email || 'Portal Client'})`
                      : 'Link-only delivery (no client assigned yet)'}
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-ink/70 mb-1">
                    Link Label
                  </label>
                  <input
                    type="text"
                    value={shareLabel}
                    onChange={(e) => setShareLabel(e.target.value)}
                    placeholder="Client Gallery"
                    className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-gold"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-ink/70 mb-1">
                    Personal Note to Customer
                  </label>
                  <textarea
                    rows={3}
                    value={sendNote}
                    onChange={(e) => setSendNote(e.target.value)}
                    placeholder={`Hi ${project.customer_name || 'there'}, your gallery is ready! Browse your photos and leave comments directly on any frame.`}
                    className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[12.5px] outline-none focus:border-gold"
                  />
                </div>

                <label className="flex items-center gap-2 text-[12px] text-ink/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={releaseAllOnSend}
                    onChange={(e) => setReleaseAllOnSend(e.target.checked)}
                    className="accent-gold"
                  />
                  <span>
                    Release all uploaded photos ({unreleasedCount} unreleased) &amp; set gallery
                    Live
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={sendingToClient}
                  className="w-full py-2.5 px-4 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {sendingToClient ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Publishing &amp; Sending…</span>
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>Publish &amp; Send Gallery to Customer</span>
                    </>
                  )}
                </button>
              </form>

              {/* Newly Generated Live Link Box */}
              {latestShareUrl && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="text-[12px] font-semibold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Live Client Gallery Link Ready
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={latestShareUrl}
                      className="flex-1 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[11.5px] font-mono text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(latestShareUrl)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={latestShareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                      title="Open client gallery"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>
              )}

              {/* Active Share Links History */}
              <div className="space-y-2.5 pt-2 border-t border-ink/10">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-ink uppercase tracking-wider">
                    Share Links ({shares.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCreateQuickShareLink()}
                    className="text-[11.5px] text-gold-deep font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LinkIcon size={11} /> New Link
                  </button>
                </div>

                {shares.length === 0 ? (
                  <p className="text-[12px] text-ink/50">
                    No share links created yet. Send the gallery above to generate one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {shares.map((sh) => (
                      <div
                        key={sh.id}
                        className="p-3 rounded-xl bg-canvas border border-ink/10 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-ink truncate">
                            {sh.label || 'Gallery Link'}
                          </div>
                          <div className="text-[11px] text-ink/55">
                            {sh.views} {sh.views === 1 ? 'view' : 'views'} •{' '}
                            {sh.active ? 'Active' : 'Revoked'}
                          </div>
                        </div>
                        {sh.active && (
                          <button
                            type="button"
                            onClick={() => void handleRevokeShare(sh.id)}
                            className="text-[11px] text-danger hover:underline cursor-pointer shrink-0"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* ── COLUMN 3: RIGHT LIVE GALLERY PREVIEW PANE ── */}
        <section className="bg-canvas/40 flex flex-col">
          {/* Preview Controls Bar */}
          <div className="px-4 py-3 border-b border-ink/10 bg-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                title="Desktop preview"
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  viewport === 'desktop'
                    ? 'border-ink bg-canvas text-ink'
                    : 'border-transparent text-ink/50 hover:text-ink'
                }`}
              >
                <Monitor size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                title="Mobile preview"
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  viewport === 'mobile'
                    ? 'border-ink bg-canvas text-ink'
                    : 'border-transparent text-ink/50 hover:text-ink'
                }`}
              >
                <Smartphone size={15} />
              </button>
              <div className="h-4 w-px bg-ink/10 mx-1" />
              <button
                type="button"
                disabled={history.length === 0}
                onClick={handleUndo}
                title="Undo design change"
                className="p-2 rounded-lg text-ink/60 hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <Undo2 size={15} />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                title="Redo design change"
                className="p-2 rounded-lg text-ink/60 hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <Redo2 size={15} />
              </button>
            </div>

            <div className="flex items-center gap-2 text-[12px] text-ink/55">
              <span className="hidden sm:inline-flex items-center gap-1">
                <MessageSquare size={13} className="text-gold-deep" />
                {comments.length} client {comments.length === 1 ? 'comment' : 'comments'}
              </span>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-ink/15 hover:border-ink text-ink text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye size={13} /> Full Preview
              </button>
            </div>
          </div>

          {/* Live Rendered Gallery Canvas */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto max-h-[760px] flex justify-center">
            <div
              className={`w-full transition-all duration-300 shadow-2xl rounded-xl overflow-hidden border border-ink/15 self-start ${
                viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-full'
              }`}
            >
              <GalleryCanvasPreview
                design={design}
                fallbackTitle={project.title}
                photos={previewPhotos}
                folders={folders}
                viewport={viewport}
                embedded
                watermarkEnabled={enableWatermark}
                watermarkText={project.creator_name || 'CABMORA'}
                onMediaError={refreshAssetUrls}
                totalCommentsCount={comments.length}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Fullscreen Interactive Gallery Preview Modal */}
      {previewOpen && (
        <Modal
          open
          onOpenChange={(next) => !next && setPreviewOpen(false)}
          size="xl"
          title={`Live Client Preview — ${design.gallery_title || project.title}`}
        >
          <div className="max-h-[82vh] overflow-y-auto rounded-xl overflow-hidden border border-ink/10">
            <GalleryCanvasPreview
              design={design}
              fallbackTitle={project.title}
              photos={previewPhotos}
              folders={folders}
              viewport="desktop"
              interactive
              watermarkEnabled={enableWatermark}
              watermarkText={project.creator_name || 'CABMORA'}
              onMediaError={refreshAssetUrls}
              totalCommentsCount={comments.length}
            />
          </div>
        </Modal>
      )}

      {/* Gallery Video Playback Modal */}
      {playingVideoAsset && playingVideoAsset.url && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) {
              setPlayingVideoAssetId(null);
              setVideoPlaybackError(false);
            }
          }}
          size="lg"
          title={playingVideoAsset.filename}
        >
          <div className="bg-black rounded-xl overflow-hidden">
            {videoPlaybackError ? (
              <div className="p-8 text-center text-white space-y-3">
                <p className="text-[13.5px]">
                  {playingVideoAsset.preview_pending
                    ? 'Optimizing this video for browser playback — please try again in a few seconds.'
                    : 'Your browser could not decode this video directly. Retry to load the web-optimized stream or open the file.'}
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoPlaybackError(false);
                      void loadGalleryData();
                    }}
                    className="px-4 py-2 rounded-lg bg-white text-noir text-[12px] font-semibold cursor-pointer"
                  >
                    Retry playback
                  </button>
                  <a
                    href={playingVideoAsset.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 rounded-lg border border-white/25 text-white text-[12px] font-semibold hover:bg-white/10"
                  >
                    Open video file
                  </a>
                </div>
              </div>
            ) : (
              <video
                key={`${playingVideoAsset.id}-${playingVideoAsset.url}`}
                src={playingVideoAsset.url}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => {
                  setVideoPlaybackError(true);
                  refreshAssetUrls();
                }}
                className="w-full max-h-[75vh] bg-black block"
              />
            )}
          </div>
        </Modal>
      )}
      {/* Bulk Delete Confirmation Modal */}
      {confirmBulkDeleteOpen && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next && !deletingBulk) setConfirmBulkDeleteOpen(false);
          }}
          size="sm"
          title={`Delete ${validSelectedIds.length} Selected ${validSelectedIds.length === 1 ? 'Item' : 'Items'}?`}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-[13px] text-ink">
              <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">This action cannot be undone.</p>
                <p className="text-ink/75">
                  You are about to permanently delete{' '}
                  <strong>
                    {validSelectedIds.length}{' '}
                    {validSelectedIds.length === 1 ? 'uploaded file' : 'uploaded files'}
                  </strong>{' '}
                  from <strong>{project.title}</strong> and remove them from storage.
                </p>
              </div>
            </div>

            {bulkDeleteProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[12px] text-ink/70">
                  <span>Deleting media…</span>
                  <span className="tabular-nums font-semibold">
                    {bulkDeleteProgress.done} / {bulkDeleteProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-ink/10 overflow-hidden">
                  <div
                    className="h-full bg-red-600 transition-all duration-200"
                    style={{
                      width: `${Math.round((bulkDeleteProgress.done / Math.max(1, bulkDeleteProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
              <button
                type="button"
                disabled={deletingBulk}
                onClick={() => setConfirmBulkDeleteOpen(false)}
                className="px-4 py-2 rounded-xl border border-ink/15 text-[13px] font-medium text-ink/75 hover:text-ink cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBulk || validSelectedIds.length === 0}
                onClick={() => void handleBulkDeleteSelected()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {deletingBulk ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>
                      {validSelectedIds.length === assets.length && assets.length > 1
                        ? `Delete All (${validSelectedIds.length})`
                        : `Delete ${validSelectedIds.length}`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Share Selected Gallery Media Directly to Community Wall Modal */}
      {communityShareModalOpen && (
        <Modal
          open
          onOpenChange={(next) => !next && setCommunityShareModalOpen(false)}
          size="md"
          title="Share Selected Media to Community Wall"
        >
          <form onSubmit={(e) => void handlePublishSelectedToCommunity(e)} className="space-y-4">
            <p className="text-[13px] text-ink/70">
              Only the <strong>{validSelectedIds.length}</strong> selected{' '}
              {validSelectedIds.length === 1 ? 'item' : 'items'} from{' '}
              <strong>{project.title}</strong> will be published to the Cabmora Community Wall
              (your full gallery remains private).
            </p>

            {/* Preview Grid of Selected Items */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-2 rounded-xl bg-canvas border border-ink/10">
              {assets
                .filter((a) => validSelectedIds.includes(a.id))
                .map((asset) => (
                  <div
                    key={asset.id}
                    className="relative rounded-lg overflow-hidden border border-ink/10 bg-ink/5 aspect-square"
                  >
                    {asset.url ? (
                      isVideo(asset) ? (
                        <div className="w-full h-full bg-black relative flex items-center justify-center">
                          <video
                            src={asset.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover opacity-80"
                          />
                          <Play size={16} className="absolute text-white fill-white" />
                        </div>
                      ) : (
                        <img
                          src={asset.url}
                          alt={asset.filename}
                          className="w-full h-full object-cover"
                        />
                      )
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Remove ${asset.filename}`}
                      onClick={() => toggleSelectForCommunity(asset.id)}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-[11px] flex items-center justify-center hover:bg-red-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
            </div>

            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                Community Post Caption
              </label>
              <textarea
                rows={3}
                value={communityShareCaption}
                onChange={(e) => setCommunityShareCaption(e.target.value)}
                placeholder="Tell the community about these frames, lighting setup, or shoot story…"
                className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
              <button
                type="button"
                onClick={() => setCommunityShareModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-ink/15 text-[13px] font-medium text-ink/75 hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishingToCommunity || validSelectedIds.length === 0}
                className="px-5 py-2 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {publishingToCommunity ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Share2 size={14} />
                )}
                <span>
                  {publishingToCommunity
                    ? 'Publishing…'
                    : `Publish ${validSelectedIds.length} Item${validSelectedIds.length === 1 ? '' : 's'}`}
                </span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
