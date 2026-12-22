import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
  MoreVertical,
  Bell,
  BookOpen,
  ChevronDown,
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
import { useDashboardTheme } from '@/shared/portal/theme';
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
import { formatRelativeTime, isVideoMediaUrl } from '@/shared/community/communityUtils';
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
        className={`${sizeClass} rounded-full object-cover border border-gold/50 shrink-0`}
      />
    );
  }
  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${textClass} rounded-full bg-gold/20 border border-gold/50 text-gold font-serif font-semibold flex items-center justify-center shrink-0`}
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
  const [submitting, setSubmitting] = useState(false);

  // Facebook-style Creator Profile View state (supports both /community/creators/:creatorId and ?creator=<id>)
  const selectedProfileCreatorId = routeCreatorId || searchParams.get('creator');
  const [activeCreatorProfile, setActiveCreatorProfile] =
    useState<CommunityCreatorProfileDto | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);

  // Interactive Filters & Search
  const [dashboardTheme] = useDashboardTheme();
  const isDarkTheme = dashboardTheme === 'dark';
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
    const id = window.setInterval(() => setTimeTick((t) => t + 1), 30000);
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
    const syncFromServer = () => {
      collaborationApi
        .getCommunityFeed()
        .then((serverFeed) => {
          if (active) {
            setFeed(serverFeed);
            setLoadingFeed(false);
          }
        })
        .catch(() => {
          if (active) setLoadingFeed(false);
        });
    };
    syncFromServer();
    const pollTimer = window.setInterval(syncFromServer, 5000);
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
      setFeed(updated);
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
      setFeed(updated);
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
      setFeed(updated);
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
      setFeed(refreshedFeed);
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
      setFeed(updated);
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
      setFeed(updated);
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
      setFeed(updated);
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
      setFeed(updated);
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
      setFeed(updated);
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
          {toast && (
            <div className="fixed top-6 right-6 z-50 bg-forest text-canvas border border-gold px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-[13px] font-semibold">
              <Sparkles size={16} className="text-gold shrink-0" />
              <span>{toast}</span>
            </div>
          )}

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

          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto bg-canvas">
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
            <div className="max-w-[920px] mx-auto">
              <div className="min-w-0">
                <div className="bg-forest-dark text-canvas rounded-3xl border border-gold/30 shadow-2xl overflow-hidden">
                  {/* 1. HERO COMMUNITY HEADER */}
                  <div className="relative px-5 sm:px-8 pt-7 pb-6 bg-gradient-to-b from-forest via-forest-dark to-forest-dark border-b border-canvas/10">
                    <Clapperboard
                      size={120}
                      className="hidden sm:block absolute right-6 top-6 text-gold/10 -rotate-12 pointer-events-none"
                    />

                    <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-6">
                      {/* Top-Left: CABMORA Community Brand Lockup */}
                      <div className="text-center sm:text-left space-y-1">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-10 h-10 rounded-xl bg-gold/15 border border-gold/50 flex items-center justify-center font-serif font-bold text-gold text-[18px] shadow-md">
                            CM
                          </div>
                          <div>
                            <div className="text-[12px] font-bold uppercase tracking-[0.24em] text-canvas/90 leading-none">
                              CABMORA
                            </div>
                            <h1 className="font-serif text-[26px] sm:text-[30px] font-bold text-gold leading-tight">
                              Community
                            </h1>
                          </div>
                        </div>
                        <p className="text-[12px] italic text-canvas/75 tracking-wide">
                          Connect • Collaborate • Grow
                        </p>
                      </div>

                      {/* Top-Right: Search Circle & Book / Collaborate Circle Buttons */}
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => searchInputRef.current?.focus()}
                          title="Search creators"
                          className="w-12 h-12 rounded-full bg-forest-light/80 border border-canvas/15 hover:border-gold text-canvas hover:text-gold flex items-center justify-center transition-all cursor-pointer shadow-md"
                        >
                          <Search size={19} />
                        </button>

                        {feed.posts.some((p) => !p.is_archived && p.creator_id !== user?.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              const firstOtherPost = feed.posts.find(
                                (p) => !p.is_archived && p.creator_id !== user?.id,
                              );
                              if (firstOtherPost) setCollabTargetPost(firstOtherPost);
                            }}
                            className="h-12 px-4 rounded-full bg-forest-light/80 border border-gold/40 hover:bg-gold hover:text-ink text-canvas flex flex-col items-center justify-center transition-all cursor-pointer shadow-md"
                          >
                            <BookOpen size={15} className="text-gold group-hover:text-ink" />
                            <span className="text-[10.5px] font-bold leading-tight mt-0.5">
                              Book
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2. SEARCH BAR — Strictly follows active Light / Dark Theme */}
                    <div
                      className={`mt-6 flex items-center rounded-full px-4 py-2.5 shadow-sm border transition-colors ${
                        isDarkTheme
                          ? 'bg-forest-dark border-canvas/20 focus-within:border-gold text-canvas'
                          : 'bg-white border-ink/15 focus-within:border-gold text-ink'
                      }`}
                    >
                      <Search
                        size={18}
                        className={`shrink-0 ${isDarkTheme ? 'text-canvas/60' : 'text-ink/50'}`}
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search creators or completed jobs..."
                        className={`flex-1 bg-transparent px-3 text-[13.5px] outline-none ${
                          isDarkTheme
                            ? 'text-canvas placeholder:text-canvas/50'
                            : 'text-ink placeholder:text-ink/45'
                        }`}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className={`mr-2 cursor-pointer ${
                            isDarkTheme
                              ? 'text-canvas/55 hover:text-canvas'
                              : 'text-ink/45 hover:text-ink'
                          }`}
                        >
                          <X size={15} />
                        </button>
                      )}
                      <div
                        className={`h-5 w-px mx-2 ${isDarkTheme ? 'bg-canvas/20' : 'bg-ink/15'}`}
                      />
                      <button
                        type="button"
                        onClick={handleUseMyLocation}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                          nearbyLocationActive
                            ? 'bg-gold text-ink'
                            : isDarkTheme
                              ? 'text-gold hover:bg-forest-light'
                              : 'text-ink hover:bg-canvas'
                        }`}
                      >
                        <Navigation size={13} className="fill-current" />
                        <span>Use My Location</span>
                      </button>
                    </div>

                    {/* Active vs Archived Filter Bar (when creator has archived posts) */}
                    {(archivedPostsCount > 0 || showArchivedOnly) && (
                      <div className="mt-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowArchivedOnly(false)}
                          className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                            !showArchivedOnly
                              ? 'bg-gold text-ink'
                              : 'bg-forest-light/70 text-canvas/75 hover:text-canvas border border-canvas/15'
                          }`}
                        >
                          Community Feed
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowArchivedOnly(true)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                            showArchivedOnly
                              ? 'bg-gold text-ink'
                              : 'bg-forest-light/70 text-canvas/75 hover:text-canvas border border-canvas/15'
                          }`}
                        >
                          <Archive size={13} />
                          <span>My Archived ({archivedPostsCount})</span>
                        </button>
                      </div>
                    )}

                    {/* 3. ACTIVE CREATORS CAROUSEL — Only shown when real creators have published posts */}
                    {activeCreators.length > 0 && (
                      <div className="mt-6">
                        <div className="flex items-center justify-between mb-3.5">
                          <div className="inline-flex items-center gap-2 text-[15px] font-bold text-white">
                            <MapPin size={16} className="text-gold fill-gold/20" />
                            <span>Active Creators</span>
                            {selectedCreatorFilter && (
                              <button
                                type="button"
                                onClick={() => setSelectedCreatorFilter(null)}
                                className="ml-2 px-2.5 py-0.5 rounded-full bg-gold/20 text-gold text-[11px] font-semibold hover:bg-gold hover:text-ink cursor-pointer"
                              >
                                Clear filter ✕
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAllCreatorsModal(true)}
                            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-gold hover:underline cursor-pointer"
                          >
                            <span>See all</span>
                            <ArrowRight size={14} />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                          {activeCreators.slice(0, 6).map((creator) => {
                            const isSelected = selectedCreatorFilter === creator.id;
                            return (
                              <div
                                key={creator.id}
                                className="flex flex-col items-center text-center group"
                              >
                                <Link
                                  to={getCreatorProfilePath(creator.id)}
                                  title={`View ${creator.name}'s profile`}
                                  className="relative cursor-pointer focus:outline-none block"
                                >
                                  <div
                                    className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full p-[2.5px] transition-transform group-hover:scale-105 ${
                                      isSelected
                                        ? 'bg-gold ring-2 ring-gold/60'
                                        : 'bg-gradient-to-tr from-gold-deep via-gold to-gold-tint'
                                    }`}
                                  >
                                    <AvatarCircle
                                      src={creator.avatar}
                                      name={creator.name}
                                      sizeClass="w-full h-full border-2 border-forest-dark"
                                      textClass="text-[18px]"
                                    />
                                  </div>
                                  <span
                                    title="Verified Cabmora Creator"
                                    className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-forest-dark"
                                  />
                                </Link>
                                <Link
                                  to={getCreatorProfilePath(creator.id)}
                                  className="mt-2 text-[12px] font-semibold text-canvas/90 group-hover:text-gold hover:underline truncate max-w-[100px] cursor-pointer"
                                >
                                  {creator.name}
                                </Link>
                                <span className="text-[10px] text-canvas/55 truncate max-w-[100px]">
                                  {creator.completedJobsCount}{' '}
                                  {creator.completedJobsCount === 1 ? 'job' : 'jobs'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Verified Completed-Job Rule Pill Bar */}
                  <div className="px-5 sm:px-8 py-3 bg-forest border-b border-canvas/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[11.5px] text-canvas/85">
                      <Lock size={13} className="text-gold shrink-0" />
                      <span>
                        <strong className="text-gold">Verified Portfolio Feed:</strong> Only{' '}
                        <strong>Completed Studio Jobs</strong> can be posted. First like on any post
                        automatically follows the creator.
                      </span>
                    </div>
                    {!isClientViewer && (
                      <button
                        type="button"
                        onClick={() => setIsShareModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-full bg-gold text-ink font-bold text-[11.5px] hover:bg-gold-dark flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Share2 size={12} />
                        <span>Share Completed Job ({completedProjects.length})</span>
                      </button>
                    )}
                  </div>

                  {/* COMMUNITY FEED CARDS */}
                  <div className="p-4 sm:p-6 space-y-5 bg-forest-dark">
                    {loadingFeed ? (
                      <div className="p-10 rounded-2xl bg-forest border border-canvas/10 text-center">
                        <p className="text-[14px] text-canvas/70">
                          Loading live Cabmora Community feed...
                        </p>
                      </div>
                    ) : feed.posts.length === 0 ? (
                      <div className="p-10 rounded-2xl bg-forest border border-canvas/10 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-gold/15 border border-gold/30 text-gold flex items-center justify-center mx-auto">
                          <Clapperboard size={22} />
                        </div>
                        <h3 className="font-serif text-[20px] font-semibold text-white">
                          No completed jobs shared yet
                        </h3>
                        <p className="text-[13.5px] text-canvas/70 max-w-md mx-auto">
                          When creators mark a studio project as Delivered and publish it here,
                          verified showcases appear in real time for clients and collaborators.
                        </p>
                        {!isClientViewer && (
                          <button
                            type="button"
                            onClick={() => setIsShareModalOpen(true)}
                            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gold text-ink text-[12.5px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer"
                          >
                            <Plus size={14} />
                            <span>Post Completed Job</span>
                          </button>
                        )}
                      </div>
                    ) : filteredPosts.length === 0 ? (
                      <div className="p-10 rounded-2xl bg-forest border border-canvas/10 text-center space-y-3">
                        <p className="text-[14px] text-canvas/75">
                          No completed project posts matched your filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedCreatorFilter(null);
                          }}
                          className="px-4 py-2 rounded-xl bg-gold text-ink text-[12.5px] font-semibold cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      filteredPosts.map((post) => {
                        const isAutoFollowed =
                          post.liked_by_me ||
                          feed.auto_followed_creator_ids.includes(post.creator_id);
                        const isCommentsOpen = Boolean(expandedComments[post.id]);
                        const hashtags = getPostHashtags(post);
                        const videoBadge = isVideoPost(post);
                        const shareCount = shareCounts[post.id] ?? 0;
                        const validMediaUrls = post.media_urls.filter(
                          (u) => Boolean(u) && !brokenMediaUrls[u],
                        );
                        const creatorProfileUrl = getCreatorProfilePath(post.creator_id);
                        const isOwnPost = Boolean(user && post.creator_id === user.id);
                        const canManagePost = isOwnPost || user?.role === 'admin';

                        return (
                          <article
                            key={post.id}
                            className="bg-forest border border-canvas/12 hover:border-gold/45 rounded-3xl p-4 sm:p-6 space-y-4 shadow-xl transition-all"
                          >
                            {/* Post Creator Header */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3.5">
                                <Link
                                  to={creatorProfileUrl}
                                  title={`View ${post.creator_name}'s creator profile`}
                                  className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-gold-deep via-gold to-gold-tint shrink-0 hover:scale-105 transition-transform cursor-pointer focus:outline-none block"
                                >
                                  <AvatarCircle
                                    src={post.creator_avatar}
                                    name={post.creator_name}
                                    sizeClass="w-full h-full border border-forest-dark"
                                    textClass="text-[14px]"
                                  />
                                </Link>
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <Link
                                      to={creatorProfileUrl}
                                      className="text-[16px] sm:text-[17px] font-bold text-white hover:text-gold hover:underline transition-colors cursor-pointer text-left"
                                    >
                                      {post.creator_name}
                                    </Link>
                                    <span
                                      title="Verified Cabmora Creator"
                                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-gold text-ink"
                                    >
                                      <Check size={11} strokeWidth={3} />
                                    </span>
                                    {(post.creator_subscription_plan_code ||
                                      post.creator_subscription_plan_name) && (
                                      <SubscriptionPlanBadgeIcon
                                        planCode={post.creator_subscription_plan_code}
                                        planName={post.creator_subscription_plan_name}
                                        variant="icon"
                                        size="sm"
                                      />
                                    )}
                                    <span className="px-2 py-0.5 rounded-full bg-forest-light text-gold text-[10px] font-bold uppercase tracking-wider border border-gold/25">
                                      ✓ Completed Job
                                    </span>
                                    {post.is_archived && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider border border-amber-400/30">
                                        Archived
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[12px] text-canvas/65 mt-0.5 flex-wrap">
                                    {post.creator_handle && (
                                      <>
                                        <Link
                                          to={creatorProfileUrl}
                                          className="text-gold/85 hover:underline cursor-pointer"
                                        >
                                          {post.creator_handle}
                                        </Link>
                                        <span>•</span>
                                      </>
                                    )}
                                    {post.location && (
                                      <>
                                        <MapPin size={12} className="text-gold shrink-0" />
                                        <span>{post.location}</span>
                                        <span>•</span>
                                      </>
                                    )}
                                    <span>{formatRelativeTime(post.created_at_iso, post.created_at)}</span>
                                    {post.venue_distance_km > 0 && (
                                      <span className="hidden sm:inline text-gold/80">
                                        • {post.venue_distance_km} km away
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {canManagePost ? (
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenPostMenuId((prev) =>
                                        prev === post.id ? null : post.id,
                                      )
                                    }
                                    title="Manage post"
                                    className="p-2 rounded-full text-canvas/70 hover:text-gold hover:bg-forest-light transition-colors cursor-pointer"
                                  >
                                    <MoreVertical size={18} />
                                  </button>
                                  {openPostMenuId === post.id && (
                                    <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-forest-dark border border-gold/30 shadow-2xl py-1.5 z-30">
                                      <button
                                        type="button"
                                        onClick={() => openEditPostModal(post)}
                                        className="w-full px-3.5 py-2 text-left text-[12.5px] font-semibold text-canvas hover:bg-forest-light hover:text-gold flex items-center gap-2 cursor-pointer"
                                      >
                                        <Pencil size={14} />
                                        <span>Update Post</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleArchivePost(post)}
                                        className="w-full px-3.5 py-2 text-left text-[12.5px] font-semibold text-canvas hover:bg-forest-light hover:text-gold flex items-center gap-2 cursor-pointer"
                                      >
                                        {post.is_archived ? (
                                          <>
                                            <ArchiveRestore size={14} />
                                            <span>Unarchive Post</span>
                                          </>
                                        ) : (
                                          <>
                                            <Archive size={14} />
                                            <span>Archive Post</span>
                                          </>
                                        )}
                                      </button>
                                      <div className="my-1 border-t border-canvas/10" />
                                      <button
                                        type="button"
                                        onClick={() => void handleDeletePost(post)}
                                        className="w-full px-3.5 py-2 text-left text-[12.5px] font-semibold text-red-400 hover:bg-red-500/15 flex items-center gap-2 cursor-pointer"
                                      >
                                        <Trash2 size={14} />
                                        <span>Delete Post</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setCollabTargetPost(post)}
                                  title="Collaborate or Book Creator"
                                  className="p-2 rounded-full text-canvas/60 hover:text-gold hover:bg-forest-light transition-colors cursor-pointer"
                                >
                                  <MoreVertical size={18} />
                                </button>
                              )}
                            </div>

                            {/* Post Caption + Hashtags */}
                            <div className="space-y-1.5">
                              <p className="text-[14.5px] text-white/95 leading-relaxed">
                                {post.caption}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-gold">
                                {hashtags.map((tag) => (
                                  <span key={tag} className="hover:underline cursor-pointer">
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>

                            {/* Hero Media Frame (Photo or Video) or Clean Showcase Card */}
                            {validMediaUrls.length > 0 ? (
                              <div className="relative rounded-2xl overflow-hidden border border-canvas/10 bg-forest-dark">
                                {isVideoMediaUrl(validMediaUrls[0]!) ? (
                                  <video
                                    src={validMediaUrls[0]}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="w-full max-h-[420px] bg-black block"
                                  />
                                ) : (
                                  <img
                                    src={validMediaUrls[0]}
                                    alt={post.project_title}
                                    onClick={() =>
                                      openWallPictureLightbox(
                                        validMediaUrls,
                                        validMediaUrls[0]!,
                                        post.project_title,
                                        post.creator_name,
                                      )
                                    }
                                    onError={() =>
                                      setBrokenMediaUrls((prev) => ({
                                        ...prev,
                                        [validMediaUrls[0]!]: true,
                                      }))
                                    }
                                    className="w-full h-64 sm:h-80 object-cover cursor-zoom-in transition-transform duration-300 hover:scale-[1.01]"
                                  />
                                )}

                                <div className="pointer-events-none absolute top-3.5 right-3.5 px-3 py-1 rounded-full bg-forest-dark/85 backdrop-blur-md border border-canvas/15 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-lg">
                                  {videoBadge || isVideoMediaUrl(validMediaUrls[0]!) ? (
                                    <>
                                      <Play size={12} className="fill-white text-white" />
                                      <span>Video</span>
                                    </>
                                  ) : (
                                    <>
                                      <Camera size={12} className="text-gold" />
                                      <span>{post.project_type}</span>
                                    </>
                                  )}
                                </div>

                                {!isVideoMediaUrl(validMediaUrls[0]!) && (
                                  <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-forest-dark/95 via-forest-dark/70 to-transparent flex flex-wrap items-end justify-between gap-2">
                                    <div>
                                      <div className="text-[10px] uppercase tracking-wider font-bold text-gold">
                                        {post.project_type} • Client: {post.client_name}
                                      </div>
                                      <div className="text-[13.5px] font-serif font-bold text-white">
                                        {post.project_title}
                                      </div>
                                    </div>
                                    {post.deliverables_summary && (
                                      <span className="text-[11px] text-canvas/80 bg-forest/80 px-2.5 py-1 rounded-lg border border-canvas/10">
                                        {post.deliverables_summary}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="rounded-2xl border border-gold/25 bg-forest-dark/90 p-5 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="text-[10.5px] uppercase tracking-wider font-bold text-gold">
                                    {post.project_type} • Client: {post.client_name}
                                  </div>
                                  <div className="text-[16px] font-serif font-bold text-white mt-0.5">
                                    {post.project_title}
                                  </div>
                                  {post.completed_date && (
                                    <div className="text-[11.5px] text-canvas/60 mt-1">
                                      {post.completed_date}
                                    </div>
                                  )}
                                </div>
                                {post.deliverables_summary && (
                                  <span className="text-[11.5px] text-canvas/85 bg-forest px-3 py-1.5 rounded-xl border border-canvas/15">
                                    {post.deliverables_summary}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Secondary thumbnails if post has multiple images or videos */}
                            {validMediaUrls.length > 1 && (
                              <div className="grid grid-cols-2 gap-2.5">
                                {validMediaUrls.slice(1).map((url, idx) =>
                                  isVideoMediaUrl(url) ? (
                                    <video
                                      key={url}
                                      src={url}
                                      controls
                                      playsInline
                                      preload="metadata"
                                      className="w-full h-40 object-cover rounded-xl border border-canvas/10 bg-black"
                                    />
                                  ) : (
                                    <img
                                      key={url}
                                      src={url}
                                      alt={`${post.project_title} frame ${idx + 2}`}
                                      onClick={() =>
                                        openWallPictureLightbox(
                                          validMediaUrls,
                                          url,
                                          post.project_title,
                                          post.creator_name,
                                        )
                                      }
                                      onError={() =>
                                        setBrokenMediaUrls((prev) => ({
                                          ...prev,
                                          [url]: true,
                                        }))
                                      }
                                      className="w-full h-36 object-cover rounded-xl border border-canvas/10 cursor-zoom-in transition-transform duration-200 hover:scale-[1.02]"
                                    />
                                  ),
                                )}
                              </div>
                            )}

                            {/* Engagement Bar */}
                            <div className="pt-1 flex items-center justify-between gap-3 border-t border-canvas/10">
                              <div className="flex items-center gap-5">
                                <button
                                  type="button"
                                  onClick={() => void handleLikePost(post)}
                                  className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-canvas/90 hover:text-gold transition-colors cursor-pointer"
                                >
                                  <Heart
                                    size={19}
                                    className={
                                      post.liked_by_me
                                        ? 'fill-danger text-danger scale-110 transition-transform'
                                        : 'text-canvas/80'
                                    }
                                  />
                                  <span>{post.likes_count}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedComments((prev) => ({
                                      ...prev,
                                      [post.id]: !prev[post.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-canvas/90 hover:text-gold transition-colors cursor-pointer"
                                >
                                  <MessageCircle size={19} className="text-canvas/80" />
                                  <span>{post.comments.length}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleSharePostLink(post)}
                                  className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-canvas/90 hover:text-gold transition-colors cursor-pointer"
                                >
                                  <Share2 size={18} className="text-canvas/80" />
                                  <span>{shareCount}</span>
                                </button>
                              </div>

                              {!isOwnPost && (
                                <div className="flex items-center gap-3">
                                  <div className="h-4 w-px bg-canvas/15" />
                                  {isAutoFollowed ? (
                                    <button
                                      type="button"
                                      onClick={() => setCollabTargetPost(post)}
                                      title="Auto-followed on first like • Click to propose collaboration"
                                      className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-gold hover:text-gold-tint cursor-pointer"
                                    >
                                      <Users size={15} className="text-gold" />
                                      <span>Following</span>
                                      <ChevronDown size={13} />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setCollabTargetPost(post)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-[12px] font-bold text-gold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                                    >
                                      <Handshake size={14} />
                                      <span>Collaborate</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Expandable Comments Thread */}
                            {isCommentsOpen && post.comments.length > 0 && (
                              <div className="space-y-2.5 pt-1">
                                {post.comments.map((cm) => {
                                  const commenterProfileUrl = cm.author_id
                                    ? getCreatorProfilePath(cm.author_id)
                                    : null;
                                  return (
                                    <div
                                      key={cm.id}
                                      className="p-3 rounded-2xl bg-forest-dark/90 border border-canvas/10 flex items-start gap-3"
                                    >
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
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2">
                                            {commenterProfileUrl ? (
                                              <Link
                                                to={commenterProfileUrl}
                                                className="text-[12.5px] font-semibold text-white hover:text-gold hover:underline transition-colors cursor-pointer"
                                              >
                                                {cm.author_name}
                                              </Link>
                                            ) : (
                                              <span className="text-[12.5px] font-semibold text-white">
                                                {cm.author_name}
                                              </span>
                                            )}
                                            <span className="px-2 py-0.5 rounded-full bg-gold/20 text-gold text-[9.5px] font-bold uppercase">
                                              {cm.author_role}
                                            </span>
                                          </div>
                                          <span className="text-[10.5px] text-canvas/45">
                                            {formatRelativeTime(cm.created_at_iso, cm.created_at)}
                                          </span>
                                        </div>
                                        <p className="text-[12.5px] text-canvas/80 mt-1">{cm.text}</p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Inline Comment Input Bar */}
                            <form
                              onSubmit={(e) => void handleAddComment(post.id, e)}
                              className="flex items-center gap-3 pt-1"
                            >
                              <AvatarCircle
                                src={user?.avatar_url}
                                name={user?.full_name || user?.email || 'Member'}
                                sizeClass="w-9 h-9"
                                textClass="text-[13px]"
                              />
                              <div className="flex-1 flex items-center bg-forest-dark/95 border border-canvas/15 focus-within:border-gold rounded-full px-4 py-2">
                                <input
                                  type="text"
                                  value={commentInputs[post.id] ?? ''}
                                  onChange={(e) =>
                                    setCommentInputs((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Add a comment..."
                                  className="flex-1 bg-transparent text-[13px] text-white placeholder:text-canvas/45 outline-none"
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
                                  className="text-canvas/55 hover:text-gold mr-2.5 cursor-pointer"
                                >
                                  <Smile size={17} />
                                </button>
                                <button
                                  type="submit"
                                  title="Send comment"
                                  className="text-gold hover:text-gold-tint cursor-pointer"
                                >
                                  <Send size={16} />
                                </button>
                              </div>
                            </form>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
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
                <div className="p-3.5 rounded-2xl bg-forest text-canvas border border-gold/30 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold font-bold flex items-center gap-1.5">
                      <Handshake size={13} /> Incoming & Active Requests
                    </div>
                    <p className="text-[12px] text-canvas/75 mt-0.5">
                      Accept or decline collaboration & booking proposals from creators and clients.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotificationsModalOpen(false);
                      setIsFollowersModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-forest-light border border-gold/30 text-gold text-[11.5px] font-semibold hover:bg-gold hover:text-ink transition-colors shrink-0 cursor-pointer"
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
                        className="p-4 rounded-2xl border border-gold/25 bg-forest-dark text-canvas space-y-3 shadow-md"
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
                                <span className="font-semibold text-[13.5px] text-white truncate">
                                  {col.requester_name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-gold/20 text-gold text-[9px] font-bold uppercase">
                                  {col.requester_role}
                                </span>
                              </div>
                              <div className="text-[11.5px] text-gold font-medium truncate">
                                {col.proposed_role}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10.5px] text-canvas/50 shrink-0">
                            {col.created_at}
                          </span>
                        </div>

                        <div className="text-[12px] text-canvas/85 bg-forest p-3 rounded-xl border border-canvas/10">
                          <div className="font-semibold text-white">{col.project_title}</div>
                          <div className="text-[11px] text-gold/90 mt-0.5">
                            {col.proposed_date} • {col.budget_or_split}
                          </div>
                          <p className="mt-1.5 text-canvas/75 leading-relaxed">{col.message}</p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            className={`text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                              col.status === 'accepted'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : col.status === 'declined'
                                  ? 'bg-danger/20 text-danger border border-danger/30'
                                  : 'bg-gold/20 text-gold border border-gold/30'
                            }`}
                          >
                            {col.status}
                          </span>

                          {col.status === 'pending' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRespondCollaboration(col.id, 'accept')}
                                className="px-3.5 py-1.5 rounded-xl bg-gold text-ink hover:bg-gold-dark text-[11.5px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Check size={13} />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRespondCollaboration(col.id, 'decline')}
                                className="px-3.5 py-1.5 rounded-xl border border-danger/40 text-danger hover:bg-danger/15 text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer"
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
                        className="p-3.5 rounded-2xl bg-forest text-canvas border border-gold/25 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarCircle src={fol.avatar} name={fol.name} sizeClass="w-10 h-10" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13.5px] font-semibold text-white truncate">
                                {fol.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-full bg-gold/20 text-gold text-[9.5px] font-bold uppercase">
                                {fol.role}
                              </span>
                            </div>
                            <div className="text-[11.5px] text-canvas/70 truncate">
                              {fol.specialization}
                            </div>
                            <div className="text-[10.5px] text-gold mt-0.5">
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
                              src={att.preview_url}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover bg-black"
                            />
                          ) : (
                            <img
                              src={att.preview_url}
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
                  src={wallLightbox.urls[wallLightbox.index]}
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
                      <img src={u} alt="" className="w-full h-full object-cover" />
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
