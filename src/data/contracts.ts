export type Severity = "critical" | "warning" | "info";
export type TrendDirection = "up" | "down" | "stable";
export type DataFreshness = "live" | "recent" | "delayed";

export interface Scope {
  organizationId: string;
  organizationName: string;
  locationId: string | "all";
  locationName: string;
  periodLabel: string;
}

export interface AttentionItem {
  id: string;
  severity: Severity;
  title: string;
  description: string;
  metric: string;
  comparison: string;
  locationName: string;
  coverage: string;
}

export interface PulseMetric {
  id: string;
  label: string;
  value: string;
  note: string;
  trend: TrendDirection;
  trendLabel: string;
  targetValue?: string;
  series?: number[];
}

export interface ServiceSummary {
  analyzed: number;
  total: number;
  checkOffered: number;
  checkMissed: number;
  pending: number;
  coverageLabel: string;
}

export interface ServiceStage {
  id: string;
  label: string;
  rate: number;
  previousRate: number;
  issues: number;
  analyzed: number;
}

export interface ServiceEvidenceCase {
  id: string;
  stageId: string;
  dateLabel: string;
  timeLabel: string;
  durationLabel: string;
  employeeLabel: string;
  ruleLabel: string;
  excerpt: string;
  explanation: string;
  visitLabel: string;
  receiptLabel: string;
  sourceLabel: string;
}

export interface ServiceQualitySummary {
  requiredRate: number;
  completedChecks: number;
  totalChecks: number;
  topIssueLabel: string;
  topIssueCount: number;
  checkOfferTrend: number[];
  stages: ServiceStage[];
  evidenceCases: ServiceEvidenceCase[];
  /** NORYX: the same share for the comparable period */
  previousRequiredRate?: number | null;
  /** NORYX: dates of checkOfferTrend points */
  checkOfferTrendLabels?: string[];
}

export interface GuestFlowHour {
  label: string;
  arrivals: number;
  present: number;
}

export interface GuestDurationBucket {
  label: string;
  count: number;
  share: number;
}

export interface GuestVisit {
  id: string;
  arrivedAt: string;
  departedAt: string;
  durationLabel: string;
  waitLabel: string | null;
  outcomeLabel: string;
  outcome: "served" | "waiting" | "left" | "unknown";
  sourceLabel: string;
}

export interface GuestFlowSummary {
  visitors: number;
  comparisonPercent: number;
  contactedVisitors: number | null;
  servedVisitors: number | null;
  linkedPurchases: number | null;
  peakHourLabel: string;
  peakGuests: number;
  maxConcurrent: number;
  maxConcurrentTimeLabel: string;
  medianVisitLabel: string;
  visitsWithoutContact: number | null;
  contactRate: number | null;
  waitingMinutesLabel: string | null;
  /** NORYX: "к прошлому четвергу до 14:00" - a day in progress is compared with the same hours */
  comparisonLabel?: string;
  /** NORYX: dates of the trend points ("18.11") */
  trendLabels?: string[];
  hourly: GuestFlowHour[];
  durationBuckets: GuestDurationBucket[];
  trend: number[];
  visits: GuestVisit[];
}

export interface ServiceCoverageBreakdown {
  applicableVisits: number;
  speechDetected: number;
  analyzedDialogs: number;
  excludedVisits: number;
  pendingDialogs: number;
}

export interface ShiftSummary {
  statusLabel: string;
  scheduleLabel: string;
  firstSeenLabel: string;
  durationLabel: string;
  breaksLabel: string;
  coverageLabel: string;
  completionPercent: number;
}

export interface ShiftPresenceInterval {
  startPercent: number;
  endPercent: number;
  kind: "present" | "break";
  label: string;
}

export interface TeamShiftEvent {
  id: string;
  timeLabel: string;
  title: string;
  detail: string;
  tone: "cold" | "neutral" | "hot";
}

export interface ShiftHistoryItem {
  id: string;
  dateLabel: string;
  employeeLabel: string;
  scheduleLabel: string;
  actualLabel: string;
  statusLabel: string;
  status: "active" | "on-time" | "late" | "early";
}

export interface TeamEmployeePerformance {
  id: string;
  label: string;
  locationId?: string;
  locationLabel?: string;
  shiftStatusLabel: string;
  attributionLabel: string;
  revenue: number;
  checks: number;
  itemsPerCheck: number;
  receiptOfferRate: number | null;
  averageServiceTime: string;
  onTimeShiftRate: number | null;
  issueCount: number;
  dailySnapshots: TeamEmployeeDailySnapshot[];
  events: TeamEmployeeEvent[];
}

