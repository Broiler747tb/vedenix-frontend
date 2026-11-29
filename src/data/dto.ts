import type {
  AccessCenterSnapshot,
  CamerasPageSnapshot,
  DataFreshness,
  EventJournalSnapshot,
  GuestServicePageSnapshot,
  OverviewPageSnapshot,
  SalesPageSnapshot,
  ShellSnapshot,
  TeamPageSnapshot,
} from "./contracts";

export interface BackendScopeDto {
  organization_id: string;
  organization_name: string;
  location_id: string | "all";
  location_name: string;
  period_label: string;
}

export interface BackendResponseMetaDto {
  request_id: string;
  generated_at: string;
  freshness: DataFreshness;
  freshness_label: string;
  partial_sources?: string[];
  next_cursor?: string | null;
}

export type BackendPagePayloadDto<TSnapshot extends ShellSnapshot> =
  Omit<TSnapshot, keyof ShellSnapshot> & { scope: BackendScopeDto };

export interface BackendEnvelopeDto<TSnapshot extends ShellSnapshot> {
  data: BackendPagePayloadDto<TSnapshot>;
  meta: BackendResponseMetaDto;
}

export type ShellDto = BackendEnvelopeDto<ShellSnapshot>;
export type OverviewDto = BackendEnvelopeDto<OverviewPageSnapshot>;
export type GuestServiceDto = BackendEnvelopeDto<GuestServicePageSnapshot>;
export type TeamDto = BackendEnvelopeDto<TeamPageSnapshot>;
export type CamerasDto = BackendEnvelopeDto<CamerasPageSnapshot>;
export type SalesDto = BackendEnvelopeDto<SalesPageSnapshot>;
export type EventJournalDto = BackendEnvelopeDto<EventJournalSnapshot>;
export type AccessCenterDto = BackendEnvelopeDto<AccessCenterSnapshot>;

export interface BackendErrorDto {
  error: {
    code: string;
    message: string;
    request_id?: string;
    details?: Record<string, unknown>;
  };
}
