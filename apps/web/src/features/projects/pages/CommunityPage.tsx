import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Heart,
  MessageCircle,
  Handshake,
  CheckCircle2,
  MapPin,
  Users,
  Sparkles,
  Check,
  X,
  Send,
  Share2,
  Lock,
  Navigation,
  Search,
  Camera,
  Play,
  MoreHorizontal,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Smile,
  Plus,
  ArrowRight,
  Clapperboard,
  Upload,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
} from 'lucide-react';
import { Modal } from '@cabmora/ui';
import { PortalAvatar, PortalShell, PortalTopbar } from '@/shared/portal';
import { CLIENT_NAV, CLIENT_NAV_FOOTER, CLIENT_NAV_SECONDARY } from '@/shared/portal/data';
import { useAuth } from '@/shared/auth';
import {
  collaborationApi,
  creatorProjectsApi,
  type CommunityCreatorProfileDto,
  type CommunityFeedDto,
  type CommunityPostDto,
  type Project,
} from '@cabmora/api-client';
import { INITIAL_COMMUNITY_FEED } from '@/shared/collaboration/studioWorkspaceStore';
import { FacebookCreatorProfileView } from '../components/FacebookCreatorProfileView';
import {
  canonicalMediaKey,
  formatRelativeTime,
  isVideoMediaUrl,
  mergeFeedPreservingMediaUrls,
  stripMediaFragment,
} from '@/shared/community/communityUtils';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

interface ActiveCreatorProfile {
  id: string;
  name: string;
  handle: string;
  location: string;
  distanceKm: number;
  roleLabel: string;
  avatar: string;
  completedJobsCount: number;
}

const LEGACY_COMMUNITY_STORAGE_KEYS = [
  'cabmora_community_feed_v1',
  'cabmora_community_feed_v2',
  'cabmora_community_feed_live_v1',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CM';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function AvatarCircle({
  src,
  name,
  sizeClass = 'w-10 h-10',
  textClass = 'text-[13px]',
}: {
  src?: string | null;
  name: string;
  sizeClass?: string;
  textClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover ring-1 ring-ink/10 shrink-0`}
      />
    );
  }
  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${textClass} rounded-full bg-forest ring-1 ring-gold/40 text-gold font-bold tracking-tight flex items-center justify-center shrink-0`}
    >
      {getInitials(name)}
    </div>
  );
}

function getPostHashtags(post: CommunityPostDto): string[] {
  const type = post.project_type.toLowerCase();
  if (type.includes('wedding')) {
    return ['#DestinationWedding', '#WeddingCoverage', '#CabmoraStudio', '#VerifiedDelivery'];
  }
  if (type.includes('editorial') || type.includes('fashion')) {
    return ['#Editorial', '#StudioProduction', '#CabmoraStudio', '#VerifiedDelivery'];
  }
  if (type.includes('commercial') || type.includes('video') || type.includes('film')) {
    return ['#CommercialProduction', '#Filmmaking', '#CabmoraStudio', '#VerifiedDelivery'];
  }
  if (type.includes('corporate') || type.includes('event')) {
    return ['#CorporateEvent', '#EventCoverage', '#CabmoraStudio', '#VerifiedDelivery'];
  }
  return ['#CabmoraStudio', '#CompletedJob', '#VerifiedDelivery'];
}

function isVideoPost(post: CommunityPostDto): boolean {
  const combined =
    `${post.project_title} ${post.deliverables_summary} ${post.caption} ${post.creator_specialization}`.toLowerCase();
  return (
    combined.includes('video') ||
    combined.includes('film') ||
    combined.includes('cinema') ||
    combined.includes('4k') ||
    combined.includes('anamorphic')
  );
}

