export { apiFetch, apiUrl, ApiError } from './client';
export type { FieldError } from './client';
export { buildQuery, fetchList, fetchPage } from './pagination';
export type { Page, QueryValue } from './pagination';
// Namespaced: consumers name their own `login`/`logout` callbacks, and a bare
// named export would collide with them.
export * as authApi from './auth';
export type { RegisterOptions } from './auth';
export * as accountApi from './account';
export * as collaborateApi from './collaborate';
export * as collaborationApi from './collaboration';
export * as creatorBillingApi from './creatorBilling';
export * as creatorEnquiriesApi from './creatorEnquiries';
export * as creatorProjectsApi from './creatorProjects';
export * as creatorLandingApi from './creatorLanding';
export * as reportsApi from './reports';
export * as subscriptionsApi from './subscriptions';
export * as supportApi from './support';
export * as notificationsApi from './notifications';
export type {
  CollaborateCreatorDto,
  CollaborateDashboardDto,
  CollaborateDashboardKpiDto,
  CollaborationActivityDto,
  CollaborationFileDto,
  CollaborationMessageDto,
  CollaborationMilestoneDto,
  CollaborationPaymentDto,
  CollaborationPaymentKind,
  CollaborationPaymentMethod,
  CollaborationPaymentStatus,
  CollaborationStatus,
  CollaborationSummaryDto,
  CollaborationWorkspaceDto,
  CollaboratorPartnerCardDto,
  CreateCollaborationPayload,
  RecordCollaborationPaymentPayload,
  ResponsibilityItemDto,
  UpdateCollaborationPayload,
} from './collaborate';
export type {
  AiConversationDetailDto,
  AiConversationSummaryDto,
  AiGeneratedInvoiceApiDto,
  AiMessageDto,
  BriefingActionItemDto,
  BriefingChatResponseDto,
  CallStatus,
  ClientBriefingDto,
  CommunityCollaborationRequestDto,
  CommunityCommentDto,
  CommunityCreatorPortfolioItemDto,
  CommunityCreatorProfileDto,
  CommunityFeedDto,
  CommunityFollowerDto,
  CommunityPostDto,
  CreatorBriefingDto,
  CreatorReferralEntryDto,
  CreatorReferralSummaryDto,
  DirectMessageItemDto,
  DirectMessageThreadDto,
  DistanceCalculateResponseDto,
  GalleryFavoritesDto,
  MessageAutoReplySettingDto,
  WatermarkSettingsApiDto,
  GalleryColorPalette,
  GalleryCoverStyle,
  GalleryCustomColorsDto,
  GalleryDesignDto,
  GalleryDesignUpdateDto,
  GalleryGridStyle,
  GalleryLookAndFeel,
  GallerySceneHeaderStyle,
  IssuedProjectShareDto,
  NextProjectWeatherApiDto,
  ProjectAssetDto,
  ProjectCallDto,
  ProjectCommentDto,
  ProjectFolderDto,
  ProjectLogisticsDto,
  ProjectSettingsApiDto,
  ProjectShareDto,
  ProjectTaskDto,
  ProjectTeamAssignmentDto,
  ScreenSecurityStatusDto,
  SendGalleryToClientRequestDto,
  SendGalleryToClientResponseDto,
  TaskPriority,
  TaskStatus,
} from './collaboration';
export type {
  CreatorAvailability,
  CreatorBookedSlot,
  CreatorConsultation,
  CreatorConsultationStatus,
  CreatorConversionResult,
  CreatorEnquiry,
  CreatorEnquiryDetail,
  CreatorEnquiryEvent,
  CreatorEnquiryPatch,
  CreatorEnquiryStatus,
  CreatorExistingAccount,
  CreatorMeetingProvider,
} from './creatorEnquiries';
export type { CreateCreatorInvoiceRequest } from './creatorBilling';
export type {
  CreatorCustomerCreate,
  CreatorCustomerCreateResult,
  CreatorCustomerOption,
  CreatorProjectCreate,
  CreatorProjectPatch,
  ProjectClientInviteRequest,
  ProjectClientInviteResult,
} from './creatorProjects';
export type {
  CreatorBookingRequestDto,
  CreatorBookingSubmission,
  CreatorPortfolioItemDto,
  CreatorStudioProfileDto,
  LandingAccentToken,
  LandingConfigDto,
  LandingFaqItem,
  LandingHeadingFont,
  LandingHeroLayout,
  LandingSectionsVisibility,
  LandingServicePackage,
  LandingStatItem,
  LandingTestimonial,
  LandingThemePreset,
} from './creatorLanding';
export type {
  CashFlowBucketDto,
  CashFlowEntryDto,
  CreatorExpenseDto,
  CreatorReportDto,
  DailyActivityGroupDto,
  DailyActivityItemDto,
  ReportInvoiceRowDto,
  ReportPeriod,
  ReportProjectRowDto,
} from './reports';
export type { AdminIssue, Issue, IssueStatus } from './support';
export type {
  AdminSubscriberRowDto,
  AdminSubscriptionsOverviewDto,
  BillingPortalResponseDto,
  ChangePlanResponseDto,
  CreatorSubscriptionDetailDto,
  DowngradeBlockerDto,
  PublicSubscriptionCatalogDto,
  SubscriptionBillingCycle,
  SubscriptionBillingEventDto,
  SubscriptionCheckoutResponseDto,
  SubscriptionFeatureMetaDto,
  SubscriptionPlanCode,
  SubscriptionPlanDto,
  SubscriptionPromoSettingsDto,
  SubscriptionStatus,
  SubscriptionUsageDto,
} from './subscriptions';
export type {
  AppNotification,
  NotificationFeed,
  NotificationTopic,
  MarkReadResult,
} from './notifications';
export type {
  NotificationKind,
  PreferenceChanges,
  Preferences,
  ProfileChanges,
} from './account';
export type {
  AccountType,
  AdminStats,
  CreatorPerformance,
  CreatorReport,
  EnquiryCounts,
  MonthlyPoint,
  MonthlyReport,
  Project,
  ProjectCounts,
  ProjectDetail,
  ProjectEvent,
  ProjectStage,
  ReleaseMode,
  WatermarkPolicy,
  UserCounts,
  BillingStats,
  Invoice,
  InvoiceAction,
  InvoiceDetail,
  InvoiceLineItem,
  InvoiceStatus,
  Payment,
  PaymentMethod,
  PaymentRow,
  PaymentStatus,
  Refund,
  RefundState,
  RefundStatus,
  Settlement,
  TokenResponse,
  User,
  AccessGroup,
  Permission,
  UserRole,
  UserStatus,
} from './types';