export interface TeamEmployeeDailySnapshot {
  dateLabel: string;
  revenue: number;
  checks: number;
  itemsPerCheck: number;
  receiptOfferRate: number | null;
  averageServiceTime: string;
  onTimeShiftRate: number | null;
  issueCount: number;
}

export interface TeamEmployeeEventProof {
  id: string;
  kind: "audio" | "image" | "data";
  label: string;
  meta: string;
  content: string;
  assetUrl?: string;
  thumbnailUrl?: string;
  mimeType?: string;
}

export interface TeamEmployeeEvent {
  id: string;
  tone: "positive" | "attention" | "neutral";
  statusLabel: string;
  dateLabel: string;
  timeLabel: string;
  title: string;
  detail: string;
  evidenceLabel: string;
  evidence: string;
  explanation: string;
  sourceLabel: string;
  visitLabel: string;
  receiptLabel: string;
  proofs: TeamEmployeeEventProof[];
}

export interface TeamShiftsSummary {
  statusLabel: string;
  employeeLabel: string;
  scheduleLabel: string;
  firstSeenLabel: string;
  currentTimeLabel: string;
  durationLabel: string;
  breakLabel: string;
  presenceIntervals: ShiftPresenceInterval[];
  period: {
    onTime: number;
    total: number;
    lateCount: number;
    lateMinutes: number;
    earlyCount: number;
    earlyMinutes: number;
    unstaffedMinutes: number;
  };
  events: TeamShiftEvent[];
  history: ShiftHistoryItem[];
  employees: TeamEmployeePerformance[];
}

export type CameraFeedStatus = "live" | "delayed" | "unavailable";

export interface CameraFeed {
  id: string;
  name: string;
  zoneLabel: string;
  status: CameraFeedStatus;
  statusLabel: string;
  freshnessLabel: string;
  previewSrc: string;
  guests: number;
  staff: number;
}

export interface CamerasSummary {
  liveCount: number;
  totalCount: number;
  recordingLabel: string;
  feeds: CameraFeed[];
}

export type SalesPeriodId = "today" | "week" | "month";

export interface SalesPeriodSnapshot {
  id: SalesPeriodId;
  label: string;
  comparisonLabel: string;
  revenue: number;
  revenueChange: number;
  checks: number;
  checksChange: number;
  averageCheck: number;
  averageCheckChange: number;
  itemsPerCheck: number | null;
  itemsPerCheckChange: number;
  medianCheck: number;
  largeChecks: number;
  largeCheckThreshold: number;
  loyaltyGuests: number;
  totalGuests: number;
  newGuests: number;
  returningGuests: number;
  returnRate: number;
  retentionRate: number;
  revenuePerVisitor: number | null;
  revenueSeries: number[];
  revenueSeriesLabels: string[];
  seriesStartLabel: string;
  seriesEndLabel: string;
  checksPerHundredVisitors: number | null;
  linkedVisits: number | null;
  recommendationAverageCheck: number | null;
  baselineAverageCheck: number | null;
  serviceSample: number;
  upsellItemsPerCheck: number | null;
  baselineItemsPerCheck: number | null;
  unattendedVisits: number | null;
  unattendedWithoutReceipt: number | null;
}

export interface SalesLocationSummary {
  id: string;
  name: string;
  coverageLabel: string;
  revenue: Record<SalesPeriodId, number>;
  checks: Record<SalesPeriodId, number>;
  newGuests: Record<SalesPeriodId, number>;
  returnRate: Record<SalesPeriodId, number>;
  retentionRate: Record<SalesPeriodId, number>;
  largeChecks: Record<SalesPeriodId, number>;
  categoryShare: Record<SalesPeriodId, Record<string, number>>;
}

export interface SalesCategoryTrendPoint {
  label: string;
  revenue: number;
  share: Record<string, number>;
}

export interface SalesCategorySummary {
  id: string;
  label: string;
  revenue: Record<SalesPeriodId, number>;
  share: Record<SalesPeriodId, number>;
}

export interface SalesEmployeeSummary {
  id: string;
  label: string;
  attributionLabel: string;
  revenue: Record<SalesPeriodId, number>;
  checks: Record<SalesPeriodId, number>;
  itemsPerCheck: Record<SalesPeriodId, number>;
  receiptOfferRate: Record<SalesPeriodId, number | null>;
  averageServiceTime: Record<SalesPeriodId, string>;
  issueCount: Record<SalesPeriodId, number>;
}

export interface SalesSummary {
  sourceLabel: string;
  freshnessLabel: string;
  periods: SalesPeriodSnapshot[];
  locations: SalesLocationSummary[];
  categories: SalesCategorySummary[];
  categoryTrend: SalesCategoryTrendPoint[];
  employees: SalesEmployeeSummary[];
}