export default function CommunityPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { creatorId: routeCreatorId } = useParams<{ creatorId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const isClientViewer = user?.role === 'customer';
  const communityBasePath = isClientViewer ? '/client/community' : '/community';
  const getCreatorProfilePath = (creatorId: string) =>
    `${communityBasePath}/creators/${encodeURIComponent(creatorId)}`;

  const [feed, setFeed] = useState<CommunityFeedDto>(INITIAL_COMMUNITY_FEED);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [shareCounts, setShareCounts] = useState<Record<string, number>>({});
  const [brokenMediaUrls, setBrokenMediaUrls] = useState<Record<string, boolean>>({});
  const [failedVideos, setFailedVideos] = useState<Record<string, number>>({});
  const activePlayingVideosRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);

  // Facebook-style Creator Profile View state (supports both /community/creators/:creatorId and ?creator=<id>)
  const selectedProfileCreatorId = routeCreatorId || searchParams.get('creator');
  const [activeCreatorProfile, setActiveCreatorProfile] =
    useState<CommunityCreatorProfileDto | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);

  // Interactive Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCreatorFilter, setSelectedCreatorFilter] = useState<string | null>(null);
  const [showArchivedOnly, setShowArchivedOnly] = useState(false);
  const [openPostMenuId, setOpenPostMenuId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<CommunityPostDto | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editDeliverables, setEditDeliverables] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const [nearbyLocationActive, setNearbyLocationActive] = useState(false);
  const [showAllCreatorsModal, setShowAllCreatorsModal] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isFollowersModalOpen, setIsFollowersModalOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Share Completed Job Modal State (The ONLY way to post to Community)
  const [completedProjects, setCompletedProjects] = useState<Project[]>([]);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedCompletedId, setSelectedCompletedId] = useState<string>('');
  const [shareCaption, setShareCaption] = useState('');
  const [shareAttachments, setShareAttachments] = useState<
    { storage_ref: string; preview_url: string; media_type: 'image' | 'video'; filename: string }[]
  >([]);
  const [uploadingShareMedia, setUploadingShareMedia] = useState(false);
  const shareFileInputRef = useRef<HTMLInputElement | null>(null);
  const [, setTimeTick] = useState(0);

  // Full-screen Community Wall Picture Preview Lightbox (click, arrows, keyboard & touch swipe)
  const [wallLightbox, setWallLightbox] = useState<{
    urls: string[];
    index: number;
    title: string;
    creatorName: string;
  } | null>(null);
  const lightboxTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setTimeTick((t) => t + 1), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!wallLightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWallLightbox(null);
      } else if (e.key === 'ArrowRight') {
        setWallLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null,
        );
      } else if (e.key === 'ArrowLeft') {
        setWallLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.urls.length) % prev.urls.length }
            : null,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wallLightbox]);

  const openWallPictureLightbox = (
    urls: string[],
    clickedUrl: string,
    title: string,
    creatorName: string,
  ) => {
    const imageUrls = urls.filter((u) => !isVideoMediaUrl(u));
    if (imageUrls.length === 0) return;
    const idx = Math.max(0, imageUrls.indexOf(clickedUrl));
    setWallLightbox({ urls: imageUrls, index: idx, title, creatorName });
  };

  // Collaborate / Book Proposal Modal State
  const [collabTargetPost, setCollabTargetPost] = useState<CommunityPostDto | null>(null);
  const [proposedRole, setProposedRole] = useState('');
  const [proposedDate, setProposedDate] = useState('');
  const [budgetOrSplit, setBudgetOrSplit] = useState('');
  const [collabMessage, setCollabMessage] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => {
    if (isClientViewer) return;
    let active = true;
    creatorProjectsApi
      .listProjects({ limit: 100 })
      .then((page) => {
        if (!active) return;
        const done = page.items.filter((p) => p.stage === 'delivered' || p.stage === 'closed');
        setCompletedProjects(done);
        if (done[0]) setSelectedCompletedId((prev) => prev || done[0]!.id);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isClientViewer]);

  useEffect(() => {
    window.scrollTo(0, 0);
    // Purge any legacy cached mock community feed from browser localStorage
    if (typeof window !== 'undefined') {
      for (const key of LEGACY_COMMUNITY_STORAGE_KEYS) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }
    }

    let active = true;
    const syncFromServer = (isBackgroundPoll = false) => {
      if (isBackgroundPoll) {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (activePlayingVideosRef.current > 0) return;
      }
      collaborationApi
        .getCommunityFeed()
        .then((serverFeed) => {
          if (active) {
            setFeed((prev) => mergeFeedPreservingMediaUrls(prev, serverFeed));
            setLoadingFeed(false);
          }
        })
        .catch(() => {
          if (active) setLoadingFeed(false);
        });
    };
    syncFromServer(false);
    const pollTimer = window.setInterval(() => syncFromServer(true), 30000);
    return () => {
      active = false;
      window.clearInterval(pollTimer);
    };
  }, []);

  // Derive active creators dynamically from real live posts in PostgreSQL
  const activeCreators = useMemo<ActiveCreatorProfile[]>(() => {
    const byId = new Map<string, ActiveCreatorProfile>();
    for (const post of feed.posts) {
      const existing = byId.get(post.creator_id);
      if (existing) {
        existing.completedJobsCount += 1;
      } else {
        byId.set(post.creator_id, {
          id: post.creator_id,
          name: post.creator_name,
          handle: post.creator_handle,
          location: post.location || 'Studio Network',
          distanceKm: post.venue_distance_km || 0,
          roleLabel: post.creator_specialization || 'Verified Cabmora Creator',
          avatar: post.creator_avatar,
          completedJobsCount: 1,
        });
      }
    }
    return Array.from(byId.values());
  }, [feed.posts]);

  const archivedPostsCount = useMemo(
    () => feed.posts.filter((p) => Boolean(p.is_archived)).length,
    [feed.posts],
  );

  const filteredPosts = useMemo(() => {
    return feed.posts.filter((post) => {
      if (showArchivedOnly ? !post.is_archived : Boolean(post.is_archived)) {
        return false;
      }
      if (selectedCreatorFilter && post.creator_id !== selectedCreatorFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesQuery =
          post.creator_name.toLowerCase().includes(q) ||
          post.location.toLowerCase().includes(q) ||
          post.project_title.toLowerCase().includes(q) ||
          post.caption.toLowerCase().includes(q) ||
          post.project_type.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      return true;
    });
  }, [feed.posts, selectedCreatorFilter, searchQuery, showArchivedOnly]);

  const openEditPostModal = (post: CommunityPostDto) => {
    setOpenPostMenuId(null);
    setEditingPost(post);
    setEditCaption(post.caption);
    setEditTitle(post.project_title);
    setEditLocation(post.location);
    setEditDeliverables(post.deliverables_summary);
  };

  const handleSavePostEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPost || !editCaption.trim()) return;
    setSavingPostEdit(true);
    try {
      const updated = await collaborationApi.updateCommunityPost(editingPost.id, {
        caption: editCaption.trim(),
        project_title: editTitle.trim() || editingPost.project_title,
        location: editLocation.trim(),
        deliverables_summary: editDeliverables.trim(),
      });
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      setEditingPost(null);
      if (selectedProfileCreatorId) {
        void loadCreatorProfile(selectedProfileCreatorId);
      }
      showToast('Post updated.');
    } catch {
      showToast('Could not update post. Please try again.');
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleToggleArchivePost = async (post: CommunityPostDto) => {
    setOpenPostMenuId(null);
    const nextArchived = !Boolean(post.is_archived);
    try {
      const updated = await collaborationApi.archiveCommunityPost(post.id, nextArchived);
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      if (selectedProfileCreatorId) {
        void loadCreatorProfile(selectedProfileCreatorId);
      }
      showToast(
        nextArchived
          ? 'Post archived — hidden from the public Community Wall.'
          : 'Post restored to the Community Wall.',
      );
    } catch {
      showToast('Could not update archive status. Please try again.');
    }
  };

  const handleDeletePost = async (post: CommunityPostDto) => {
    setOpenPostMenuId(null);
    if (!window.confirm(`Delete "${post.project_title}" permanently? This cannot be undone.`)) {
      return;
    }
    try {
      const updated = await collaborationApi.deleteCommunityPost(post.id);
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      if (selectedProfileCreatorId) {
        void loadCreatorProfile(selectedProfileCreatorId);
      }
      showToast('Post deleted.');
    } catch {
      showToast('Could not delete post. Please try again.');
    }
  };

  const pendingCollaborationsCount = feed.collaborations.filter(
    (c) => c.status === 'pending',
  ).length;

  const handleUseMyLocation = () => {
    const nextState = !nearbyLocationActive;
    setNearbyLocationActive(nextState);
    if (nextState) {
      showToast('Location filter active: Prioritizing verified creators & shoots near you.');
    } else {
      showToast('Showing global Cabmora Community feed.');
    }
  };

  const loadCreatorProfile = useCallback(async (creatorId: string) => {
    setLoadingProfile(true);
    setProfileError(null);
    try {
      const data = await collaborationApi.getCommunityCreatorProfile(creatorId);
      setActiveCreatorProfile(data);
    } catch {
      setActiveCreatorProfile(null);
      setProfileError('Could not load creator profile from the database.');
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedProfileCreatorId) {
      setActiveCreatorProfile(null);
      setProfileError(null);
      return;
    }
    void loadCreatorProfile(selectedProfileCreatorId);
  }, [selectedProfileCreatorId, loadCreatorProfile]);

  const openCreatorProfile = (creatorId: string) => {
    if (!creatorId) return;
    navigate(getCreatorProfilePath(creatorId));
  };

  const closeCreatorProfile = () => {
    if (routeCreatorId) {
      navigate(communityBasePath);
      return;
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('creator');
      return next;
    });
  };

  const handleToggleFollowCreator = async () => {
    if (!selectedProfileCreatorId || followBusy) return;
    setFollowBusy(true);
    try {
      const updatedProfile = await collaborationApi.toggleFollowCommunityCreator(
        selectedProfileCreatorId,
      );
      setActiveCreatorProfile(updatedProfile);
      // Keep main feed follow state in sync
      const refreshedFeed = await collaborationApi.getCommunityFeed();
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, refreshedFeed));
      showToast(
        updatedProfile.followed_by_me
          ? `You are now following ${updatedProfile.studio_name || updatedProfile.name}.`
          : `Unfollowed ${updatedProfile.studio_name || updatedProfile.name}.`,
      );
    } catch {
      showToast('Could not update follow status right now.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleShareProfileLink = (profile: CommunityCreatorProfileDto) => {
    const shareUrl = `${window.location.origin}${getCreatorProfilePath(profile.creator_id)}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(shareUrl);
    }
    showToast(`Copied profile link for ${profile.studio_name || profile.name}!`);
  };

  const handleLikePost = async (post: CommunityPostDto) => {
    const wasAutoFollowed = feed.auto_followed_creator_ids.includes(post.creator_id);
    const willLike = !post.liked_by_me;
    try {
      const updated = await collaborationApi.toggleLikeCommunityPost(post.id);
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      if (selectedProfileCreatorId) {
        const refreshedProfile = await collaborationApi.getCommunityCreatorProfile(
          selectedProfileCreatorId,
        );
        setActiveCreatorProfile(refreshedProfile);
      }
      if (willLike && !wasAutoFollowed) {
        showToast(
          `First Like: You liked this completed project & automatically followed ${post.creator_name}!`,
        );
      }
    } catch {
      showToast('Could not update like right now. Please try again.');
    }
  };

  const handleSharePostLink = (post: CommunityPostDto) => {
    setShareCounts((prev) => ({
      ...prev,
      [post.id]: (prev[post.id] ?? 0) + 1,
    }));
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(`${window.location.origin}/community?post=${post.id}`);
    }
    showToast(`Copied showcase link for ${post.creator_name}'s completed job!`);
  };

  const submitCommentForPost = async (postId: string, text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    try {
      const updated = await collaborationApi.commentOnCommunityPost(postId, {
        text: cleaned,
        author_role: isClientViewer ? 'client' : 'creator',
      });
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      if (selectedProfileCreatorId) {
        const refreshedProfile = await collaborationApi.getCommunityCreatorProfile(
          selectedProfileCreatorId,
        );
        setActiveCreatorProfile(refreshedProfile);
      }
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
    } catch {
      showToast('Could not post comment right now. Please try again.');
    }
  };

  const handleAddComment = async (postId: string, e: FormEvent) => {
    e.preventDefault();
    const text = commentInputs[postId]?.trim();
    if (!text) return;
    await submitCommentForPost(postId, text);
  };

  const handleUploadShareMedia = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingShareMedia(true);
    try {
      const uploaded: {
        storage_ref: string;
        preview_url: string;
        media_type: 'image' | 'video';
        filename: string;
      }[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const res = await collaborationApi.uploadCommunityMedia(file);
        uploaded.push(res);
      }
      setShareAttachments((prev) => [...prev, ...uploaded]);
      showToast(`Attached ${uploaded.length} media file${uploaded.length === 1 ? '' : 's'}.`);
    } catch {
      showToast('Could not upload media. Please check file type (JPG, PNG, WEBP, MP4, MOV).');
    } finally {
      setUploadingShareMedia(false);
    }
  };

  const handleShareCompletedJob = async (e: FormEvent) => {
    e.preventDefault();
    const proj =
      completedProjects.find((p) => p.id === selectedCompletedId) ?? completedProjects[0];
    if (!proj) {
      showToast('Complete and deliver a project first to publish it to Community.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await collaborationApi.shareCompletedJobToCommunity({
        project_id: proj.id,
        project_title: proj.title,
        project_type: proj.event_type || 'Editorial',
        client_name: proj.customer_name || 'Studio Client',
        location: proj.location || '',
        deliverables_summary: `${proj.summary?.photos ?? 0} Photos • Delivered`,
        caption:
          shareCaption.trim() ||
          `Completed and delivered "${proj.title}"${proj.location ? ` in ${proj.location}` : ''}. Open to collaborating with creators and clients on upcoming shoots!`,
        media_urls: shareAttachments.map((a) => a.storage_ref),
      });
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      setShareCaption('');
      setShareAttachments([]);
      setIsShareModalOpen(false);
      showToast(`Completed job "${proj.title}" published to Cabmora Community!`);
    } catch {
      showToast('Could not publish completed job. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendCollaboration = async (e: FormEvent) => {
    e.preventDefault();
    if (!collabTargetPost) return;
    setSubmitting(true);
    try {
      const updated = await collaborationApi.requestCommunityCollaboration({
        post_id: collabTargetPost.id,
        project_title: collabTargetPost.project_title,
        target_creator_id: collabTargetPost.creator_id,
        target_creator_name: collabTargetPost.creator_name,
        proposed_role: proposedRole.trim(),
        proposed_date: proposedDate.trim(),
        budget_or_split: budgetOrSplit.trim(),
        message:
          collabMessage.trim() ||
          `Interested in collaborating after seeing "${collabTargetPost.project_title}".`,
        requester_role: isClientViewer ? 'client' : 'creator',
      });
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      const targetName = collabTargetPost.creator_name;
      setCollabTargetPost(null);
      setProposedRole('');
      setProposedDate('');
      setBudgetOrSplit('');
      setCollabMessage('');
      showToast(`Collaboration request sent to ${targetName}!`);
    } catch {
      showToast('Could not send collaboration request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondCollaboration = async (collabId: string, action: 'accept' | 'decline') => {
    try {
      const updated = await collaborationApi.respondCommunityCollaboration(collabId, action);
      setFeed((prev) => mergeFeedPreservingMediaUrls(prev, updated));
      showToast(
        action === 'accept'
          ? 'Collaboration accepted! Added to your active studio collaborations.'
          : 'Collaboration request declined.',
      );
    } catch {
      showToast('Could not update collaboration status. Please try again.');
    }
  };

  const openBookOrCollabForCreator = (creator: ActiveCreatorProfile) => {
    const matchingPost = feed.posts.find((p) => p.creator_id === creator.id);
    if (matchingPost) {
      setCollabTargetPost(matchingPost);
    }
  };

  const navConfig = isClientViewer
    ? {
        items: CLIENT_NAV,
        secondary: CLIENT_NAV_SECONDARY,
        footer: CLIENT_NAV_FOOTER,
      }
    : undefined;

  return (
    <PortalShell nav={navConfig}>
      {({ toggleSidebar }) => (
        <>
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: -14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="fixed top-6 right-6 z-50 bg-forest text-canvas border border-gold/60 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-[13px] font-semibold"
              >
                <Sparkles size={16} className="text-gold shrink-0" />
                <span>{toast}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <PortalTopbar
            title="Cabmora Community"
            subtitle="Connect • Collaborate • Grow — Verified completed studio jobs & creators"
            icon={Users}
            onToggleSidebar={toggleSidebar}
          >
            {!isClientViewer && (
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-gold text-ink text-[12px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer shadow-sm"
              >
                <Plus size={14} />
                <span>Post Completed Job</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsNotificationsModalOpen(true)}
              aria-label="Open Studio Collaboration Notifications"
              title="Collaboration Requests & Notifications"
              className="relative w-10 h-10 rounded-full border border-ink/10 hover:border-gold flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell size={18} />
              {feed.collaborations.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
                  {pendingCollaborationsCount || feed.collaborations.length}
                </span>
              )}
            </button>
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 min-h-0 px-3 sm:px-5 lg:px-6 py-4 sm:py-5 overflow-y-auto bg-canvas">
            {selectedProfileCreatorId ? (
              <FacebookCreatorProfileView
                profile={activeCreatorProfile}
                loading={loadingProfile}
                error={profileError}
                currentUserName={user?.full_name || user?.email || 'Member'}
                currentUserAvatar={user?.avatar_url}
                isClientViewer={isClientViewer}
                followBusy={followBusy}
                onBack={closeCreatorProfile}
                onToggleFollow={() => void handleToggleFollowCreator()}
                onLikePost={handleLikePost}
                onAddComment={submitCommentForPost}
                onSharePost={handleSharePostLink}
                onShareProfileLink={handleShareProfileLink}
                onOpenProfile={(targetUserId) => navigate(getCreatorProfilePath(targetUserId))}
                onEditPost={openEditPostModal}
                onArchivePost={(post) => void handleToggleArchivePost(post)}
                onDeletePost={(post) => void handleDeletePost(post)}
                onCollaborate={(post, profile) => {
                  if (post) {
                    setCollabTargetPost(post);
                  } else {
                    setCollabTargetPost({
                      id: `profile-${profile.creator_id}`,
                      project_id: '',
                      project_title: `${profile.studio_name || profile.name} Studio Inquiry`,
                      project_type: profile.specialization || 'Studio Production',
                      client_name: 'Direct Community Inquiry',
                      location: profile.location || '',
                      venue_distance_km: 0,
                      completed_date: '',
                      deliverables_summary: '',
                      creator_id: profile.creator_id,
                      creator_name: profile.studio_name || profile.name,
                      creator_handle: profile.handle,
                      creator_specialization: profile.specialization,
                      creator_avatar: profile.avatar_url,
                      caption: '',
                      media_urls: [],
                      likes_count: 0,
                      liked_by_me: false,
                      comments: [],
                      created_at: 'Just now',
                    });
                  }
                }}
              />
            ) : (
              <div className="w-full space-y-5 pb-8">
                {/* ── 1. FULL-WIDTH SLEEK COMMUNITY HEADER CARD (Light-First, Theme-Aware) ── */}
                <motion.section
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden"
                >
                  {/* Subtle gold-forest top accent bar */}
                  <div className="h-1 w-full bg-gradient-to-r from-forest via-gold to-forest" />

                  <div className="px-4 sm:px-6 lg:px-7 pt-5 pb-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Modern Editorial Community Brand Lockup */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-forest text-gold ring-1 ring-gold/40 flex items-center justify-center font-bold text-[18px] tracking-tight shadow-sm shrink-0">
                          CM
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-gold-deep">
                              CABMORA
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                              <CheckCircle2 size={10} />
                              <span>Verified Network</span>
                            </span>
                          </div>
                          <h1 className="text-[24px] sm:text-[28px] font-bold text-ink leading-tight tracking-tight">
                            Community Showcase
                          </h1>
                          <p className="text-[13px] text-ink/60 font-medium">
                            Connect • Collaborate • Grow — Real delivered projects from verified
                            Cabmora studios
                          </p>
                        </div>
                      </div>

                      {/* Right: Action Pills */}
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {!isClientViewer && (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => setIsShareModalOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest hover:bg-forest-dark text-white text-[13px] font-semibold shadow-sm transition-colors cursor-pointer"
                          >
                            <Share2 size={14} className="text-gold" />
                            <span>Share Completed Job ({completedProjects.length})</span>
                          </motion.button>
                        )}

                        {feed.posts.some((p) => !p.is_archived && p.creator_id !== user?.id) && (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => {
                              const firstOtherPost = feed.posts.find(
                                (p) => !p.is_archived && p.creator_id !== user?.id,
                              );
                              if (firstOtherPost) setCollabTargetPost(firstOtherPost);
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[13px] font-semibold transition-colors cursor-pointer"
                          >
                            <BookOpen size={15} className="text-gold-deep" />
                            <span>{isClientViewer ? 'Book a Creator' : 'Collaborate'}</span>
                          </motion.button>
                        )}
                      </div>
                    </div>

                    {/* 2. SLEEK SEARCH & FILTER BAR — Pure Semantic Light/Dark Theme */}
                    <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                      <div className="flex-1 flex items-center rounded-full px-4 py-2.5 bg-[#F0F2F5] border border-ink/10 focus-within:border-gold focus-within:bg-white focus-within:shadow-sm transition-all">
                        <Search size={17} className="text-ink/50 shrink-0" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search creators, cities, styles, or completed studio jobs..."
                          className="flex-1 bg-transparent px-3 text-[13.5px] font-medium text-ink placeholder:text-ink/45 outline-none"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="mr-2 p-1 rounded-full text-ink/45 hover:text-ink hover:bg-ink/5 transition-colors cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        )}
                        <div className="h-5 w-px mx-2 bg-ink/10" />
                        <button
                          type="button"
                          onClick={handleUseMyLocation}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer shrink-0 ${
                            nearbyLocationActive
                              ? 'bg-gold text-ink shadow-xs'
                              : 'text-ink/75 hover:bg-white hover:text-ink'
                          }`}
                        >
                          <Navigation size={12} className="fill-current" />
                          <span>Use My Location</span>
                        </button>
                      </div>

                      {/* Feed Mode & Active Filter Pills */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {(archivedPostsCount > 0 || showArchivedOnly) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowArchivedOnly(false)}
                              className={`px-3.5 py-2 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer ${
                                !showArchivedOnly
                                  ? 'bg-forest text-white shadow-xs'
                                  : 'bg-[#F0F2F5] text-ink/70 hover:text-ink hover:bg-[#E4E6EB]'
                              }`}
                            >
                              Community Feed
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowArchivedOnly(true)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer ${
                                showArchivedOnly
                                  ? 'bg-forest text-white shadow-xs'
                                  : 'bg-[#F0F2F5] text-ink/70 hover:text-ink hover:bg-[#E4E6EB]'
                              }`}
                            >
                              <Archive size={13} />
                              <span>My Archived ({archivedPostsCount})</span>
                            </button>
                          </>
                        )}
                        {selectedCreatorFilter && (
                          <button
                            type="button"
                            onClick={() => setSelectedCreatorFilter(null)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-gold/20 text-gold-deep border border-gold/40 text-[12px] font-bold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                          >
                            <span>Clear creator filter</span>
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Verified Portfolio Policy Strip */}
                  <div className="px-4 sm:px-6 lg:px-7 py-2.5 bg-[#F0F2F5] border-t border-ink/10 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink/70">
                    <div className="flex items-center gap-2">
                      <Lock size={13} className="text-gold-deep shrink-0" />
                      <span>
                        <strong className="text-ink">Verified Portfolio Feed:</strong> Only{' '}
                        <strong className="text-ink">Completed Studio Jobs</strong> can be
                        published. First like on any showcase automatically follows the creator.
                      </span>
                    </div>
                    <span className="text-[11.5px] font-semibold text-ink/55">
                      {filteredPosts.length}{' '}
                      {filteredPosts.length === 1 ? 'showcase' : 'showcases'} live
                    </span>
                  </div>
                </motion.section>

                {/* Mobile/Tablet Active Creators Strip (visible below xl where sidebar stacks) */}
                {activeCreators.length > 0 && (
                  <motion.section
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.05 }}
                    className="xl:hidden bg-white rounded-2xl border border-ink/10 p-4 sm:p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between mb-3.5">
                      <div className="inline-flex items-center gap-2 text-[15px] font-bold text-ink">
                        <MapPin size={16} className="text-gold-deep" />
                        <span>Active Creators</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAllCreatorsModal(true)}
                        className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                      >
                        <span>See all</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                    <div className="flex items-center gap-4 overflow-x-auto pb-1 no-scrollbar">
                      {activeCreators.slice(0, 8).map((creator) => (
                        <Link
                          key={creator.id}
                          to={getCreatorProfilePath(creator.id)}
                          className="flex flex-col items-center text-center group shrink-0 w-[84px]"
                        >
                          <div className="relative">
                            <div className="w-15 h-15 rounded-full p-[2px] bg-gradient-to-tr from-forest via-gold to-gold-dark transition-transform duration-200 group-hover:scale-105">
                              <AvatarCircle
                                src={creator.avatar}
                                name={creator.name}
                                sizeClass="w-full h-full border-2 border-white"
                                textClass="text-[15px]"
                              />
                            </div>
                            <span
                              title="Verified Cabmora Creator"
                              className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white"
                            />
                          </div>
                          <span className="mt-2 text-[12.5px] font-semibold text-ink group-hover:text-[#1877F2] truncate w-full">
                            {creator.name}
                          </span>
                          <span className="text-[11px] text-ink/55">
                            {creator.completedJobsCount}{' '}
                            {creator.completedJobsCount === 1 ? 'job' : 'jobs'}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </motion.section>
                )}

                {/* ── 2. FULL-WIDTH 12-COLUMN WORKSPACE GRID (NO SIDE WHITESPACE) ── */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* PRIMARY FEED STREAM (8 cols on xl, full width below) */}
                  <section className="xl:col-span-8 space-y-5 min-w-0">
                    {loadingFeed ? (
                      <div className="space-y-4">
                        {[0, 1].map((skeleton) => (
                          <div
                            key={skeleton}
                            className="bg-white rounded-2xl border border-ink/10 p-6 shadow-sm space-y-4 animate-pulse"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-ink/10" />
                              <div className="space-y-2 flex-1">
                                <div className="h-4 w-44 rounded bg-ink/10" />
                                <div className="h-3 w-28 rounded bg-ink/10" />
                              </div>
                            </div>
                            <div className="h-4 w-3/4 rounded bg-ink/10" />
                            <div className="h-56 w-full rounded-xl bg-ink/10" />
                          </div>
                        ))}
                      </div>
                    ) : feed.posts.length === 0 ? (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-12 rounded-2xl bg-white border border-ink/10 shadow-sm text-center space-y-3"
                      >
                        <div className="w-14 h-14 rounded-2xl bg-forest text-gold flex items-center justify-center mx-auto shadow-sm">
                          <Clapperboard size={24} />
                        </div>
                        <h3 className="text-[20px] font-bold text-ink">
                          No completed jobs shared yet
                        </h3>
                        <p className="text-[14px] text-ink/65 max-w-md mx-auto leading-relaxed">
                          When creators mark a studio project as Delivered and publish it here,
                          verified showcases appear in real time for clients and collaborators.
                        </p>
                        {!isClientViewer && (
                          <button
                            type="button"
                            onClick={() => setIsShareModalOpen(true)}
                            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest text-white text-[13px] font-semibold hover:bg-forest-dark transition-colors cursor-pointer shadow-sm"
                          >
                            <Plus size={15} className="text-gold" />
                            <span>Post Completed Job</span>
                          </button>
                        )}
                      </motion.div>
                    ) : filteredPosts.length === 0 ? (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-12 rounded-2xl bg-white border border-ink/10 shadow-sm text-center space-y-3"
                      >
                        <p className="text-[14.5px] font-medium text-ink/70">
                          No completed project posts matched your current filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedCreatorFilter(null);
                            setShowArchivedOnly(false);
                          }}
                          className="px-5 py-2.5 rounded-xl bg-forest text-white text-[13px] font-semibold hover:bg-forest-dark transition-colors cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </motion.div>
                    ) : (
                      filteredPosts.map((post, postIdx) => {
                        const isAutoFollowed =
                          post.liked_by_me ||
                          feed.auto_followed_creator_ids.includes(post.creator_id);
                        const isCommentsOpen = Boolean(expandedComments[post.id]);
                        const hashtags = getPostHashtags(post);
                        const videoBadge = isVideoPost(post);
                        const shareCount = shareCounts[post.id] ?? 0;
                        const validMediaUrls = post.media_urls.filter(
                          (u) => Boolean(u) && !brokenMediaUrls[canonicalMediaKey(u)],
                        );
                        const creatorProfileUrl = getCreatorProfilePath(post.creator_id);
                        const isOwnPost = Boolean(user && post.creator_id === user.id);
                        const canManagePost = isOwnPost || user?.role === 'admin';

                        return (
                          <motion.article
                            key={post.id}
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.34,
                              delay: Math.min(postIdx * 0.05, 0.25),
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="bg-white rounded-2xl border border-ink/10 hover:border-gold/50 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden"
                          >
                            {/* Post Creator Header (Matches Screenshot 2 Facebook-style Light UI) */}
                            <div className="px-5 sm:px-6 pt-5 pb-3 flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3.5 min-w-0">
                                <Link
                                  to={creatorProfileUrl}
                                  title={`View ${post.creator_name}'s creator profile`}
                                  className="shrink-0 hover:scale-105 transition-transform duration-200 cursor-pointer focus:outline-none block"
                                >
                                  <AvatarCircle
                                    src={post.creator_avatar}
                                    name={post.creator_name}
                                    sizeClass="w-12 h-12"
                                    textClass="text-[14px]"
                                  />
                                </Link>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <Link
                                      to={creatorProfileUrl}
                                      className="text-[16px] font-bold text-ink hover:text-[#1877F2] hover:underline transition-colors cursor-pointer truncate"
                                    >
                                      {post.creator_name}
                                    </Link>
                                    {(post.creator_subscription_plan_code ||
                                      post.creator_subscription_plan_name) && (
                                      <SubscriptionPlanBadgeIcon
                                        planCode={post.creator_subscription_plan_code}
                                        planName={post.creator_subscription_plan_name}
                                        variant="icon"
                                        size="sm"
                                      />
                                    )}
                                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                                      Completed Job
                                    </span>
                                    {post.is_archived && (
                                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-wider">
                                        Archived
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[12.5px] text-ink/55 mt-0.5 flex-wrap">
                                    {post.creator_handle && (
                                      <>
                                        <Link
                                          to={creatorProfileUrl}
                                          className="font-semibold text-ink/70 hover:text-[#1877F2] hover:underline cursor-pointer"
                                        >
                                          {post.creator_handle}
                                        </Link>
                                        <span>•</span>
                                      </>
                                    )}
                                    <span>
                                      {formatRelativeTime(post.created_at_iso, post.created_at)}
                                    </span>
                                    {post.location && (
                                      <>
                                        <span>•</span>
                                        <MapPin size={11.5} className="text-gold-deep shrink-0" />
                                        <span>{post.location}</span>
                                      </>
                                    )}
                                    {post.venue_distance_km > 0 && (
                                      <span className="hidden sm:inline text-gold-deep font-semibold">
                                        • {post.venue_distance_km} km away
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {!isOwnPost && (
                                  <motion.button
                                    whileHover={{ scale: 1.03 }}
                                    whileTap={{ scale: 0.97 }}
                                    type="button"
                                    onClick={() => setCollabTargetPost(post)}
                                    title={
                                      isAutoFollowed
                                        ? 'Following • Click to propose collaboration'
                                        : 'Collaborate or Book Creator'
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12.5px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <Handshake size={14} className="text-gold-deep" />
                                    <span>{isClientViewer ? 'Book' : 'Collaborate'}</span>
                                  </motion.button>
                                )}

                                {canManagePost && (
                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenPostMenuId((prev) =>
                                          prev === post.id ? null : post.id,
                                        )
                                      }
                                      title="Manage post"
                                      className="p-2 rounded-full text-ink/60 hover:text-ink hover:bg-[#F0F2F5] transition-colors cursor-pointer"
                                    >
                                      <MoreHorizontal size={18} />
                                    </button>
                                    <AnimatePresence>
                                      {openPostMenuId === post.id && (
                                        <motion.div
                                          initial={{ opacity: 0, y: -6, scale: 0.96 }}
                                          animate={{ opacity: 1, y: 0, scale: 1 }}
                                          exit={{ opacity: 0, y: -6, scale: 0.96 }}
                                          transition={{ duration: 0.16 }}
                                          className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-ink/15 shadow-xl py-1.5 z-30"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => openEditPostModal(post)}
                                            className="w-full px-3.5 py-2 text-left text-[13px] font-semibold text-ink hover:bg-[#F0F2F5] flex items-center gap-2.5 cursor-pointer transition-colors"
                                          >
                                            <Pencil size={14} className="text-ink/65" />
                                            <span>Update Post</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => void handleToggleArchivePost(post)}
                                            className="w-full px-3.5 py-2 text-left text-[13px] font-semibold text-ink hover:bg-[#F0F2F5] flex items-center gap-2.5 cursor-pointer transition-colors"
                                          >
                                            {post.is_archived ? (
                                              <>
                                                <ArchiveRestore size={14} className="text-ink/65" />
                                                <span>Unarchive Post</span>
                                              </>
                                            ) : (
                                              <>
                                                <Archive size={14} className="text-ink/65" />
                                                <span>Archive Post</span>
                                              </>
                                            )}
                                          </button>
                                          <div className="my-1 border-t border-ink/10" />
                                          <button
                                            type="button"
                                            onClick={() => void handleDeletePost(post)}
                                            className="w-full px-3.5 py-2 text-left text-[13px] font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer transition-colors"
                                          >
                                            <Trash2 size={14} />
                                            <span>Delete Post</span>
                                          </button>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Post Caption + Clickable Hashtags */}
                            <div className="px-5 sm:px-6 pb-3.5 space-y-1.5">
                              <p className="text-[14.5px] text-ink/90 leading-relaxed whitespace-pre-wrap">
                                {post.caption}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#1877F2]">
                                {hashtags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => setSearchQuery(post.project_type)}
                                    className="hover:underline cursor-pointer"
                                  >
                                    {tag}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Media Grid (Social-style crisp presentation with lightbox & video playback) */}
                            {validMediaUrls.length > 0 && (
                              <div
                                className={`relative bg-ink/5 border-y border-ink/10 ${
                                  validMediaUrls.length === 1
                                    ? ''
                                    : 'grid grid-cols-2 gap-0.5'
                                }`}
                              >
                                {validMediaUrls.slice(0, 4).map((url, idx) => {
                                  const isThreeFirst = validMediaUrls.length === 3 && idx === 0;
                                  const extraCount = validMediaUrls.length - 4;
                                  const isVid = isVideoMediaUrl(url);
                                  const cleanSrc = stripMediaFragment(url);
                                  const mediaKey = canonicalMediaKey(url) || `${post.id}-media-${idx}`;
                                  const videoRetryCount = failedVideos[mediaKey] ?? 0;

                                  if (isVid) {
                                    return (
                                      <div
                                        key={mediaKey}
                                        className={`relative overflow-hidden bg-black flex items-center justify-center ${
                                          isThreeFirst
                                            ? 'col-span-2 h-80'
                                            : validMediaUrls.length === 1
                                              ? 'w-full min-h-[260px] max-h-[520px]'
                                              : 'h-60'
                                        }`}
                                      >
                                        {videoRetryCount < 0 ? (
                                          <div className="p-6 text-center text-white/80 space-y-2">
                                            <Play size={28} className="mx-auto text-gold" />
                                            <p className="text-[13px] font-semibold">
                                              Video temporarily unavailable
                                            </p>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setFailedVideos((prev) => ({
                                                  ...prev,
                                                  [mediaKey]: Math.abs(prev[mediaKey] ?? 0) + 1,
                                                }))
                                              }
                                              className="px-3.5 py-1.5 rounded-lg bg-gold text-ink text-[12px] font-bold cursor-pointer hover:bg-gold-dark transition-colors"
                                            >
                                              Retry Playback
                                            </button>
                                          </div>
                                        ) : (
                                          <video
                                            key={`${mediaKey}-v${videoRetryCount}`}
                                            src={cleanSrc}
                                            controls
                                            playsInline
                                            preload="metadata"
                                            onPlay={() => {
                                              activePlayingVideosRef.current += 1;
                                            }}
                                            onPause={() => {
                                              activePlayingVideosRef.current = Math.max(
                                                0,
                                                activePlayingVideosRef.current - 1,
                                              );
                                            }}
                                            onEnded={() => {
                                              activePlayingVideosRef.current = Math.max(
                                                0,
                                                activePlayingVideosRef.current - 1,
                                              );
                                            }}
                                            onError={() =>
                                              setFailedVideos((prev) => ({
                                                ...prev,
                                                [mediaKey]: -(Math.abs(prev[mediaKey] ?? 0) + 1),
                                              }))
                                            }
                                            className="w-full h-full min-h-[240px] max-h-[520px] object-contain bg-black block"
                                          />
                                        )}
                                        <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[11px] font-semibold flex items-center gap-1.5">
                                          <Play size={11} className="fill-white text-white" />
                                          <span>Video</span>
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <button
                                      key={mediaKey}
                                      type="button"
                                      onClick={() =>
                                        openWallPictureLightbox(
                                          validMediaUrls,
                                          url,
                                          post.project_title,
                                          post.creator_name,
                                        )
                                      }
                                      className={`relative overflow-hidden bg-black/5 cursor-zoom-in group block text-left ${
                                        isThreeFirst
                                          ? 'col-span-2 h-80'
                                          : validMediaUrls.length === 1
                                            ? 'w-full max-h-[520px]'
                                            : 'h-60'
                                      }`}
                                    >
                                      <img
                                        src={cleanSrc}
                                        alt={`${post.project_title} frame ${idx + 1}`}
                                        loading="lazy"
                                        decoding="async"
                                        onError={() =>
                                          setBrokenMediaUrls((prev) => ({
                                            ...prev,
                                            [mediaKey]: true,
                                          }))
                                        }
                                        className={`w-full ${
                                          validMediaUrls.length === 1
                                            ? 'max-h-[520px] object-cover'
                                            : 'h-full object-cover'
                                        } transition-transform duration-300 ease-out group-hover:scale-[1.02]`}
                                      />
                                      {idx === 0 && (
                                        <div className="pointer-events-none absolute top-3 right-3 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md text-white text-[11.5px] font-semibold flex items-center gap-1.5 shadow-sm">
                                          {videoBadge ? (
                                            <>
                                              <Play size={11} className="fill-white text-white" />
                                              <span>Film</span>
                                            </>
                                          ) : (
                                            <>
                                              <Camera size={12} className="text-gold" />
                                              <span>{post.project_type}</span>
                                            </>
                                          )}
                                        </div>
                                      )}
                                      {idx === 3 && extraCount > 0 && (
                                        <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center text-white text-[28px] font-bold">
                                          +{extraCount}
                                        </div>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Verified Project Summary Strip (Matches Screenshot 2) */}
                            <div className="mx-5 sm:mx-6 mt-3.5 p-3.5 rounded-xl bg-[#F0F2F5] border border-ink/5 flex flex-wrap items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="text-[10.5px] uppercase tracking-wider font-bold text-forest">
                                  {post.project_type} • Client: {post.client_name}
                                </div>
                                <div className="text-[15px] font-bold text-ink mt-0.5 truncate">
                                  {post.project_title}
                                </div>
                                {post.completed_date && (
                                  <div className="text-[11.5px] text-ink/55 mt-0.5">
                                    {post.completed_date}
                                  </div>
                                )}
                              </div>
                              {post.deliverables_summary && (
                                <span className="text-[12px] font-semibold text-ink/75 bg-white px-3 py-1.5 rounded-lg border border-ink/10 shrink-0">
                                  {post.deliverables_summary}
                                </span>
                              )}
                            </div>

                            {/* Likes & Comments Counter Row */}
                            <div className="px-5 sm:px-6 py-2.5 flex items-center justify-between text-[13px] text-ink/60 border-b border-ink/10">
                              <div className="inline-flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center shadow-xs">
                                  <Heart size={11} className="fill-white" />
                                </span>
                                <span className="font-semibold text-ink/75">
                                  {post.likes_count}
                                </span>
                                {isAutoFollowed && !isOwnPost && (
                                  <span className="text-[11.5px] font-semibold text-gold-deep">
                                    • Following
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedComments((prev) => ({
                                      ...prev,
                                      [post.id]: !prev[post.id],
                                    }))
                                  }
                                  className="hover:underline cursor-pointer"
                                >
                                  {post.comments.length}{' '}
                                  {post.comments.length === 1 ? 'comment' : 'comments'}
                                </button>
                                {shareCount > 0 && (
                                  <span>
                                    {shareCount} {shareCount === 1 ? 'share' : 'shares'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Facebook-style 3-Button Interactive Action Bar */}
                            <div className="px-3 sm:px-4 py-1.5 grid grid-cols-3 gap-1 border-b border-ink/10">
                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                onClick={() => void handleLikePost(post)}
                                className={`py-2 rounded-xl inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold transition-colors cursor-pointer ${
                                  post.liked_by_me
                                    ? 'text-danger bg-danger/5 hover:bg-danger/10'
                                    : 'text-ink/70 hover:bg-[#F0F2F5] hover:text-ink'
                                }`}
                              >
                                <Heart
                                  size={18}
                                  className={
                                    post.liked_by_me ? 'fill-danger text-danger' : undefined
                                  }
                                />
                                <span>{post.liked_by_me ? 'Liked' : 'Like'}</span>
                              </motion.button>

                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                onClick={() =>
                                  setExpandedComments((prev) => ({
                                    ...prev,
                                    [post.id]: !prev[post.id],
                                  }))
                                }
                                className="py-2 rounded-xl inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-ink/70 hover:bg-[#F0F2F5] hover:text-ink transition-colors cursor-pointer"
                              >
                                <MessageCircle size={18} />
                                <span>Comment</span>
                              </motion.button>

                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                onClick={() => handleSharePostLink(post)}
                                className="py-2 rounded-xl inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-ink/70 hover:bg-[#F0F2F5] hover:text-ink transition-colors cursor-pointer"
                              >
                                <Share2 size={17} />
                                <span>Share</span>
                              </motion.button>
                            </div>

                            {/* Animated Expandable Comments Thread */}
                            <AnimatePresence initial={false}>
                              {isCommentsOpen && post.comments.length > 0 && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.22, ease: 'easeOut' }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-5 sm:px-6 pt-3.5 pb-1 space-y-3">
                                    {post.comments.map((cm) => {
                                      const commenterProfileUrl = cm.author_id
                                        ? getCreatorProfilePath(cm.author_id)
                                        : null;
                                      return (
                                        <div key={cm.id} className="flex items-start gap-2.5">
                                          {commenterProfileUrl ? (
                                            <Link
                                              to={commenterProfileUrl}
                                              title={`View ${cm.author_name}'s profile`}
                                              className="shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
                                            >
                                              <AvatarCircle
                                                src={cm.author_avatar}
                                                name={cm.author_name}
                                                sizeClass="w-8 h-8"
                                                textClass="text-[11px]"
                                              />
                                            </Link>
                                          ) : (
                                            <AvatarCircle
                                              src={cm.author_avatar}
                                              name={cm.author_name}
                                              sizeClass="w-8 h-8"
                                              textClass="text-[11px]"
                                            />
                                          )}
                                          <div className="min-w-0 flex-1">
                                            <div className="inline-block max-w-full px-3.5 py-2 rounded-2xl bg-[#F0F2F5]">
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                {commenterProfileUrl ? (
                                                  <Link
                                                    to={commenterProfileUrl}
                                                    className="text-[13px] font-bold text-ink hover:text-[#1877F2] hover:underline transition-colors cursor-pointer"
                                                  >
                                                    {cm.author_name}
                                                  </Link>
                                                ) : (
                                                  <span className="text-[13px] font-bold text-ink">
                                                    {cm.author_name}
                                                  </span>
                                                )}
                                                <span className="px-2 py-0.5 rounded-full bg-gold/20 text-gold-deep text-[9.5px] font-bold uppercase">
                                                  {cm.author_role}
                                                </span>
                                              </div>
                                              <p className="text-[13.5px] text-ink/85 mt-0.5 leading-snug">
                                                {cm.text}
                                              </p>
                                            </div>
                                            <div className="text-[11px] text-ink/50 mt-1 ml-2">
                                              {formatRelativeTime(cm.created_at_iso, cm.created_at)}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Inline Pill Comment Composer (Matches Screenshot 2) */}
                            <form
                              onSubmit={(e) => void handleAddComment(post.id, e)}
                              className="px-5 sm:px-6 py-3.5 flex items-center gap-2.5"
                            >
                              <AvatarCircle
                                src={user?.avatar_url}
                                name={user?.full_name || user?.email || 'Member'}
                                sizeClass="w-9 h-9"
                                textClass="text-[12px]"
                              />
                              <div className="flex-1 flex items-center bg-[#F0F2F5] border border-transparent focus-within:border-gold focus-within:bg-white rounded-full px-4 py-2 transition-all">
                                <input
                                  type="text"
                                  value={commentInputs[post.id] ?? ''}
                                  onChange={(e) =>
                                    setCommentInputs((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Write a comment as ${user?.full_name || 'Member'}...`}
                                  className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink/45 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCommentInputs((prev) => ({
                                      ...prev,
                                      [post.id]: `${prev[post.id] ?? ''} 🔥🎬`,
                                    }))
                                  }
                                  title="Add reaction"
                                  className="text-ink/50 hover:text-gold-deep mr-2.5 transition-colors cursor-pointer"
                                >
                                  <Smile size={17} />
                                </button>
                                <button
                                  type="submit"
                                  title="Send comment"
                                  className="text-[#1877F2] hover:opacity-80 transition-opacity cursor-pointer"
                                >
                                  <Send size={16} />
                                </button>
                              </div>
                            </form>
                          </motion.article>
                        );
                      })
                    )}
                  </section>

                  {/* RIGHT STICKY DISCOVERY SIDEBAR (4 cols on xl — Eliminates Empty Side Margins) */}
                  <aside className="hidden xl:block xl:col-span-4 space-y-5 sticky top-4">
                    {/* Active Creators Directory Card */}
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.32, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                      className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-2">
                          <MapPin size={16} className="text-gold-deep" />
                          <h2 className="text-[17px] font-bold text-ink">Active Creators</h2>
                        </div>
                        {activeCreators.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowAllCreatorsModal(true)}
                            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                          >
                            <span>See all</span>
                            <ArrowRight size={13} />
                          </button>
                        )}
                      </div>

                      {activeCreators.length === 0 ? (
                        <p className="text-[13px] text-ink/55 leading-relaxed">
                          Verified studios appear here as soon as they publish completed jobs to
                          the Community Wall.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {activeCreators.slice(0, 6).map((creator) => {
                            const isSelected = selectedCreatorFilter === creator.id;
                            return (
                              <div
                                key={creator.id}
                                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-all ${
                                  isSelected
                                    ? 'bg-gold/10 border-gold/40'
                                    : 'bg-canvas/50 border-transparent hover:bg-[#F0F2F5] hover:border-ink/10'
                                }`}
                              >
                                <Link
                                  to={getCreatorProfilePath(creator.id)}
                                  className="flex items-center gap-3 min-w-0 flex-1 group"
                                >
                                  <div className="relative shrink-0">
                                    <AvatarCircle
                                      src={creator.avatar}
                                      name={creator.name}
                                      sizeClass="w-11 h-11"
                                      textClass="text-[13.5px]"
                                    />
                                    <span
                                      title="Verified Cabmora Creator"
                                      className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-[14px] font-bold text-ink group-hover:text-[#1877F2] group-hover:underline truncate">
                                      {creator.name}
                                    </div>
                                    <div className="text-[12px] text-ink/55 truncate">
                                      {creator.location} • {creator.completedJobsCount}{' '}
                                      {creator.completedJobsCount === 1 ? 'job' : 'jobs'}
                                    </div>
                                  </div>
                                </Link>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedCreatorFilter((prev) =>
                                      prev === creator.id ? null : creator.id,
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold shrink-0 transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-gold text-ink'
                                      : 'bg-white border border-ink/10 text-ink/75 hover:border-gold hover:text-ink'
                                  }`}
                                >
                                  {isSelected ? 'Filtered' : 'Filter'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>

                    {/* Studio Network Pulse Card */}
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.34, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                      className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h2 className="text-[17px] font-bold text-ink">Community Pulse</h2>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          Live
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="p-3.5 rounded-xl bg-[#F0F2F5]">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Showcases
                          </div>
                          <div className="text-[22px] font-bold text-ink mt-0.5">
                            {feed.posts.filter((p) => !p.is_archived).length}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#F0F2F5]">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Creators
                          </div>
                          <div className="text-[22px] font-bold text-ink mt-0.5">
                            {activeCreators.length}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsFollowersModalOpen(true)}
                          className="p-3.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-left transition-colors cursor-pointer"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Followers
                          </div>
                          <div className="text-[22px] font-bold text-ink mt-0.5">
                            {feed.followers.length}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsNotificationsModalOpen(true)}
                          className="p-3.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-left transition-colors cursor-pointer"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Collabs
                          </div>
                          <div className="text-[22px] font-bold text-ink mt-0.5">
                            {feed.collaborations.length}
                          </div>
                        </button>
                      </div>

                      <div className="space-y-2 pt-1">
                        {!isClientViewer && (
                          <button
                            type="button"
                            onClick={() => setIsShareModalOpen(true)}
                            className="w-full py-2.5 rounded-xl bg-forest hover:bg-forest-dark text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                          >
                            <Plus size={15} className="text-gold" />
                            <span>Share Completed Job</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsNotificationsModalOpen(true)}
                          className="w-full py-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Handshake size={15} className="text-gold-deep" />
                          <span>
                            Collaboration Desk
                            {pendingCollaborationsCount > 0
                              ? ` (${pendingCollaborationsCount} pending)`
                              : ''}
                          </span>
                        </button>
                      </div>
                    </motion.div>
                  </aside>
                </div>
              </div>
            )}
          </main>

          {/* Modal 0: Notifications — Studio Collaboration Desk & Collaboration Requests */}
          {isNotificationsModalOpen && (
            <Modal
              open
              onOpenChange={(next) => !next && setIsNotificationsModalOpen(false)}
              size="md"
              title={`Studio Collaboration Desk • Collaboration Requests (${feed.collaborations.length})`}
            >
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-[#F0F2F5] border border-ink/10 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold-deep font-bold flex items-center gap-1.5">
                      <Handshake size={13} /> Incoming & Active Requests
                    </div>
                    <p className="text-[12.5px] text-ink/70 mt-0.5">
                      Accept or decline collaboration & booking proposals from creators and clients.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotificationsModalOpen(false);
                      setIsFollowersModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-ink/15 text-ink text-[11.5px] font-semibold hover:border-gold transition-colors shrink-0 cursor-pointer"
                  >
                    Followers ({feed.followers.length})
                  </button>
                </div>

                {feed.collaborations.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-ink/10 bg-canvas text-center text-[13px] text-ink/60">
                    No collaboration requests yet.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                    {feed.collaborations.map((col) => (
                      <div
                        key={col.id}
                        className="p-4 rounded-2xl border border-ink/10 bg-white space-y-3 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarCircle
                              src={col.requester_avatar}
                              name={col.requester_name}
                              sizeClass="w-10 h-10"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[13.5px] text-ink truncate">
                                  {col.requester_name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-gold/20 text-gold-deep text-[9px] font-bold uppercase">
                                  {col.requester_role}
                                </span>
                              </div>
                              <div className="text-[12px] text-gold-deep font-semibold truncate">
                                {col.proposed_role}
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] text-ink/50 shrink-0">
                            {col.created_at}
                          </span>
                        </div>

                        <div className="text-[12.5px] text-ink/80 bg-[#F0F2F5] p-3 rounded-xl border border-ink/5">
                          <div className="font-bold text-ink">{col.project_title}</div>
                          <div className="text-[11.5px] text-gold-deep font-semibold mt-0.5">
                            {col.proposed_date} • {col.budget_or_split}
                          </div>
                          <p className="mt-1.5 text-ink/75 leading-relaxed">{col.message}</p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            className={`text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                              col.status === 'accepted'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : col.status === 'declined'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {col.status}
                          </span>

                          {col.status === 'pending' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRespondCollaboration(col.id, 'accept')}
                                className="px-3.5 py-1.5 rounded-xl bg-forest text-white hover:bg-forest-dark text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Check size={13} className="text-gold" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRespondCollaboration(col.id, 'decline')}
                                className="px-3.5 py-1.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <X size={13} />
                                <span>Decline</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Modal>
          )}

          {/* Modal 0B: Studio Audience — Who Is Following You (Followers Only) */}
          {isFollowersModalOpen && (
            <Modal
              open
              onOpenChange={(next) => !next && setIsFollowersModalOpen(false)}
              size="md"
              title={`Studio Audience • Who Is Following You (${feed.followers.length})`}
            >
              <div className="space-y-4">
                <p className="text-[12.5px] text-ink/70">
                  Creators & clients following your studio (your outgoing following list is kept
                  private).
                </p>
                {feed.followers.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-ink/10 bg-canvas text-center text-[13px] text-ink/60">
                    No followers yet. Creators and clients who like your completed jobs will appear
                    here automatically.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                    {feed.followers.map((fol) => (
                      <div
                        key={fol.id}
                        className="p-3.5 rounded-2xl bg-white border border-ink/10 flex items-center justify-between gap-3 shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarCircle src={fol.avatar} name={fol.name} sizeClass="w-10 h-10" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13.5px] font-bold text-ink truncate">
                                {fol.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-full bg-gold/20 text-gold-deep text-[9.5px] font-bold uppercase">
                                {fol.role}
                              </span>
                            </div>
                            <div className="text-[12px] text-ink/65 truncate">
                              {fol.specialization}
                            </div>
                            <div className="text-[11px] text-gold-deep font-medium mt-0.5">
                              Followed {formatRelativeTime(fol.followed_at_iso, fol.followed_at)}
                              {fol.auto_followed_via_like ? ' • Auto-followed on first like' : ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Modal>
          )}

          {/* Modal 1: Share Completed Job to Community (ONLY Completed projects allowed) */}
          {isShareModalOpen && (
            <Modal
              open
              onOpenChange={(next) => !next && setIsShareModalOpen(false)}
              size="md"
              title="Post Completed Studio Job to Community"
            >
              <form onSubmit={(e) => void handleShareCompletedJob(e)} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-sand border border-gold/40 text-[12.5px] text-ink/80 flex items-start gap-2.5">
                  <CheckCircle2 size={16} className="text-gold shrink-0 mt-0.5" />
                  <span>
                    <strong>Verified Portfolio Policy:</strong> Only projects marked{' '}
                    <strong>Delivered</strong> or <strong>Closed</strong> in your studio workspace
                    can be shared to the Cabmora Community feed.
                  </span>
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                    Select Completed Studio Project
                  </label>
                  <select
                    value={selectedCompletedId}
                    onChange={(e) => setSelectedCompletedId(e.target.value)}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13px] font-medium outline-none focus:border-gold bg-white"
                  >
                    {completedProjects.length === 0 ? (
                      <option value="">No delivered projects available yet</option>
                    ) : (
                      completedProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          ✓ {p.title} — {p.customer_name || 'Studio Client'}
                          {p.location ? ` (${p.location})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                    Production Story, Lighting Setup & Collaboration Callout
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={shareCaption}
                    onChange={(e) => setShareCaption(e.target.value)}
                    placeholder="Share your shoot story, deliverables, and what creator or client collaborations you're open to..."
                    className="w-full border border-ink/15 rounded-xl p-3.5 text-[13px] outline-none focus:border-gold"
                  />
                </div>

                {/* Attach Photos or Videos to Community Post */}
                <div className="space-y-2">
                  <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60">
                    Attach Photos or Videos (Optional — auto-uses project gallery if empty)
                  </label>
                  <div
                    onClick={() => shareFileInputRef.current?.click()}
                    className="border-2 border-dashed border-ink/15 hover:border-gold rounded-xl p-4 text-center cursor-pointer transition-colors bg-canvas/50"
                  >
                    <Upload size={18} className="mx-auto text-gold-deep mb-1" />
                    <div className="text-[12.5px] font-semibold text-ink">
                      {uploadingShareMedia
                        ? 'Uploading media…'
                        : 'Click to attach images or videos (JPG, PNG, WEBP, MP4, MOV)'}
                    </div>
                    <input
                      ref={shareFileInputRef}
                      type="file"
                      multiple
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadShareMedia(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {shareAttachments.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {shareAttachments.map((att, idx) => (
                        <div
                          key={att.storage_ref}
                          className="relative rounded-lg overflow-hidden border border-ink/15 bg-black/5 h-24"
                        >
                          {att.media_type === 'video' ? (
                            <video
                              src={stripMediaFragment(att.preview_url)}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover bg-black"
                            />
                          ) : (
                            <img
                              src={stripMediaFragment(att.preview_url)}
                              alt={att.filename}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setShareAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove attachment"
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsShareModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ink/15 text-[12.5px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || uploadingShareMedia || completedProjects.length === 0}
                    className="px-5 py-2 rounded-xl bg-gold text-ink font-semibold text-[12.5px] hover:bg-gold-dark disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 size={14} />
                    <span>{submitting ? 'Publishing...' : 'Publish Completed Job'}</span>
                  </button>
                </div>
              </form>
            </Modal>
          )}

          {/* Modal 1b: Update / Edit Community Post */}
          {editingPost && (
            <Modal
              open
              onOpenChange={(next) => !next && setEditingPost(null)}
              size="md"
              title="Update Community Post"
            >
              <form onSubmit={(e) => void handleSavePostEdit(e)} className="space-y-4">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Project / Post Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                      Location
                    </label>
                    <input
                      type="text"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                      Deliverables Summary
                    </label>
                    <input
                      type="text"
                      value={editDeliverables}
                      onChange={(e) => setEditDeliverables(e.target.value)}
                      className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Caption
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={editCaption}
                    onChange={(e) => setEditCaption(e.target.value)}
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-ink/10">
                  <button
                    type="button"
                    onClick={() => setEditingPost(null)}
                    className="px-4 py-2 rounded-xl border border-ink/15 text-[12.5px] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPostEdit || !editCaption.trim()}
                    className="px-5 py-2 rounded-xl bg-gold text-ink font-semibold text-[12.5px] hover:bg-gold-dark disabled:opacity-50 cursor-pointer"
                  >
                    {savingPostEdit ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </Modal>
          )}

          {/* Modal 2: Propose Collaboration / Book Creator */}
          {collabTargetPost && (
            <Modal
              open
              onOpenChange={(next) => !next && setCollabTargetPost(null)}
              size="md"
              title={`Collaborate with ${collabTargetPost.creator_name}`}
            >
              <form onSubmit={(e) => void handleSendCollaboration(e)} className="space-y-4">
                <p className="text-[13px] text-ink/65">
                  Send a direct collaboration or booking proposal referencing{' '}
                  <strong className="text-ink">{collabTargetPost.project_title}</strong>.{' '}
                  {collabTargetPost.creator_name} can accept or decline from their Collaboration
                  Desk.
                </p>

                <div>
                  <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                    Proposed Collaboration Role
                  </label>
                  <input
                    type="text"
                    required
                    value={proposedRole}
                    onChange={(e) => setProposedRole(e.target.value)}
                    placeholder={
                      isClientViewer
                        ? 'e.g. Full Event Photography & Film Coverage'
                        : 'e.g. Second Shooter / Aerial Cinematographer'
                    }
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13px] outline-none focus:border-gold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                      Target Shoot Date
                    </label>
                    <input
                      type="text"
                      required
                      value={proposedDate}
                      onChange={(e) => setProposedDate(e.target.value)}
                      placeholder="e.g. 14 Oct 2026"
                      className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13px] outline-none focus:border-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                      Day Rate / Budget
                    </label>
                    <input
                      type="text"
                      required
                      value={budgetOrSplit}
                      onChange={(e) => setBudgetOrSplit(e.target.value)}
                      placeholder="e.g. £1,500 or 30% Split"
                      className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13px] outline-none focus:border-gold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-ink/60 mb-1">
                    Collaboration Brief & Gear/Project Notes
                  </label>
                  <textarea
                    rows={3}
                    value={collabMessage}
                    onChange={(e) => setCollabMessage(e.target.value)}
                    placeholder="Describe the project scope, location, and how you'd like to work together..."
                    className="w-full border border-ink/15 rounded-xl p-3 text-[13px] outline-none focus:border-gold"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCollabTargetPost(null)}
                    className="px-4 py-2 rounded-xl border border-ink/15 text-[12.5px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-gold text-ink font-semibold text-[12.5px] hover:bg-gold-dark disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Handshake size={14} />
                    <span>{submitting ? 'Sending...' : 'Send Collaboration Request'}</span>
                  </button>
                </div>
              </form>
            </Modal>
          )}

          {/* Modal 3: See All Active Creators Directory */}
          {showAllCreatorsModal && (
            <Modal
              open
              onOpenChange={(next) => !next && setShowAllCreatorsModal(false)}
              size="md"
              title="Verified Cabmora Creators"
            >
              <div className="space-y-3">
                {activeCreators.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-ink/10 bg-canvas text-center text-[13px] text-ink/60">
                    No creators have published completed jobs yet.
                  </div>
                ) : (
                  activeCreators.map((creator) => (
                    <div
                      key={creator.id}
                      className="p-3.5 rounded-2xl border border-ink/10 bg-canvas flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllCreatorsModal(false);
                          openCreatorProfile(creator.id);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <AvatarCircle
                          src={creator.avatar}
                          name={creator.name}
                          sizeClass="w-12 h-12"
                          textClass="text-[15px]"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-[14px] text-ink group-hover:text-forest group-hover:underline truncate">
                              {creator.name}
                            </span>
                            {creator.distanceKm > 0 && (
                              <span className="text-[11px] text-gold font-semibold">
                                • {creator.distanceKm} km
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-ink/65 truncate">
                            {creator.roleLabel}
                          </div>
                          <div className="text-[11px] text-ink/50">
                            {creator.location} • {creator.completedJobsCount} Completed Studio{' '}
                            {creator.completedJobsCount === 1 ? 'Job' : 'Jobs'}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAllCreatorsModal(false);
                            openCreatorProfile(creator.id);
                          }}
                          className="px-3 py-2 rounded-xl border border-ink/15 text-ink hover:border-gold text-[12px] font-semibold cursor-pointer transition-colors"
                        >
                          Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAllCreatorsModal(false);
                            openBookOrCollabForCreator(creator);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-forest text-canvas hover:bg-gold hover:text-ink text-[12px] font-semibold cursor-pointer transition-colors"
                        >
                          Collaborate
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Modal>
          )}

          {/* Community Wall Full-Screen Picture Preview Lightbox */}
          {wallLightbox && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Picture preview for ${wallLightbox.title}`}
              onClick={() => setWallLightbox(null)}
              onTouchStart={(e) => {
                lightboxTouchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = lightboxTouchStartX.current;
                const endX = e.changedTouches[0]?.clientX ?? null;
                lightboxTouchStartX.current = null;
                if (startX === null || endX === null || wallLightbox.urls.length <= 1) return;
                const delta = endX - startX;
                if (delta < -40) {
                  setWallLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null,
                  );
                } else if (delta > 40) {
                  setWallLightbox((prev) =>
                    prev
                      ? { ...prev, index: (prev.index - 1 + prev.urls.length) % prev.urls.length }
                      : null,
                  );
                }
              }}
              className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-between p-4 sm:p-6 select-none"
            >
              {/* Lightbox Header */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-5xl flex items-center justify-between gap-4 text-white"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold truncate">{wallLightbox.title}</div>
                  <div className="text-[12px] text-white/65">
                    {wallLightbox.creatorName} • Photo {wallLightbox.index + 1} of{' '}
                    {wallLightbox.urls.length}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWallLightbox(null)}
                  aria-label="Close picture preview"
                  className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Lightbox Main Image & Prev/Next Arrows */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative flex-1 w-full max-w-5xl flex items-center justify-center my-4 min-h-0"
              >
                {wallLightbox.urls.length > 1 && (
                  <button
                    type="button"
                    aria-label="Previous picture"
                    onClick={() =>
                      setWallLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index - 1 + prev.urls.length) % prev.urls.length,
                            }
                          : null,
                      )
                    }
                    className="absolute left-1 sm:left-3 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={24} />
                  </button>
                )}

                <img
                  src={stripMediaFragment(wallLightbox.urls[wallLightbox.index] ?? '')}
                  alt={`${wallLightbox.title} (${wallLightbox.index + 1})`}
                  className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl"
                />

                {wallLightbox.urls.length > 1 && (
                  <button
                    type="button"
                    aria-label="Next picture"
                    onClick={() =>
                      setWallLightbox((prev) =>
                        prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null,
                      )
                    }
                    className="absolute right-1 sm:right-3 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight size={24} />
                  </button>
                )}
              </div>

              {/* Thumbnail Strip for Quick Jump */}
              {wallLightbox.urls.length > 1 ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-2 overflow-x-auto max-w-full pb-1"
                >
                  {wallLightbox.urls.map((u, idx) => (
                    <button
                      key={`${u}-${idx}`}
                      type="button"
                      onClick={() =>
                        setWallLightbox((prev) => (prev ? { ...prev, index: idx } : null))
                      }
                      className={`w-14 h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                        idx === wallLightbox.index
                          ? 'border-gold scale-105 opacity-100'
                          : 'border-transparent opacity-55 hover:opacity-90'
                      }`}
                    >
                      <img src={stripMediaFragment(u)} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-[11.5px] text-white/50">
                  Press Esc or click outside to close
                </div>
              )}
            </div>
          )}
        </>
      )}
    </PortalShell>
  );
}
