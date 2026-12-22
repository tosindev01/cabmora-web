import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Handshake,
  Heart,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  Play,
  Send,
  Share2,
  ShieldCheck,
  Smile,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CommunityCreatorProfileDto,
  CommunityPostDto,
} from '@cabmora/api-client';
import {
  canonicalMediaKey,
  formatRelativeTime,
  isVideoMediaUrl,
  stripMediaFragment,
} from '@/shared/community/communityUtils';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

type ProfileTab = 'posts' | 'about' | 'photos' | 'portfolio' | 'followers';

interface FacebookCreatorProfileViewProps {
  profile: CommunityCreatorProfileDto | null;
  loading: boolean;
  error: string | null;
  currentUserName: string;
  currentUserAvatar?: string | null;
  isClientViewer: boolean;
  followBusy: boolean;
  onBack: () => void;
  onToggleFollow: () => void;
  onLikePost: (post: CommunityPostDto) => Promise<void>;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onSharePost: (post: CommunityPostDto) => void;
  onShareProfileLink: (profile: CommunityCreatorProfileDto) => void;
  onCollaborate: (post: CommunityPostDto | null, profile: CommunityCreatorProfileDto) => void;
  onOpenProfile?: (userId: string) => void;
  onEditPost?: (post: CommunityPostDto) => void;
  onArchivePost?: (post: CommunityPostDto) => void;
  onDeletePost?: (post: CommunityPostDto) => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AvatarBadge({
  src,
  name,
  className = 'w-10 h-10',
  textClass = 'text-[13px]',
}: {
  src?: string | null;
  name: string;
  className?: string;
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
        className={`${className} rounded-full object-cover shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${className} rounded-full bg-forest ring-1 ring-gold/40 text-gold font-bold tracking-tight ${textClass} flex items-center justify-center shrink-0`}
    >
      {getInitials(name)}
    </div>
  );
}

function formatDayRate(currency: string, rate: number): string {
  if (!rate || rate <= 0) return '';
  const match = /\(([^)]+)\)/.exec(currency || '');
  const symbol = match ? match[1] : '£';
  return `${symbol}${rate.toLocaleString()}/day`;
}

function getPostHashtags(post: CommunityPostDto): string[] {
  const tags: string[] = [];
  if (post.project_type) {
    tags.push(`#${post.project_type.replace(/[^a-zA-Z0-9]/g, '')}`);
  }
  if (post.location) {
    const city = post.location.split(',')[0].replace(/[^a-zA-Z0-9]/g, '');
    if (city) tags.push(`#${city}`);
  }
  tags.push('#CabmoraVerified');
  return tags;
}