export interface RecentEvent {
  id: string;
  timeLabel: string;
  title: string;
  detail: string;
  severity: Severity;
  sourceLabel: string;
}

export type EventJournalCategory = "service" | "shift" | "sales" | "guest";

export interface EventJournalEvent extends TeamEmployeeEvent {
  category: EventJournalCategory;
  categoryLabel: string;
  employeeId: string;
  employeeLabel: string;
  locationId: string;
  locationLabel: string;
}

export interface DataSourceStatus {
  id: "camera" | "audio" | "sales";
  label: string;
  statusLabel: string;
  state: "online" | "delayed" | "offline";
}

export interface LiveLoadSummary {
  occupancy: number;
  lastHour: number;
  loadPercent: number;
  statusLabel: string;
}

export interface SourceAlert {
  id: string;
  title: string;
  detail: string;
  sinceLabel: string;
}

export interface ShellSnapshot {
  scope: Scope;
  freshness: DataFreshness;
  freshnessLabel: string;
  alerts?: SourceAlert[];
}

export interface OverviewPageSnapshot extends ShellSnapshot {
  attention: AttentionItem[];
  pulse: PulseMetric[];
  service: ServiceSummary;
  serviceQuality: ServiceQualitySummary;
  shift: ShiftSummary;
  liveLoad: LiveLoadSummary;
  recentEvents: RecentEvent[];
  sources: DataSourceStatus[];
}

export interface GuestServicePageSnapshot extends ShellSnapshot {
  service: ServiceSummary;
  serviceQuality: ServiceQualitySummary;
  guestFlow: GuestFlowSummary;
  serviceCoverage: ServiceCoverageBreakdown;
}

export interface TeamPageSnapshot extends ShellSnapshot {
  teamShifts: TeamShiftsSummary;
}

export interface CamerasPageSnapshot extends ShellSnapshot {
  cameras: CamerasSummary;
}

export interface SalesPageSnapshot extends ShellSnapshot {
  sales: SalesSummary;
}

export interface EventJournalSnapshot extends ShellSnapshot {
  events: EventJournalEvent[];
}

export type AccessRoleId = "superadmin" | "owner" | "manager" | "observer";
export type AccessPermissionGroup = "sections" | "sensitive";

export interface AccessRoleOption {
  id: AccessRoleId;
  label: string;
  description: string;
}

export interface AccessPermission {
  id: string;
  label: string;
  group: AccessPermissionGroup;
  enabled: boolean;
  source: "role" | "override";
}

export interface AccessUser {
  id: string;
  organizationId: string;
  displayName: string;
  contextLabel: string;
  roleId: AccessRoleId;
  roleLabel: string;
  status: "active" | "paused";
  statusLabel: string;
  organizationLabel: string;
  locationLabels: string[];
  allLocations: boolean;
  lastSeenLabel: string;
  updatedLabel: string;
  permissions: AccessPermission[];
}

export interface AccessOrganization {
  id: string;
  label: string;
  statusLabel: string;
  locationLabels: string[];
}

export interface AccessCenterSnapshot extends ShellSnapshot {
  currentUserId: string;
  canManageAccess: boolean;
  roleOptions: AccessRoleOption[];
  organizations: AccessOrganization[];
  internalAdmins: AccessUser[];
  users: AccessUser[];
}

export interface AnalyticsQuery {
  organizationId: string;
  locationIds: string[] | "all";
  dateFrom: string;
  dateTo: string;
  timezone: string;
  cursor?: string;
  limit?: number;
}

export interface DataRequestOptions {
  signal?: AbortSignal;
}

export type DashboardResource =
  | "shell"
  | "overview"
  | "guest-service"
  | "team"
  | "cameras"
  | "sales"
  | "event-journal"
  | "access-center";

export interface DashboardDataSource {
  getShell(query: AnalyticsQuery, options?: DataRequestOptions): Promise<ShellSnapshot>;
  getOverview(query: AnalyticsQuery, options?: DataRequestOptions): Promise<OverviewPageSnapshot>;
  getGuestService(query: AnalyticsQuery, options?: DataRequestOptions): Promise<GuestServicePageSnapshot>;
  getTeam(query: AnalyticsQuery, options?: DataRequestOptions): Promise<TeamPageSnapshot>;
  getCameras(query: AnalyticsQuery, options?: DataRequestOptions): Promise<CamerasPageSnapshot>;
  getSales(query: AnalyticsQuery, options?: DataRequestOptions): Promise<SalesPageSnapshot>;
  getEventJournal(query: AnalyticsQuery, options?: DataRequestOptions): Promise<EventJournalSnapshot>;
  getAccessCenter(query: AnalyticsQuery, options?: DataRequestOptions): Promise<AccessCenterSnapshot>;
}
