import type {
  AccessCenterSnapshot,
  AnalyticsQuery,
  CamerasPageSnapshot,
  DashboardDataSource,
  DashboardResource,
  DataRequestOptions,
  EventJournalSnapshot,
  GuestServicePageSnapshot,
  OverviewPageSnapshot,
  SalesPageSnapshot,
  ShellSnapshot,
  TeamPageSnapshot,
} from "./contracts";
import type { BackendEnvelopeDto, BackendErrorDto } from "./dto";

const resourcePaths: Record<DashboardResource, string> = {
  shell: "/v1/dashboard/shell",
  overview: "/v1/dashboard/overview",
  "guest-service": "/v1/dashboard/guest-service",
  team: "/v1/dashboard/team",
  cameras: "/v1/dashboard/cameras",
  sales: "/v1/dashboard/sales",
  "event-journal": "/v1/dashboard/events",
  "access-center": "/v1/access-center",
};

export type DataSourceErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "not-configured"
  | "rate-limited"
  | "network"
  | "invalid-response"
  | "server";

export class DataSourceError extends Error {
  readonly code: DataSourceErrorCode;
  readonly status?: number;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(message: string, options: { code: DataSourceErrorCode; status?: number; requestId?: string; details?: Record<string, unknown> }) {
    super(message);
    this.name = "DataSourceError";
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.details = options.details;
  }
}

export interface BackendDataSourceOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  getAccessToken?: () => string | null | Promise<string | null>;
}

function queryParams(query: AnalyticsQuery) {
  const params = new URLSearchParams({
    organization_id: query.organizationId,
    location_ids: query.locationIds === "all" ? "all" : query.locationIds.join(","),
    date_from: query.dateFrom,
    date_to: query.dateTo,
    timezone: query.timezone,
  });
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  return params;
}

function errorCode(status: number, backendCode?: string): DataSourceErrorCode {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return backendCode === "SOURCE_NOT_CONFIGURED" ? "not-configured" : "not-found";
  if (status === 429) return "rate-limited";
  if (status >= 500) return "server";
  return "invalid-response";
}

function toSnapshot<TSnapshot extends ShellSnapshot>(envelope: BackendEnvelopeDto<TSnapshot>): TSnapshot {
  const { scope, ...payload } = envelope.data;
  return {
    ...payload,
    scope: {
      organizationId: scope.organization_id,
      organizationName: scope.organization_name,
      locationId: scope.location_id,
      locationName: scope.location_name,
      periodLabel: scope.period_label,
    },
    freshness: envelope.meta.freshness,
    freshnessLabel: envelope.meta.freshness_label,
  } as unknown as TSnapshot;
}

export function createBackendDataSource(options: BackendDataSourceOptions): DashboardDataSource {
  const baseUrl = options.baseUrl.replace(/\/$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request<TSnapshot extends ShellSnapshot>(resource: DashboardResource, query: AnalyticsQuery, requestOptions?: DataRequestOptions): Promise<TSnapshot> {
    const token = await options.getAccessToken?.();
    const headers = new Headers({ Accept: "application/json" });
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${resourcePaths[resource]}?${queryParams(query)}`, {
        method: "GET",
        credentials: "include",
        headers,
        signal: requestOptions?.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      throw new DataSourceError("Не удалось связаться с сервером VEDENIX", { code: "network" });
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as BackendErrorDto | null;
      throw new DataSourceError(payload?.error.message ?? `Backend вернул HTTP ${response.status}`, {
        code: errorCode(response.status, payload?.error.code),
        status: response.status,
        requestId: payload?.error.request_id ?? response.headers.get("x-request-id") ?? undefined,
        details: payload?.error.details,
      });
    }

    const envelope = await response.json().catch(() => null) as BackendEnvelopeDto<TSnapshot> | null;
    if (!envelope?.data?.scope || !envelope.meta?.request_id || !envelope.meta.freshness) {
      throw new DataSourceError("Backend вернул ответ, не соответствующий контракту VEDENIX", {
        code: "invalid-response",
        status: response.status,
        requestId: response.headers.get("x-request-id") ?? undefined,
      });
    }
    return toSnapshot(envelope);
  }

  return {
    getShell: (query, requestOptions) => request<ShellSnapshot>("shell", query, requestOptions),
    getOverview: (query, requestOptions) => request<OverviewPageSnapshot>("overview", query, requestOptions),
    getGuestService: (query, requestOptions) => request<GuestServicePageSnapshot>("guest-service", query, requestOptions),
    getTeam: (query, requestOptions) => request<TeamPageSnapshot>("team", query, requestOptions),
    getCameras: (query, requestOptions) => request<CamerasPageSnapshot>("cameras", query, requestOptions),
    getSales: (query, requestOptions) => request<SalesPageSnapshot>("sales", query, requestOptions),
    getEventJournal: (query, requestOptions) => request<EventJournalSnapshot>("event-journal", query, requestOptions),
    getAccessCenter: (query, requestOptions) => request<AccessCenterSnapshot>("access-center", query, requestOptions),
  };
}