export function FacebookCreatorProfileView({
  profile,
  loading,
  error,
  currentUserName,
  currentUserAvatar,
  isClientViewer,
  followBusy,
  onBack,
  onToggleFollow,
  onLikePost,
  onAddComment,
  onSharePost,
  onShareProfileLink,
  onCollaborate,
  onOpenProfile,
  onEditPost,
  onArchivePost,
  onDeletePost,
}: FacebookCreatorProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [lightboxPhotos, setLightboxPhotos] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Reset tab when switching to a different creator
  useEffect(() => {
    setActiveTab('posts');
    setExpandedComments({});
    setCommentInputs({});
    setCoverFailed(false);
    setAvatarFailed(false);
  }, [profile?.creator_id]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (lightboxPhotos.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxPhotos([]);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev + 1) % lightboxPhotos.length);
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev - 1 + lightboxPhotos.length) % lightboxPhotos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhotos]);

  const openLightbox = (urls: string[], index = 0) => {
    if (!urls.length) return;
    setLightboxPhotos(urls);
    setLightboxIndex(index);
  };

  const handleSubmitComment = async (postId: string, e: FormEvent) => {
    e.preventDefault();
    const text = (commentInputs[postId] ?? '').trim();
    if (!text) return;
    setSubmittingCommentId(postId);
    try {
      await onAddComment(postId, text);
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
    } finally {
      setSubmittingCommentId(null);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-ink/10 text-ink text-[13px] font-semibold hover:border-gold transition-colors cursor-pointer shadow-sm"
        >
          <ArrowLeft size={15} />
          <span>Back to Community</span>
        </button>
        <div className="bg-white rounded-3xl border border-ink/10 overflow-hidden shadow-sm animate-pulse">
          <div className="h-60 sm:h-72 bg-forest/15" />
          <div className="px-6 pb-6">
            <div className="w-36 h-36 rounded-full bg-forest/20 border-4 border-white -mt-16" />
            <div className="mt-4 h-7 w-64 rounded-lg bg-ink/10" />
            <div className="mt-2 h-4 w-40 rounded-lg bg-ink/10" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="w-full space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-ink/10 text-ink text-[13px] font-semibold hover:border-gold transition-colors cursor-pointer shadow-sm"
        >
          <ArrowLeft size={15} />
          <span>Back to Community</span>
        </button>
        <div className="bg-white rounded-3xl border border-ink/10 p-10 text-center space-y-3 shadow-sm">
          <h2 className="font-serif text-[22px] font-bold text-ink">Creator profile unavailable</h2>
          <p className="text-[13.5px] text-ink/65">
            {error || 'We could not load this creator profile right now.'}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-forest text-white text-[13px] font-semibold hover:bg-forest-dark cursor-pointer"
          >
            Return to Community Feed
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile.studio_name || profile.name;
  const showPersonalSubname =
    Boolean(profile.studio_name) &&
    Boolean(profile.name) &&
    profile.studio_name.toLowerCase() !== profile.name.toLowerCase();
  const formattedRate = formatDayRate(profile.currency, profile.day_rate);
  const socialEntries = Object.entries(profile.socials || {}).filter(
    ([, val]) => typeof val === 'string' && val.trim().length > 0,
  );

  const tabs: { id: ProfileTab; label: string; count?: number }[] = [
    { id: 'posts', label: 'Posts', count: profile.posts_count },
    { id: 'about', label: 'About' },
    { id: 'photos', label: 'Photos', count: profile.photos.length },
    { id: 'portfolio', label: 'Portfolio', count: profile.portfolio_items.length },
    { id: 'followers', label: 'Followers', count: profile.followers_count },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="w-full space-y-5 pb-10"
    >
      {/* ── FACEBOOK-STYLE PROFILE HEADER CARD ─────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
        {/* 1. Full-Width Cover Photo Banner */}
        <div className="relative h-52 sm:h-72 md:h-80 w-full bg-gradient-to-br from-forest-dark via-forest to-[#2B523F] overflow-hidden">
          {profile.cover_url && !coverFailed ? (
            <img
              src={profile.cover_url}
              alt={`${displayName} cover`}
              onError={() => setCoverFailed(true)}
              onClick={() => openLightbox([profile.cover_url], 0)}
              className="w-full h-full object-cover cursor-pointer hover:scale-[1.01] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full relative flex items-center justify-center">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(201,164,92,0.28),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.08),transparent_50%)]" />
              <div className="relative text-center px-6 opacity-80">
                <span className="inline-block text-[11px] uppercase tracking-[0.28em] text-gold font-bold">
                  Cabmora Verified Studio
                </span>
                <p className="font-serif text-[26px] sm:text-[34px] font-bold text-white/90 mt-1">
                  {displayName}
                </p>
              </div>
            </div>
          )}

          {/* Subtle bottom fade for avatar contrast */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 via-black/15 to-transparent" />

          {/* Back to Community floating pill */}
          <button
            type="button"
            onClick={onBack}
            className="absolute top-4 left-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white text-[12.5px] font-semibold border border-white/15 transition-colors cursor-pointer shadow-lg"
          >
            <ArrowLeft size={15} />
            <span>Back to Community</span>
          </button>

          {/* Verified Creator Ribbon top-right */}
          {profile.is_verified && (
            <div className="absolute top-4 right-4 hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-gold/40 text-gold text-[11.5px] font-semibold shadow-lg">
              <CheckCircle2 size={13} />
              <span>Verified Creator</span>
            </div>
          )}
        </div>

        {/* 2. Avatar + Identity + Facebook Action Bar */}
        <div className="px-5 sm:px-8 pt-2 pb-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            {/* Left: Overlapping Large Circular Avatar + Name + Stacked Follower Avatars */}
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 sm:gap-5 text-center sm:text-left">
              <div className="relative -mt-16 sm:-mt-20 shrink-0">
                <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full p-1 bg-white shadow-xl ring-1 ring-ink/10">
                  {profile.avatar_url && !avatarFailed ? (
                    <img
                      src={profile.avatar_url}
                      alt={displayName}
                      onError={() => setAvatarFailed(true)}
                      onClick={() => openLightbox([profile.avatar_url], 0)}
                      className="w-full h-full rounded-full object-cover cursor-pointer"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-forest text-gold font-serif font-bold text-[40px] flex items-center justify-center">
                      {getInitials(displayName)}
                    </div>
                  )}
                </div>
                {(profile.subscription_plan_code || profile.subscription_plan_name || profile.is_verified) && (
                  <span
                    className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-white border-[3px] border-white flex items-center justify-center shadow-md"
                  >
                    <SubscriptionPlanBadgeIcon
                      planCode={profile.subscription_plan_code || 'starter'}
                      planName={profile.subscription_plan_name}
                      status={profile.subscription_status}
                      variant="icon"
                      size="md"
                    />
                  </span>
                )}
              </div>

              <div className="pb-1 space-y-1 min-w-0">
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <h1 className="text-[24px] sm:text-[30px] font-bold text-ink leading-tight">
                    {displayName}
                  </h1>
                  {(profile.subscription_plan_code || profile.subscription_plan_name) && (
                    <SubscriptionPlanBadgeIcon
                      planCode={profile.subscription_plan_code}
                      planName={profile.subscription_plan_name}
                      status={profile.subscription_status}
                      variant="pill"
                      size="md"
                    />
                  )}
                  {profile.is_own_profile && (
                    <span className="px-2.5 py-0.5 rounded-full bg-forest/10 text-forest text-[11px] font-bold">
                      You
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-2 text-[13.5px] text-ink/65 flex-wrap">
                  <span className="font-semibold text-ink/80">{profile.handle}</span>
                  {showPersonalSubname && (
                    <>
                      <span>•</span>
                      <span>{profile.name}</span>
                    </>
                  )}
                  {profile.specialization && (
                    <>
                      <span>•</span>
                      <span>{profile.specialization}</span>
                    </>
                  )}
                </div>

                {/* Facebook-style followers count + stacked mini avatars */}
                <div className="flex items-center justify-center sm:justify-start gap-3 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveTab('followers')}
                    className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-ink/70 hover:underline cursor-pointer"
                  >
                    {profile.followers.length > 0 && (
                      <span className="flex items-center -space-x-2">
                        {profile.followers.slice(0, 5).map((fol) => (
                          <span
                            key={fol.id}
                            className="inline-block rounded-full ring-2 ring-white"
                          >
                            <AvatarBadge
                              src={fol.avatar}
                              name={fol.name}
                              className="w-7 h-7"
                              textClass="text-[10px]"
                            />
                          </span>
                        ))}
                      </span>
                    )}
                    <span>
                      <strong className="text-ink">{profile.followers_count}</strong>{' '}
                      {profile.followers_count === 1 ? 'follower' : 'followers'}
                    </span>
                  </button>
                  <span className="text-ink/30">•</span>
                  <span className="text-[13px] text-ink/65">
                    <strong className="text-ink">{profile.completed_jobs_count}</strong> verified{' '}
                    {profile.completed_jobs_count === 1 ? 'job' : 'jobs'}
                  </span>
                  <span className="text-ink/30">•</span>
                  <span className="text-[13px] text-ink/65">
                    <strong className="text-ink">{profile.total_likes}</strong>{' '}
                    {profile.total_likes === 1 ? 'like' : 'likes'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Facebook-style Primary & Secondary Action Buttons */}
            <div className="flex items-center justify-center md:justify-end gap-2.5 flex-wrap pb-1">
              {!profile.is_own_profile && (
                <>
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={onToggleFollow}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                      profile.followed_by_me
                        ? 'bg-[#E4E6EB] hover:bg-[#D8DADF] text-ink'
                        : 'bg-[#1877F2] hover:bg-[#166FE5] text-white shadow-sm'
                    }`}
                  >
                    {profile.followed_by_me ? (
                      <>
                        <UserCheck size={16} />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={16} />
                        <span>Follow</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCollaborate(profile.posts[0] ?? null, profile)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest hover:bg-forest-dark text-white text-[13.5px] font-semibold transition-colors cursor-pointer shadow-sm"
                  >
                    <Handshake size={16} className="text-gold" />
                    <span>{isClientViewer ? 'Book / Inquire' : 'Collaborate'}</span>
                  </button>
                </>
              )}

              {profile.is_published && profile.slug && (
                <Link
                  to={`/creators/${encodeURIComponent(profile.slug)}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-ink text-[13.5px] font-semibold transition-colors"
                >
                  <Globe size={15} />
                  <span>Studio Page</span>
                  <ExternalLink size={13} className="opacity-65" />
                </Link>
              )}

              <button
                type="button"
                onClick={() => onShareProfileLink(profile)}
                title="Copy creator profile link"
                className="p-2.5 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-ink transition-colors cursor-pointer"
              >
                <Share2 size={16} />
              </button>
            </div>
          </div>

          {/* 3. Classic Facebook Horizontal Tab Bar */}
          <div className="mt-5 pt-1 border-t border-ink/10 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-3 text-[14px] font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'text-[#1877F2]'
                      : 'text-ink/65 hover:bg-[#F0F2F5] hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`ml-1.5 text-[12px] ${
                        active ? 'text-[#1877F2]/80' : 'text-ink/45'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#1877F2]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── TAB 1: POSTS (CLASSIC FACEBOOK 2-COLUMN LAYOUT) ────────────────── */}
      {activeTab === 'posts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT STICKY SIDEBAR: Intro + Mini Photos + Mini Followers */}
          <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-6">
            {/* Intro Card */}
            <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
              <h2 className="text-[18px] font-bold text-ink">Intro</h2>

              {profile.bio && (
                <p className="text-[14px] text-ink/80 text-center leading-relaxed pb-3 border-b border-ink/10">
                  {profile.bio}
                </p>
              )}

              <ul className="space-y-3 text-[13.5px] text-ink/85">
                {profile.specialization && (
                  <li className="flex items-start gap-3">
                    <Briefcase size={17} className="text-ink/50 shrink-0 mt-0.5" />
                    <span>
                      Specializes in <strong className="text-ink">{profile.specialization}</strong>
                    </span>
                  </li>
                )}
                {profile.location && (
                  <li className="flex items-start gap-3">
                    <MapPin size={17} className="text-ink/50 shrink-0 mt-0.5" />
                    <span>
                      Based in <strong className="text-ink">{profile.location}</strong>
                    </span>
                  </li>
                )}
                {profile.experience_years > 0 && (
                  <li className="flex items-start gap-3">
                    <Award size={17} className="text-ink/50 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-ink">
                        {profile.experience_years}{' '}
                        {profile.experience_years === 1 ? 'year' : 'years'}
                      </strong>{' '}
                      of studio experience
                    </span>
                  </li>
                )}
                {profile.team_size && (
                  <li className="flex items-start gap-3">
                    <Users size={17} className="text-ink/50 shrink-0 mt-0.5" />
                    <span>
                      Studio team: <strong className="text-ink">{profile.team_size}</strong>
                    </span>
                  </li>
                )}
                {formattedRate && (
                  <li className="flex items-start gap-3">
                    <Sparkles size={17} className="text-gold shrink-0 mt-0.5" />
                    <span>
                      Starting rate <strong className="text-ink">{formattedRate}</strong>
                    </span>
                  </li>
                )}
                <li className="flex items-start gap-3">
                  <CheckCircle2 size={17} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-ink">{profile.completed_jobs_count}</strong> verified
                    completed {profile.completed_jobs_count === 1 ? 'job' : 'jobs'} on Cabmora
                  </span>
                </li>
                {(profile.subscription_plan_code || profile.subscription_plan_name) && (
                  <li className="flex items-start gap-3">
                    <SubscriptionPlanBadgeIcon
                      planCode={profile.subscription_plan_code}
                      planName={profile.subscription_plan_name}
                      status={profile.subscription_status}
                      variant="icon"
                      size="sm"
                      className="mt-0.5"
                    />
                    <span>
                      Subscription:{' '}
                      <strong className="text-ink">
                        Cabmora Flow {profile.subscription_plan_name || profile.subscription_plan_code}
                      </strong>
                      {profile.subscription_status === 'trialing' ? ' (30-Day Trial)' : ''}
                    </span>
                  </li>
                )}
                {profile.joined_at && (
                  <li className="flex items-start gap-3">
                    <Calendar size={17} className="text-ink/50 shrink-0 mt-0.5" />
                    <span>{profile.joined_at}</span>
                  </li>
                )}
              </ul>

              {profile.categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {profile.categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-3 py-1 rounded-full bg-[#F0F2F5] text-ink/80 text-[12px] font-medium"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className="w-full py-2.5 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-ink text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                See full About info
              </button>
            </div>

            {/* Photos 3x3 Preview Card */}
            <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-bold text-ink">Photos</h2>
                {profile.photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('photos')}
                    className="text-[13.5px] font-medium text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all photos
                  </button>
                )}
              </div>

              {profile.photos.length === 0 ? (
                <p className="text-[13px] text-ink/55">No photos shared yet.</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 rounded-xl overflow-hidden">
                  {profile.photos.slice(0, 9).map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => openLightbox(profile.photos, idx)}
                      className="relative aspect-square overflow-hidden bg-ink/5 group cursor-pointer"
                    >
                      {isVideoMediaUrl(url) ? (
                        <>
                          <video
                            src={stripMediaFragment(url)}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover bg-black"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Play size={20} className="fill-white text-white" />
                          </span>
                        </>
                      ) : (
                        <img
                          src={stripMediaFragment(url)}
                          alt={`${displayName} photo ${idx + 1}`}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Followers Preview Card */}
            <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-bold text-ink">Followers</h2>
                  <p className="text-[12.5px] text-ink/55">
                    {profile.followers_count}{' '}
                    {profile.followers_count === 1 ? 'follower' : 'followers'}
                  </p>
                </div>
                {profile.followers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('followers')}
                    className="text-[13.5px] font-medium text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all followers
                  </button>
                )}
              </div>

              {profile.followers.length === 0 ? (
                <p className="text-[13px] text-ink/55">
                  No followers yet. Follow {displayName} to stay updated on completed work.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {profile.followers.slice(0, 6).map((fol) => (
                    <div key={fol.id} className="space-y-1.5 min-w-0">
                      <div className="aspect-square rounded-xl overflow-hidden bg-forest/10 flex items-center justify-center">
                        {fol.avatar ? (
                          <img
                            src={fol.avatar}
                            alt={fol.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-forest text-gold font-serif font-bold text-[20px] flex items-center justify-center">
                            {getInitials(fol.name)}
                          </div>
                        )}
                      </div>
                      <p className="text-[12px] font-semibold text-ink truncate">{fol.name}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT FEED COLUMN: Creator's Completed Job Posts */}
          <section className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl border border-ink/10 px-5 py-3.5 shadow-sm flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-ink">Posts</h2>
              <span className="px-3 py-1 rounded-full bg-[#F0F2F5] text-ink/70 text-[12px] font-semibold">
                {profile.posts.length} Verified {profile.posts.length === 1 ? 'Post' : 'Posts'}
              </span>
            </div>

            {profile.posts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-ink/10 p-10 text-center space-y-2 shadow-sm">
                <Camera size={28} className="mx-auto text-ink/35" />
                <h3 className="text-[16px] font-bold text-ink">No community posts yet</h3>
                <p className="text-[13.5px] text-ink/60 max-w-sm mx-auto">
                  {displayName} hasn&apos;t shared any completed studio projects to the feed yet.
                </p>
              </div>
            ) : (
              profile.posts.map((post) => {
                const isCommentsOpen = Boolean(expandedComments[post.id]);
                const hashtags = getPostHashtags(post);

                return (
                  <article
                    key={post.id}
                    className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden"
                  >
                    {/* Post Header */}
                    <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge
                          src={post.creator_avatar || profile.avatar_url}
                          name={post.creator_name || displayName}
                          className="w-11 h-11"
                          textClass="text-[14px]"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[15px] font-bold text-ink truncate">
                              {post.creator_name || displayName}
                            </span>
                            <SubscriptionPlanBadgeIcon
                              planCode={
                                post.creator_subscription_plan_code ||
                                profile.subscription_plan_code ||
                                'starter'
                              }
                              planName={
                                post.creator_subscription_plan_name ||
                                profile.subscription_plan_name
                              }
                              status={profile.subscription_status}
                              variant="icon"
                              size="sm"
                            />
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                              Completed Job
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[12px] text-ink/55 flex-wrap">
                            <span>{formatRelativeTime(post.created_at_iso, post.created_at)}</span>
                            {post.location && (
                              <>
                                <span>•</span>
                                <MapPin size={11} className="shrink-0" />
                                <span>{post.location}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {!profile.is_own_profile ? (
                        <button
                          type="button"
                          onClick={() => onCollaborate(post, profile)}
                          className="px-3 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12px] font-semibold shrink-0 cursor-pointer transition-colors"
                        >
                          {isClientViewer ? 'Book' : 'Collaborate'}
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onEditPost && (
                            <button
                              type="button"
                              onClick={() => onEditPost(post)}
                              className="px-2.5 py-1 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[11.5px] font-semibold cursor-pointer"
                            >
                              Update
                            </button>
                          )}
                          {onArchivePost && (
                            <button
                              type="button"
                              onClick={() => onArchivePost(post)}
                              className="px-2.5 py-1 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[11.5px] font-semibold cursor-pointer"
                            >
                              {post.is_archived ? 'Unarchive' : 'Archive'}
                            </button>
                          )}
                          {onDeletePost && (
                            <button
                              type="button"
                              onClick={() => onDeletePost(post)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11.5px] font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Caption + Hashtags */}
                    <div className="px-5 pb-3 space-y-1.5">
                      <p className="text-[14.5px] text-ink/90 leading-relaxed whitespace-pre-wrap">
                        {post.caption}
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-[13px] font-medium text-[#1877F2]">
                        {hashtags.map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </div>
                    </div>

                    {/* Facebook-style Media Grid */}
                    {post.media_urls.length > 0 ? (
                      <div
                        className={`bg-ink/5 border-y border-ink/10 ${
                          post.media_urls.length === 1
                            ? ''
                            : post.media_urls.length === 2
                              ? 'grid grid-cols-2 gap-0.5'
                              : 'grid grid-cols-2 gap-0.5'
                        }`}
                      >
                        {post.media_urls.slice(0, 4).map((url, idx) => {
                          const isThreeFirst = post.media_urls.length === 3 && idx === 0;
                          const extraCount = post.media_urls.length - 4;
                          const isVid = isVideoMediaUrl(url);
                          const cleanSrc = stripMediaFragment(url);
                          const itemKey = canonicalMediaKey(url) || `${post.id}-media-${idx}`;
                          return isVid ? (
                            <div
                              key={itemKey}
                              className={`relative overflow-hidden bg-black flex items-center justify-center ${
                                isThreeFirst
                                  ? 'col-span-2 h-72'
                                  : post.media_urls.length === 1
                                    ? 'w-full min-h-[260px] max-h-[480px]'
                                    : 'h-56'
                              }`}
                            >
                              <video
                                src={cleanSrc}
                                controls
                                playsInline
                                preload="metadata"
                                className="w-full h-full min-h-[240px] max-h-[480px] object-contain bg-black block"
                              />
                            </div>
                          ) : (
                            <button
                              key={itemKey}
                              type="button"
                              onClick={() => openLightbox(post.media_urls, idx)}
                              className={`relative overflow-hidden bg-black/5 cursor-pointer group ${
                                isThreeFirst ? 'col-span-2 h-72' : post.media_urls.length === 1 ? 'w-full max-h-[480px]' : 'h-56'
                              }`}
                            >
                              <img
                                src={cleanSrc}
                                alt={`${post.project_title} photo ${idx + 1}`}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                              {idx === 3 && extraCount > 0 && (
                                <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-[26px] font-bold">
                                  +{extraCount}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Verified Project Summary Strip */}
                    <div className="mx-5 mt-3 p-3.5 rounded-xl bg-[#F0F2F5] border border-ink/5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[10.5px] uppercase tracking-wider font-bold text-forest">
                          {post.project_type} • Client: {post.client_name}
                        </div>
                        <div className="text-[14.5px] font-bold text-ink mt-0.5">
                          {post.project_title}
                        </div>
                      </div>
                      {post.deliverables_summary && (
                        <span className="text-[11.5px] font-medium text-ink/75 bg-white px-2.5 py-1 rounded-lg border border-ink/10">
                          {post.deliverables_summary}
                        </span>
                      )}
                    </div>

                    {/* Likes & Comments Counter Row */}
                    <div className="px-5 py-2.5 flex items-center justify-between text-[13px] text-ink/60 border-b border-ink/10">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center">
                          <Heart size={11} className="fill-white" />
                        </span>
                        <span>{post.likes_count}</span>
                      </div>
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
                    </div>

                    {/* Facebook-style Action Bar (Like • Comment • Share) */}
                    <div className="px-3 py-1.5 grid grid-cols-3 gap-1 border-b border-ink/10">
                      <button
                        type="button"
                        onClick={() => void onLikePost(post)}
                        className={`py-2 rounded-lg flex items-center justify-center gap-2 text-[13.5px] font-semibold transition-colors cursor-pointer ${
                          post.liked_by_me
                            ? 'text-danger bg-danger/5 hover:bg-danger/10'
                            : 'text-ink/70 hover:bg-[#F0F2F5]'
                        }`}
                      >
                        <Heart
                          size={18}
                          className={post.liked_by_me ? 'fill-danger text-danger' : ''}
                        />
                        <span>{post.liked_by_me ? 'Liked' : 'Like'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedComments((prev) => ({
                            ...prev,
                            [post.id]: !prev[post.id],
                          }))
                        }
                        className="py-2 rounded-lg flex items-center justify-center gap-2 text-[13.5px] font-semibold text-ink/70 hover:bg-[#F0F2F5] transition-colors cursor-pointer"
                      >
                        <MessageCircle size={18} />
                        <span>Comment</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSharePost(post)}
                        className="py-2 rounded-lg flex items-center justify-center gap-2 text-[13.5px] font-semibold text-ink/70 hover:bg-[#F0F2F5] transition-colors cursor-pointer"
                      >
                        <Share2 size={17} />
                        <span>Share</span>
                      </button>
                    </div>

                    {/* Facebook-style Comments Section */}
                    <div className="px-5 py-3 space-y-3">
                      {isCommentsOpen && post.comments.length > 0 && (
                        <div className="space-y-2.5">
                          {post.comments.map((cm) => {
                            const canOpenAuthor = Boolean(cm.author_id && onOpenProfile);
                            return (
                              <div key={cm.id} className="flex items-start gap-2.5">
                                {canOpenAuthor ? (
                                  <button
                                    type="button"
                                    onClick={() => cm.author_id && onOpenProfile?.(cm.author_id)}
                                    title={`View ${cm.author_name}'s profile`}
                                    className="shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
                                  >
                                    <AvatarBadge
                                      src={cm.author_avatar}
                                      name={cm.author_name}
                                      className="w-8 h-8 mt-0.5"
                                      textClass="text-[11px]"
                                    />
                                  </button>
                                ) : (
                                  <AvatarBadge
                                    src={cm.author_avatar}
                                    name={cm.author_name}
                                    className="w-8 h-8 mt-0.5"
                                    textClass="text-[11px]"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="inline-block max-w-full rounded-2xl bg-[#F0F2F5] px-3.5 py-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {canOpenAuthor ? (
                                        <button
                                          type="button"
                                          onClick={() => cm.author_id && onOpenProfile?.(cm.author_id)}
                                          className="text-[13px] font-bold text-ink hover:underline cursor-pointer"
                                        >
                                          {cm.author_name}
                                        </button>
                                      ) : (
                                        <span className="text-[13px] font-bold text-ink">
                                          {cm.author_name}
                                        </span>
                                      )}
                                      <span className="px-1.5 py-0.5 rounded-full bg-forest/10 text-forest text-[9.5px] font-bold uppercase">
                                        {cm.author_role}
                                      </span>
                                    </div>
                                    <p className="text-[13.5px] text-ink/85 mt-0.5 leading-snug">
                                      {cm.text}
                                    </p>
                                  </div>
                                  <div className="text-[11px] text-ink/45 pl-3 mt-0.5">
                                    {formatRelativeTime(cm.created_at_iso, cm.created_at)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Comment Input */}
                      <form
                        onSubmit={(e) => void handleSubmitComment(post.id, e)}
                        className="flex items-center gap-2.5"
                      >
                        <AvatarBadge
                          src={currentUserAvatar}
                          name={currentUserName}
                          className="w-8 h-8"
                          textClass="text-[11px]"
                        />
                        <div className="flex-1 flex items-center bg-[#F0F2F5] rounded-full px-3.5 py-2 focus-within:ring-2 focus-within:ring-[#1877F2]/30">
                          <input
                            type="text"
                            value={commentInputs[post.id] ?? ''}
                            onChange={(e) =>
                              setCommentInputs((prev) => ({
                                ...prev,
                                [post.id]: e.target.value,
                              }))
                            }
                            placeholder={`Write a comment as ${currentUserName}...`}
                            className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink/45 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCommentInputs((prev) => ({
                                ...prev,
                                [post.id]: `${prev[post.id] ?? ''} 🔥`,
                              }))
                            }
                            className="text-ink/45 hover:text-ink mr-2 cursor-pointer"
                            title="Add reaction"
                          >
                            <Smile size={16} />
                          </button>
                          <button
                            type="submit"
                            disabled={submittingCommentId === post.id}
                            className="text-[#1877F2] hover:text-[#166FE5] disabled:opacity-40 cursor-pointer"
                            title="Send comment"
                          >
                            <Send size={16} />
                          </button>
                        </div>
                      </form>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* ── TAB 2: ABOUT ───────────────────────────────────────────────────── */}
      {activeTab === 'about' && (
        <div className="bg-white rounded-2xl border border-ink/10 p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h2 className="text-[20px] font-bold text-ink">About {displayName}</h2>
            <p className="text-[13.5px] text-ink/55 mt-0.5">
              Verified Cabmora Studio profile details synced live from studio settings.
            </p>
          </div>

          {profile.bio && (
            <div className="p-4 rounded-2xl bg-[#F0F2F5]/80 text-[14px] text-ink/85 leading-relaxed">
              {profile.bio}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3.5">
              <h3 className="text-[13px] font-bold uppercase tracking-wider text-ink/50">
                Work & Studio
              </h3>
              <div className="space-y-3 text-[14px] text-ink/85">
                <div className="flex items-start gap-3">
                  <Briefcase size={18} className="text-forest shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-ink">
                      {profile.specialization || 'Cabmora Creator'}
                    </div>
                    <div className="text-[12px] text-ink/55">Primary Specialization</div>
                  </div>
                </div>
                {profile.location && (
                  <div className="flex items-start gap-3">
                    <MapPin size={18} className="text-forest shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-ink">{profile.location}</div>
                      <div className="text-[12px] text-ink/55">Studio Location</div>
                    </div>
                  </div>
                )}
                {profile.experience_years > 0 && (
                  <div className="flex items-start gap-3">
                    <Award size={18} className="text-forest shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-ink">
                        {profile.experience_years}{' '}
                        {profile.experience_years === 1 ? 'Year' : 'Years'}
                      </div>
                      <div className="text-[12px] text-ink/55">Experience</div>
                    </div>
                  </div>
                )}
                {profile.team_size && (
                  <div className="flex items-start gap-3">
                    <Users size={18} className="text-forest shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-ink">{profile.team_size}</div>
                      <div className="text-[12px] text-ink/55">Team Size</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3.5">
              <h3 className="text-[13px] font-bold uppercase tracking-wider text-ink/50">
                Rates, Specialties & Links
              </h3>
              <div className="space-y-3 text-[14px] text-ink/85">
                {formattedRate && (
                  <div className="flex items-start gap-3">
                    <Sparkles size={18} className="text-gold shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-ink">{formattedRate}</div>
                      <div className="text-[12px] text-ink/55">Standard Day Rate</div>
                    </div>
                  </div>
                )}
                {profile.subscription_plan_name && (
                  <div className="flex items-start gap-3">
                    <ShieldCheck size={18} className="text-gold-deep shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-ink">
                        Cabmora Flow {profile.subscription_plan_name}
                        {profile.subscription_status === 'trialing' ? ' (30-Day Trial)' : ''}
                      </div>
                      <div className="text-[12px] text-ink/55">Current Subscription Plan</div>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-ink">
                      {profile.completed_jobs_count} Verified Completed{' '}
                      {profile.completed_jobs_count === 1 ? 'Job' : 'Jobs'}
                    </div>
                    <div className="text-[12px] text-ink/55">
                      {profile.joined_at || 'Active on Cabmora'}
                    </div>
                  </div>
                </div>
                {profile.categories.length > 0 && (
                  <div className="pt-1">
                    <div className="text-[12px] text-ink/55 mb-2">Categories</div>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.categories.map((cat) => (
                        <span
                          key={cat}
                          className="px-3 py-1 rounded-full bg-[#F0F2F5] text-ink text-[12.5px] font-medium"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {socialEntries.length > 0 && (
                  <div className="pt-1">
                    <div className="text-[12px] text-ink/55 mb-2">Social & Web Links</div>
                    <div className="flex flex-wrap gap-2">
                      {socialEntries.map(([platform, rawUrl]) => {
                        const href = /^https?:\/\//i.test(rawUrl)
                          ? rawUrl
                          : `https://${rawUrl}`;
                        return (
                          <a
                            key={platform}
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12.5px] font-semibold capitalize transition-colors"
                          >
                            <Globe size={13} />
                            <span>{platform}</span>
                            <ExternalLink size={11} className="opacity-60" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: PHOTOS ──────────────────────────────────────────────────── */}
      {activeTab === 'photos' && (
        <div className="bg-white rounded-2xl border border-ink/10 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold text-ink">
              Photos ({profile.photos.length})
            </h2>
          </div>

          {profile.photos.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <ImageIcon size={32} className="mx-auto text-ink/30" />
              <p className="text-[14px] text-ink/60">
                No photos uploaded to posts or portfolio yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {profile.photos.map((url, idx) => (
                <button
                  key={`${canonicalMediaKey(url)}-${idx}`}
                  type="button"
                  onClick={() => openLightbox(profile.photos, idx)}
                  className="relative aspect-square rounded-xl overflow-hidden bg-ink/5 group cursor-pointer border border-ink/10"
                >
                  {isVideoMediaUrl(url) ? (
                    <>
                      <video
                        src={stripMediaFragment(url)}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover bg-black"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <Play size={22} className="fill-white text-white" />
                      </span>
                    </>
                  ) : (
                    <img
                      src={stripMediaFragment(url)}
                      alt={`${displayName} gallery photo ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: PORTFOLIO ───────────────────────────────────────────────── */}
      {activeTab === 'portfolio' && (
        <div className="bg-white rounded-2xl border border-ink/10 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-[20px] font-bold text-ink">
              Portfolio ({profile.portfolio_items.length})
            </h2>
            {profile.is_published && profile.slug && (
              <Link
                to={`/creators/${encodeURIComponent(profile.slug)}`}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1877F2] hover:underline"
              >
                <span>Open full Studio Landing Page</span>
                <ExternalLink size={13} />
              </Link>
            )}
          </div>

          {profile.portfolio_items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Layers size={32} className="mx-auto text-ink/30" />
              <p className="text-[14px] text-ink/60">
                No portfolio showcase items published yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {profile.portfolio_items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-ink/10 overflow-hidden bg-white shadow-sm flex flex-col"
                >
                  {item.media_url ? (
                    <button
                      type="button"
                      onClick={() =>
                        openLightbox(
                          [item.media_url, ...item.gallery_images].filter(Boolean),
                          0,
                        )
                      }
                      className="h-52 w-full overflow-hidden bg-ink/5 cursor-pointer group"
                    >
                      <img
                        src={item.media_url}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </button>
                  ) : (
                    <div className="h-52 bg-forest/10 flex items-center justify-center text-ink/35">
                      <Camera size={28} />
                    </div>
                  )}
                  <div className="p-4 space-y-1.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      {item.category && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F0F2F5] text-ink/75 text-[11px] font-semibold">
                          {item.category}
                        </span>
                      )}
                      {item.shoot_year && (
                        <span className="text-[11.5px] text-ink/50">{item.shoot_year}</span>
                      )}
                    </div>
                    <h3 className="text-[15px] font-bold text-ink">{item.title}</h3>
                    {item.subtitle && (
                      <p className="text-[12.5px] text-ink/65">{item.subtitle}</p>
                    )}
                    {item.location && (
                      <div className="flex items-center gap-1 text-[12px] text-ink/55 pt-1">
                        <MapPin size={12} />
                        <span>{item.location}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5: FOLLOWERS ───────────────────────────────────────────────── */}
      {activeTab === 'followers' && (
        <div className="bg-white rounded-2xl border border-ink/10 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold text-ink">
              Followers ({profile.followers_count})
            </h2>
          </div>

          {profile.followers.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Users size={32} className="mx-auto text-ink/30" />
              <p className="text-[14px] text-ink/60">
                No followers yet. Be the first to follow {displayName}!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {profile.followers.map((fol) => (
                <div
                  key={fol.id}
                  className="p-3.5 rounded-2xl border border-ink/10 flex items-center gap-3.5 bg-white hover:bg-[#F7F8FA] transition-colors"
                >
                  <AvatarBadge
                    src={fol.avatar}
                    name={fol.name}
                    className="w-16 h-16 rounded-xl"
                    textClass="text-[18px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-bold text-ink truncate">
                        {fol.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-forest/10 text-forest text-[10px] font-bold uppercase">
                        {fol.role}
                      </span>
                    </div>
                    <div className="text-[12.5px] text-ink/60 truncate">
                      {fol.handle}
                      {fol.specialization ? ` • ${fol.specialization}` : ''}
                    </div>
                    <div className="text-[11.5px] text-ink/45 mt-0.5">
                      Followed {formatRelativeTime(fol.followed_at_iso, fol.followed_at)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── PHOTO LIGHTBOX OVERLAY ─────────────────────────────────────────── */}
      {lightboxPhotos.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhotos([])}
        >
          <button
            type="button"
            onClick={() => setLightboxPhotos([])}
            aria-label="Close photo viewer"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>

          {lightboxPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (prev) => (prev - 1 + lightboxPhotos.length) % lightboxPhotos.length,
                  );
                }}
                aria-label="Previous photo"
                className="absolute left-4 sm:left-8 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) => (prev + 1) % lightboxPhotos.length);
                }}
                aria-label="Next photo"
                className="absolute right-4 sm:right-8 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={24} />
              </button>
            </>
          )}

          {isVideoMediaUrl(lightboxPhotos[lightboxIndex] ?? '') ? (
            <video
              src={stripMediaFragment(lightboxPhotos[lightboxIndex] ?? '')}
              controls
              autoPlay
              playsInline
              onClick={(e) => e.stopPropagation()}
              className="max-h-[86vh] max-w-[92vw] rounded-xl bg-black shadow-2xl"
            />
          ) : (
            <img
              src={stripMediaFragment(lightboxPhotos[lightboxIndex] ?? '')}
              alt="Creator showcase photo"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[86vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            />
          )}

          {lightboxPhotos.length > 1 && (
            <div className="absolute bottom-5 px-3.5 py-1.5 rounded-full bg-black/60 text-white text-[12px] font-semibold">
              {lightboxIndex + 1} / {lightboxPhotos.length}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
