import { useEffect, useId, useMemo, useState } from "react";
import {
  Aperture,
  AlertTriangle,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Database,
  FileAudio,
  Gauge,
  ImageIcon,
  ListFilter,
  Menu,
  MessageSquareText,
  Ellipsis,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  ReceiptText,
  ScanSearch,
  ShieldCheck,
  Sun,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { dataSource } from "./data";
import { DataSourceError } from "./data/backend";
import { Button, IconButton, InteractiveRow, SegmentedControl, SelectField, ToggleButton } from "./components/ui";
import type {
  AccessCenterSnapshot,
  AccessPermission,
  AccessRoleId,
  AccessUser,
  AnalyticsQuery,
  CamerasPageSnapshot,
  EventJournalCategory,
  EventJournalEvent,
  EventJournalSnapshot,
  GuestServicePageSnapshot,
  OverviewPageSnapshot,
  SalesPageSnapshot,
  SalesPeriodId,
  ServiceStage,
  Severity,
  ShellSnapshot,
  TeamEmployeePerformance,
  TeamEmployeeEventProof,
  TeamPageSnapshot,
} from "./data/contracts";
import { typesetRussian } from "./lib/typography";
import { initializeTelegramShell } from "./platform/telegram";
import { AuthScreen } from "./AuthScreen";

const navigation = [
  { id: "overview", label: "Обзор", icon: Aperture },
  { id: "guests", label: "Гости и сервис", icon: MessageSquareText },
  { id: "team", label: "Команда", icon: UsersRound },
  { id: "cameras", label: "Камеры", icon: Camera },
  { id: "sales", label: "Продажи", icon: CircleDollarSign },
] as const;

const demoScopeProjects = [
  { id: "tea-story", label: "Чайная история", meta: "Текущий проект" },
] as const;

const demoScopeLocations = [
  { id: "north-komarova", label: "Северный · Комарова", meta: "Аналитика подключена", available: true },
  { id: "cosmonauts", label: "Космонавтов", meta: "Аналитика ещё не подключена", available: false },
  { id: "komarova", label: "Комарова", meta: "Аналитика ещё не подключена", available: false },
] as const;

type PrimaryNavigationId = (typeof navigation)[number]["id"];
type NavigationId = PrimaryNavigationId | "performance" | "profile";
type Theme = "dark" | "light";
type ScopeMenu = "project" | "location";
type EvidenceContext = { stageId: string; title: string };
type CalendarMode = "single" | "range";
type AnalyticsDateRange = { start: string; end: string };
type GuestServiceViewId = "summary" | "flow" | "standards";
type ProfileViewId = "account" | "access" | "application";
type RouteDrawer = "employee" | "journal" | "evidence" | null;
type AppRouteState = {
  section: NavigationId;
  guestView: GuestServiceViewId;
  profileView: ProfileViewId;
  analyticsPeriod: AnalyticsDateRange;
  drawer: RouteDrawer;
  employeeId: string | null;
  eventId: string | null;
  evidenceContext: EvidenceContext | null;
};

// NORYX: data starts 9 Nov 2026; "today" is the shop's operating day in Moscow (the day ends at 04:00)
function operatingDayIso() {
  return new Date(Date.now() + 3 * 3600_000 - 4 * 3600_000).toISOString().slice(0, 10);
}
const analyticsDateLimits = { start: "2026-11-09", end: operatingDayIso() };
const dash = "—";
function na(value: number | null | undefined, suffix = "") {
  return value === null || value === undefined || Number.isNaN(value) ? dash : `${value}${suffix}`;
}
function naLocale(value: number | null | undefined) {
  return value === null || value === undefined ? dash : value.toLocaleString("ru-RU");
}
function ruPlural(value: number, one: string, few: string, many: string) {
  const n = Math.abs(value) % 100;
  const d = n % 10;
  if (n > 10 && n < 20) return many;
  if (d === 1) return one;
  if (d >= 2 && d <= 4) return few;
  return many;
}
function signedPercent(value: number) {
  return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value)}%`;
}
const analyticsMonthLimits = { start: "2026-11", end: operatingDayIso().slice(0, 7) };   // NORYX: data starts November 2026
const monthNames = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const monthNamesGenitive = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const navigationIds: NavigationId[] = [...navigation.map((item) => item.id), "performance", "profile"];
const guestViewIds: GuestServiceViewId[] = ["summary", "flow", "standards"];
const profileViewIds: ProfileViewId[] = ["account", "access", "application"];

function readAppRoute(): AppRouteState {
  const fallback: AppRouteState = {
    section: "overview",
    guestView: "summary",
    profileView: "account",
    analyticsPeriod: { start: analyticsDateLimits.end, end: analyticsDateLimits.end },
    drawer: null,
    employeeId: null,
    eventId: null,
    evidenceContext: null,
  };
  if (typeof window === "undefined") return fallback;

  const params = new URLSearchParams(window.location.search);
  const sectionParam = params.get("section") as NavigationId | null;
  const section = sectionParam && navigationIds.includes(sectionParam) ? sectionParam : fallback.section;
  const viewParam = params.get("view");
  const guestView = section === "guests" && guestViewIds.includes(viewParam as GuestServiceViewId) ? viewParam as GuestServiceViewId : fallback.guestView;
  const profileView = section === "profile" && profileViewIds.includes(viewParam as ProfileViewId) ? viewParam as ProfileViewId : fallback.profileView;
  const start = params.get("from") ?? analyticsDateLimits.end;
  const end = params.get("to") ?? start;
  const validPeriod = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end;
  const drawerParam = params.get("drawer") as RouteDrawer;
  const drawer = drawerParam && ["employee", "journal", "evidence"].includes(drawerParam) ? drawerParam : null;
  const stageId = params.get("stage");

  return {
    section,
    guestView,
    profileView,
    analyticsPeriod: validPeriod ? { start, end } : fallback.analyticsPeriod,
    drawer,
    employeeId: drawer === "employee" ? params.get("employee") : null,
    eventId: drawer === "journal" ? params.get("event") ?? "" : null,
    evidenceContext: drawer === "evidence" && stageId ? { stageId, title: params.get("title") ?? "Подтверждения" } : null,
  };
}

function writeAppRoute(route: AppRouteState, mode: "push" | "replace" = "push") {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  params.set("section", route.section);
  params.set("organization", demoScopeProjects[0].id);
  params.set("location", demoScopeLocations[0].id);
  params.set("from", route.analyticsPeriod.start);
  params.set("to", route.analyticsPeriod.end);
  if (route.section === "guests") params.set("view", route.guestView);
  if (route.section === "profile") params.set("view", route.profileView);
  if (route.drawer) params.set("drawer", route.drawer);
  if (route.drawer === "employee" && route.employeeId) params.set("employee", route.employeeId);
  if (route.drawer === "journal" && route.eventId) params.set("event", route.eventId);
  if (route.drawer === "evidence" && route.evidenceContext) {
    params.set("stage", route.evidenceContext.stageId);
    params.set("title", route.evidenceContext.title);
  }
  const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
  window.history[mode === "push" ? "pushState" : "replaceState"](null, "", nextUrl);
}

function parseIsoDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shiftIsoDate(value: string, days: number) {
  const date = parseIsoDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

function formatAnalyticsPeriod(range: AnalyticsDateRange) {
  const start = parseIsoDate(range.start);
  const end = parseIsoDate(range.end);
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const startMonth = start.getUTCMonth();
  const endMonth = end.getUTCMonth();
  if (range.start === range.end) return range.end === analyticsDateLimits.end ? `Сегодня, ${endDay} ${monthNamesGenitive[endMonth]}` : `${endDay} ${monthNamesGenitive[endMonth]}`;
  if (startMonth === endMonth) return `${startDay}–${endDay} ${monthNamesGenitive[endMonth]}`;
  return `${startDay} ${monthNamesGenitive[startMonth]} – ${endDay} ${monthNamesGenitive[endMonth]}`;
}

function dateLabelToIso(label: string) {
  const normalized = label.trim().toLowerCase();
  if (normalized === "сегодня") return analyticsDateLimits.end;
  if (normalized === "вчера") return shiftIsoDate(analyticsDateLimits.end, -1);
  const match = normalized.match(/^(\d{1,2})\s+([а-яё]+)$/i);
  if (!match) return null;
  const monthIndex = monthNamesGenitive.indexOf(match[2]);
  if (monthIndex < 0) return null;
  return `2026-${String(monthIndex + 1).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`;
}

function formatDrawerDate(iso: string) {
  if (iso === analyticsDateLimits.end) return "Сегодня";
  const date = parseIsoDate(iso);
  return `${date.getUTCDate()} ${monthNamesGenitive[date.getUTCMonth()]}`;
}

function periodToSalesId(range: AnalyticsDateRange): SalesPeriodId {
  const days = Math.round((parseIsoDate(range.end).getTime() - parseIsoDate(range.start).getTime()) / 86400000) + 1;
  if (days <= 1) return "today";
  if (days <= 7) return "week";
  return "month";
}

function CalendarPopover({ value, onChange, onClose, singleDateOnly = false }: { value: AnalyticsDateRange; onChange: (value: AnalyticsDateRange) => void; onClose: () => void; singleDateOnly?: boolean }) {
  const [mode, setMode] = useState<CalendarMode>(singleDateOnly || value.start === value.end ? "single" : "range");
  const [visibleMonth, setVisibleMonth] = useState(value.end.slice(0, 7));
  const [draft, setDraft] = useState<AnalyticsDateRange>(value);
  const [year, month] = visibleMonth.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const gridStart = new Date(firstDay);
  gridStart.setUTCDate(1 - leadingDays);
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setUTCDate(gridStart.getUTCDate() + index);
    return { iso: toIsoDate(date), day: date.getUTCDate(), currentMonth: date.getUTCMonth() === month - 1 };
  });

  function selectDate(iso: string) {
    if (singleDateOnly || mode === "single") {
      onChange({ start: iso, end: iso });
      onClose();
      return;
    }
    if (draft.start && draft.end) {
      setDraft({ start: iso, end: "" });
      return;
    }
    if (!draft.start) {
      setDraft({ start: iso, end: "" });
      return;
    }
    setDraft(iso < draft.start ? { start: iso, end: draft.start } : { start: draft.start, end: iso });
  }

  function usePreset(daysCount: number) {
    const end = analyticsDateLimits.end;
    const start = shiftIsoDate(end, -(daysCount - 1));
    onChange({ start, end });
    onClose();
  }

  function shiftMonth(direction: number) {
    const next = new Date(Date.UTC(year, month - 1 + direction, 1));
    setVisibleMonth(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  return (
    <>
      <button className="calendar-popover__scrim" onClick={onClose} aria-label="Закрыть календарь" />
      <section className="calendar-popover" role="dialog" aria-modal="true" aria-label="Выбор даты или периода">
        {!singleDateOnly && <SegmentedControl
          className={`calendar-mode-switch calendar-mode-switch--${mode}`}
          ariaLabel="Режим выбора даты"
          value={mode}
          items={[{ id: "single", label: "Дата" }, { id: "range", label: "Период" }]}
          itemClassName={(_, active) => active ? "calendar-mode-switch__active" : undefined}
          onChange={(nextMode) => {
            setMode(nextMode);
            setDraft(nextMode === "single" || value.start !== value.end ? value : { start: value.start, end: "" });
          }}
        />}
        <header className="calendar-popover__header">
          <IconButton onClick={() => shiftMonth(-1)} disabled={visibleMonth <= analyticsMonthLimits.start} aria-label="Предыдущий месяц"><ChevronLeft size={16} /></IconButton>
          <strong>{typesetRussian(`${monthNames[month - 1]} ${year}`)}</strong>
          <IconButton onClick={() => shiftMonth(1)} disabled={visibleMonth >= analyticsMonthLimits.end} aria-label="Следующий месяц"><ChevronRight size={16} /></IconButton>
        </header>
        <div className="calendar-weekdays" aria-hidden="true">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => <span key={day}>{day}</span>)}</div>
        <div className="calendar-grid">
          {days.map((date) => {
            const unavailable = date.iso < analyticsDateLimits.start || date.iso > analyticsDateLimits.end;
            const inRange = Boolean(draft.start && draft.end && date.iso >= draft.start && date.iso <= draft.end);
            const boundary = date.iso === draft.start || date.iso === draft.end;
            return <button className={`${date.currentMonth ? "" : "calendar-day--outside"} ${inRange ? "calendar-day--range" : ""} ${boundary ? "calendar-day--selected" : ""}`} key={date.iso} disabled={unavailable} onClick={() => selectDate(date.iso)} aria-label={`${date.day} ${monthNamesGenitive[parseIsoDate(date.iso).getUTCMonth()]}`} aria-pressed={boundary}>{date.day}</button>;
          })}
        </div>
        <div className={`calendar-presets ${singleDateOnly ? "calendar-presets--single" : ""}`} aria-label={singleDateOnly ? "Быстрый выбор даты" : "Быстрый выбор периода"}>
          <button onClick={() => usePreset(1)}>Сегодня</button>
          {!singleDateOnly && <button onClick={() => usePreset(7)}>7 дней</button>}
          {!singleDateOnly && <button onClick={() => usePreset(21)}>Все данные</button>}
        </div>
        {mode === "range" && <footer className="calendar-popover__footer"><span>{draft.start && draft.end ? formatAnalyticsPeriod(draft) : "Выберите начало и конец"}</span><Button variant="primary" size="small" disabled={!draft.start || !draft.end} onClick={() => { onChange(draft); onClose(); }}>Применить</Button></footer>}
      </section>
    </>
  );
}

const accessRoleDefaults: Record<AccessRoleId, string[]> = {
  superadmin: ["overview", "guests", "team", "cameras", "sales", "journal", "performance", "live-video", "evidence", "transcripts", "employee-names", "export", "financials"],
  owner: ["overview", "guests", "team", "cameras", "sales", "journal", "performance", "live-video", "evidence", "employee-names", "financials"],
  manager: ["overview", "guests", "team", "cameras", "journal", "performance", "evidence", "employee-names"],
  observer: ["overview", "guests", "journal"],
};

const severityLabel: Record<Severity, string> = {
  critical: "Критично",
  warning: "Требует внимания",
  info: "Наблюдение",
};

type OperationalEventTone = "positive" | "attention" | "neutral";

function DateNavigator({ dates, value, onChange }: { dates: string[]; value: string; onChange: (date: string) => void }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const labelsByIso = useMemo(() => new Map(dates.map((label) => [dateLabelToIso(label), label]).filter((entry): entry is [string, string] => Boolean(entry[0]))), [dates]);
  const selectedIso = dateLabelToIso(value) ?? analyticsDateLimits.end;

  const selectIso = (iso: string) => {
    onChange(labelsByIso.get(iso) ?? formatDrawerDate(iso));
  };

  const shiftDate = (days: number) => {
    const nextIso = shiftIsoDate(selectedIso, days);
    if (nextIso < analyticsDateLimits.start || nextIso > analyticsDateLimits.end) return;
    selectIso(nextIso);
  };

  return (
    <div className="drawer-date-picker">
      <div className={`drawer-date-nav ${calendarOpen ? "drawer-date-nav--open" : ""}`} aria-label="Выбор даты">
        <IconButton size="small" onClick={() => shiftDate(-1)} disabled={selectedIso <= analyticsDateLimits.start} aria-label="Предыдущая дата"><ChevronLeft size={14} /></IconButton>
        <button className="drawer-date-nav__date" onClick={() => setCalendarOpen((open) => !open)} aria-label={`Открыть календарь. Выбрано: ${value}`} aria-expanded={calendarOpen}><CalendarDays size={14} /><span>{typesetRussian(value)}</span></button>
        <IconButton size="small" onClick={() => shiftDate(1)} disabled={selectedIso >= analyticsDateLimits.end} aria-label="Следующая дата"><ChevronRight size={14} /></IconButton>
      </div>
      {calendarOpen && <CalendarPopover singleDateOnly value={{ start: selectedIso, end: selectedIso }} onChange={(range) => selectIso(range.end)} onClose={() => setCalendarOpen(false)} />}
    </div>
  );
}

function OperationalEventCard({
  timeLabel,
  dateLabel,
  title,
  detail,
  tone,
  sourceLabel,
  selected = false,
  layout = "card",
  onClick,
}: {
  timeLabel: string;
  dateLabel?: string;
  title: string;
  detail: string;
  tone: OperationalEventTone;
  sourceLabel?: string;
  selected?: boolean;
  layout?: "card" | "inline";
  onClick?: () => void;
}) {
  const className = `operational-event-card operational-event-card--${layout} operational-event-card--${tone} ${onClick ? "operational-event-card--interactive" : ""} ${selected ? "operational-event-card--active" : ""}`;
  const content = (
    <>
      <span className="operational-event-card__meta"><i className={`employee-event-dot employee-event-dot--${tone}`} /><strong>{timeLabel}</strong>{dateLabel && <small>{typesetRussian(dateLabel)}</small>}</span>
      <span className="operational-event-card__copy"><b>{typesetRussian(title)}</b><small>{typesetRussian(detail)}</small></span>
      {sourceLabel && <span className="operational-event-card__source">{typesetRussian(sourceLabel)}</span>}
      {onClick && <ChevronRight className="operational-event-card__chevron" size={14} />}
    </>
  );

  if (onClick) return <InteractiveRow className={className} onClick={onClick} aria-pressed={selected}>{content}</InteractiveRow>;
  return <div className={className}>{content}</div>;
}

function MobileEventBackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="text" size="small" className="mobile-event-back" onClick={onClick}>
      <ChevronLeft size={14} />
      Назад к событиям
    </Button>
  );
}

function EventProofPanel({
  proofs,
  quote,
  context,
}: {
  proofs: TeamEmployeeEventProof[];
  quote?: string;
  context?: { visitLabel?: string; receiptLabel?: string; sourceLabel?: string };
}) {
  const proofPanelId = useId();
  const normalizedProofs = useMemo<TeamEmployeeEventProof[]>(() => {
    const withRequiredImage = proofs.filter((proof) => proof.kind !== "image" || Boolean(proof.assetUrl));
    const proofOrder: Record<TeamEmployeeEventProof["kind"], number> = { audio: 0, data: 1, image: 2 };
    return [...withRequiredImage].sort((left, right) => proofOrder[left.kind] - proofOrder[right.kind]);
  }, [context?.visitLabel, proofs]);
  const [selectedProofId, setSelectedProofId] = useState(normalizedProofs[0]?.id ?? "");
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    setSelectedProofId(normalizedProofs[0]?.id ?? "");
  }, [normalizedProofs]);

  const selectedProof = normalizedProofs.find((proof) => proof.id === selectedProofId) ?? normalizedProofs[0];
  const audioDuration = selectedProof?.kind === "audio" ? Math.max(durationToSeconds(selectedProof.meta), 1) : 0;

  useEffect(() => {
    setIsPlaying(false);
    setElapsedSeconds(0);
  }, [selectedProof?.id]);

  useEffect(() => {
    if (!isPlaying || selectedProof?.kind !== "audio") return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((current) => Math.min(current + 1, audioDuration));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [audioDuration, isPlaying, selectedProof?.kind]);

  useEffect(() => {
    if (isPlaying && elapsedSeconds >= audioDuration) setIsPlaying(false);
  }, [audioDuration, elapsedSeconds, isPlaying]);

  const toggleAudio = () => {
    if (elapsedSeconds >= audioDuration) setElapsedSeconds(0);
    setIsPlaying((current) => !current);
  };

  const audioProgress = audioDuration > 0 ? Math.round((elapsedSeconds / audioDuration) * 100) : 0;

  const selectAdjacentProof = (currentIndex: number, direction: -1 | 1) => {
    const nextIndex = (currentIndex + direction + normalizedProofs.length) % normalizedProofs.length;
    setSelectedProofId(normalizedProofs[nextIndex]?.id ?? "");
  };

  return (
    <section className="employee-proof-section">
      <div className="employee-proof-section__heading"><div><h4>Подтверждение</h4><p>Материалы, на которых основано событие</p></div><span>{normalizedProofs.length}</span></div>
      <div className="employee-proof-tabs" role="tablist" aria-label="Подтверждающие материалы">
        {normalizedProofs.map((proof, index) => (
          <button
            id={`${proofPanelId}-tab-${index}`}
            key={proof.id}
            role="tab"
            aria-controls={`${proofPanelId}-panel`}
            aria-selected={selectedProof?.id === proof.id}
            tabIndex={selectedProof?.id === proof.id ? 0 : -1}
            className={selectedProof?.id === proof.id ? "employee-proof-tab--active" : ""}
            onClick={() => setSelectedProofId(proof.id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                event.preventDefault();
                selectAdjacentProof(index, -1);
              }
              if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                event.preventDefault();
                selectAdjacentProof(index, 1);
              }
            }}
          >
            {proof.kind === "audio" ? <FileAudio size={14} /> : proof.kind === "image" ? <ImageIcon size={14} /> : <Database size={14} />}
            <span><strong>{typesetRussian(proof.label)}</strong><small>{typesetRussian(proof.meta)}</small></span>
          </button>
        ))}
      </div>
      {selectedProof && (
        <div id={`${proofPanelId}-panel`} className={`employee-proof-viewer employee-proof-viewer--${selectedProof.kind}`} role="tabpanel" aria-labelledby={`${proofPanelId}-tab-${normalizedProofs.findIndex((proof) => proof.id === selectedProof.id)}`}>
          <div className="employee-proof-viewer__visual">
            {selectedProof.kind === "audio" && !selectedProof.assetUrl ? (
              <><FileAudio size={22} /><span>Звук не хранится — только расшифровка</span></>
            ) : selectedProof.kind === "audio" ? (
              <>
                <button className="employee-audio-player__button" onClick={toggleAudio} aria-label={isPlaying ? "Поставить аудиофрагмент на паузу" : "Прослушать аудиофрагмент"}>
                  {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                </button>
                <span className="employee-proof-wave" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i className={index < Math.round((audioProgress / 100) * 18) ? "employee-proof-wave__active" : ""} key={index} />)}</span>
              </>
            ) : selectedProof.kind === "image" ? <><img src={selectedProof.assetUrl ?? "/cameras/mock-checkout-v1.png"} alt={typesetRussian(`Кадр подтверждения: ${selectedProof.content}`)} /><span className="employee-proof-viewer__image-label"><Camera size={14} />Кадр камеры</span></> : <><Database size={22} /><span>Связанные данные</span></>}
          </div>
          {selectedProof.kind === "data" ? (
            <dl className="employee-proof-data">
              <div><dt>Источники</dt><dd>{typesetRussian(context?.sourceLabel ?? selectedProof.meta)}</dd></div>
              {context?.visitLabel && <div><dt>Связанный визит</dt><dd>{typesetRussian(context.visitLabel)}</dd></div>}
              {context?.receiptLabel && <div><dt>Касса</dt><dd>{typesetRussian(context.receiptLabel)}</dd></div>}
              <div className="employee-proof-data__result"><dt>Результат сопоставления</dt><dd>{typesetRussian(selectedProof.content)}</dd></div>
            </dl>
          ) : (
            <div className="employee-proof-viewer__copy">
              <span>{typesetRussian(selectedProof.meta)}</span>
              <strong>{typesetRussian(selectedProof.content)}</strong>
              {selectedProof.kind === "audio" && selectedProof.assetUrl && <div className="employee-audio-player__timeline"><span><i style={{ width: `${audioProgress}%` }} /></span><time>{formatPlaybackTime(elapsedSeconds)} / {formatPlaybackTime(audioDuration)}</time></div>}
              {selectedProof.kind === "audio" && quote && <blockquote>{typesetRussian(quote)}</blockquote>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function durationToSeconds(value: string | null | undefined) {
  if (!value) return 0;
  const match = value.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatPlaybackTime(value: number) {
  const minutes = Math.floor(value / 60).toString().padStart(2, "0");
  const seconds = Math.floor(value % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function guestHistogramTimeLabel(index: number) {
  const startHour = 10 + index;
  const endHour = startHour + 1;
  return `${String(startHour).padStart(2, "0")}:00–${String(endHour).padStart(2, "0")}:00`;
}

function compactChartEdgeClass(index: number, total: number) {
  if (index < 4) return "chart-hit--start";
  if (index > total - 5) return "chart-hit--end";
  return "";
}

function GuestHistogram({ values }: { values: number[] }) {
  const safeValues = values.length > 0 ? values : [0];
  const maximum = Math.max(...safeValues, 1);

  return (
    <div className="guest-histogram" role="group" aria-label="Распределение гостей по часам">
      <div className="pulse-bars">
        {safeValues.map((value, index) => {
          const label = guestHistogramTimeLabel(index);
          return (
            <span
              className={`pulse-bar-hit chart-hit ${compactChartEdgeClass(index, safeValues.length)}`}
              key={label}
              role="img"
              tabIndex={0}
              aria-label={`${label}: ${value} гостей`}
            >
              <i style={{ height: `${Math.max(14, Math.round((value / maximum) * 100))}%` }} aria-hidden="true" />
              <ChartTooltip title={label} rows={[{ label: "Гости", value: `${value}` }]} />
            </span>
          );
        })}
      </div>
      <div className="guest-histogram__axis"><span>10:00</span><span>22:00</span></div>
    </div>
  );
}

function ServiceTimeTrack({
  currentLabel,
  currentSeconds,
  targetLabel,
  targetSeconds,
  scaleMin,
  scaleMax,
}: {
  currentLabel: string;
  currentSeconds: number;
  targetLabel: string | null;
  targetSeconds: number;
  scaleMin: number;
  scaleMax: number;
}) {
  const scaleRange = Math.max(scaleMax - scaleMin, 1);
  const currentValue = currentSeconds - scaleMin;
  const targetValue = targetSeconds - scaleMin;
  const currentPercent = Math.max(0, Math.min(100, Math.round((currentValue / scaleRange) * 100)));
  const targetPercent = Math.max(0, Math.min(100, Math.round((targetValue / scaleRange) * 100)));
  const deltaSeconds = currentSeconds - targetSeconds;
  const deltaLabel = `${deltaSeconds >= 0 ? "+" : "−"}${Math.abs(deltaSeconds)} сек`;

  return (
    <div className="service-bullet__track" role="group" aria-label={targetLabel ? `Текущее время ${currentLabel}, цель ${targetLabel}` : `Текущее время ${currentLabel}`}>
      <MetricTrack
        value={currentValue}
        max={scaleRange}
        target={targetLabel ? targetValue : undefined}
        label={targetLabel ? `Сейчас ${currentLabel}, цель ${targetLabel}` : `Сейчас ${currentLabel}`}
      />
      {targetLabel && <span
        className="service-bullet__hit chart-hit"
        style={{ left: `${targetPercent}%` }}
        role="img"
        tabIndex={0}
        aria-label={`Целевое время ${targetLabel}`}
      >
        <i aria-hidden="true" />
        <ChartTooltip title="Целевое время" rows={[{ label: "Цель", value: targetLabel }]} />
      </span>}
      <span
        className="service-bullet__hit chart-hit"
        style={{ left: `${currentPercent}%` }}
        role="img"
        tabIndex={0}
        aria-label={`Текущее время ${currentLabel}, отклонение ${deltaLabel}`}
      >
        <i aria-hidden="true" />
        <ChartTooltip title="Текущее время" rows={[{ label: "Среднее", value: currentLabel }, { label: "Отклонение", value: deltaLabel }]} />
      </span>
    </div>
  );
}

function ServiceSparkline({ values }: { values: number[] }) {
  const safeValues = values.length > 1 ? values : [0, 0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = Math.max(max - min, 1);
  const points = safeValues.map((value, index) => {
    const x = 3 + (index / (safeValues.length - 1)) * 154;
    const y = 39 - ((value - min) / range) * 34;
    return `${x},${y}`;
  }).join(" ");
  const lastPoint = points.split(" ").at(-1)?.split(",").map(Number) ?? [157, 39];

  return (
    <svg className="service-sparkline" viewBox="0 0 160 44" preserveAspectRatio="none" aria-hidden="true">
      <line className="service-sparkline__baseline" x1="3" y1="39" x2="157" y2="39" />
      <polyline className="service-sparkline__line" points={points} />
      <circle className="service-sparkline__point" cx={lastPoint[0]} cy={lastPoint[1]} r="3" />
    </svg>
  );
}

function DialogueOutcomeChart({ offered, missed, pending }: { offered: number; missed: number; pending: number }) {
  const total = offered + missed + pending;
  const items = [
    { key: "total", value: total, label: "Всего диалогов" },
    { key: "offered", value: offered, label: "с чеком" },
    { key: "missed", value: missed, label: "без чека" },
    { key: "pending", value: pending, label: "не оценено" },
  ];
  const maximum = Math.max(...items.map((item) => item.value), 1);

  return (
    <div
      className="dialogue-outcomes"
      role="img"
      aria-label={`Из ${total} диалогов: ${offered} с упоминанием чека, ${missed} без упоминания, ${pending} не оценено`}
    >
      {items.map((item) => (
        <span className={`dialogue-outcome dialogue-outcome--${item.key}`} key={item.key} aria-hidden="true">
          <span className="dialogue-outcome__plot">
            <i style={{ height: `${Math.max(8, Math.round((item.value / maximum) * 32))}px` }} />
            <strong>{item.value}</strong>
          </span>
          <small>{typesetRussian(item.label)}</small>
        </span>
      ))}
    </div>
  );
}

type TrackTone = "blue" | "cold" | "warning";

function MetricTrack({
  value,
  max = 100,
  target,
  tone = "blue",
  label,
  className = "",
}: {
  value: number;
  max?: number;
  target?: number;
  tone?: TrackTone;
  label: string;
  className?: string;
}) {
  const safeMax = Math.max(max, 1);
  const valuePercent = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const targetPercent = target === undefined ? null : Math.max(0, Math.min(100, (target / safeMax) * 100));

  return (
    <span className={`metric-track metric-track--${tone} ${className}`.trim()} role="img" aria-label={label}>
      <span className="metric-track__fill" style={{ width: `${valuePercent}%` }} />
      {targetPercent !== null && <span className="metric-track__target" style={{ left: `${targetPercent}%` }} />}
    </span>
  );
}

function CriticalDeltaChart({ current, previous }: { current: number; previous: number }) {
  const boundedCurrent = Math.max(0, Math.min(100, current));
  const boundedPrevious = Math.max(0, Math.min(100, previous));
  const plotMax = Math.max(40, boundedCurrent, boundedPrevious);
  const toY = (value: number) => Math.round(30 - (value / plotMax) * 24);
  const currentY = toY(boundedCurrent);
  const previousY = toY(boundedPrevious);

  return (
    <div
      className="critical-delta"
      role="img"
      aria-label={`Чек упомянут: было ${boundedPrevious}%, стало ${boundedCurrent}%`}
    >
      <svg className="critical-delta__plot" viewBox="0 0 160 36" preserveAspectRatio="none" aria-hidden="true">
        <line className="critical-delta__baseline" x1="8" y1="30" x2="152" y2="30" />
        <line className="critical-delta__guide" x1="8" y1={previousY} x2="8" y2="30" />
        <line className="critical-delta__guide" x1="152" y1={currentY} x2="152" y2="30" />
        <path className="critical-delta__line" d={`M 8 ${previousY} L 152 ${currentY}`} />
        <circle className="critical-delta__point critical-delta__point--previous" cx="8" cy={previousY} r="3" />
        <circle className="critical-delta__point critical-delta__point--current" cx="152" cy={currentY} r="4" />
      </svg>
      <div className="critical-delta__labels">
        <span><small>Было</small><strong>{boundedPrevious}%</strong></span>
        <span><small>Стало</small><strong>{boundedCurrent}%</strong></span>
      </div>
    </div>
  );
}

function StandardsProfile({ stages }: { stages: ServiceStage[] }) {
  const summary = stages.map((stage) => `${stage.label}: ${stage.rate}%`).join(", ");
  return (
    <div className="standards-profile" role="group" aria-label={`Соблюдение обязательных этапов. ${summary}`}>
      {stages.map((stage, index) => (
        <span
          className={`standards-profile__column chart-hit ${chartEdgeClass(index, stages.length)}`}
          key={stage.id}
          role="img"
          tabIndex={0}
          aria-label={`${stage.label}: соблюдение ${stage.rate}%, ${stage.issues} отклонений`}
        >
          <i style={{ height: `${stage.rate}%` }} aria-hidden="true" />
          <ChartTooltip title={stage.label} rows={[{ label: "Соблюдение", value: `${stage.rate}%` }, { label: "Отклонения", value: `${stage.issues}` }]} />
        </span>
      ))}
    </div>
  );
}

export function App() {
  const initialRoute = useMemo(() => readAppRoute(), []);
  const [authVisible, setAuthVisible] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.location.pathname === "/login";
  });
  const [shell, setShell] = useState<ShellSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const handleLoadError = (error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.error(error);
    if (error instanceof DataSourceError && (error.code === "unauthorized" || error.status === 401)) {
      if (window.location.pathname === "/login") return;   // the login screen itself: nothing to load yet
      const back = `${window.location.pathname}${window.location.search}`;
      window.location.href = back === "/" ? "/login" : `/login?next=${encodeURIComponent(back)}`;
      return;
    }
    const message = error instanceof Error ? error.message : "Не удалось загрузить данные";
    const requestId = error instanceof DataSourceError && error.requestId ? ` · запрос ${error.requestId}` : "";
    setLoadError(`${message}${requestId}`);
  };
  const [overviewSnapshot, setOverviewSnapshot] = useState<OverviewPageSnapshot | null>(null);
  const [guestServiceSnapshot, setGuestServiceSnapshot] = useState<GuestServicePageSnapshot | null>(null);
  const [teamSnapshot, setTeamSnapshot] = useState<TeamPageSnapshot | null>(null);
  const [camerasSnapshot, setCamerasSnapshot] = useState<CamerasPageSnapshot | null>(null);
  const [salesSnapshot, setSalesSnapshot] = useState<SalesPageSnapshot | null>(null);
  const [eventJournalSnapshot, setEventJournalSnapshot] = useState<EventJournalSnapshot | null>(null);
  const [accessCenterSnapshot, setAccessCenterSnapshot] = useState<AccessCenterSnapshot | null>(null);
  const [activeSection, setActiveSection] = useState<NavigationId>(initialRoute.section);
  const [guestServiceView, setGuestServiceView] = useState<GuestServiceViewId>(initialRoute.guestView);
  const [profileView, setProfileView] = useState<ProfileViewId>(initialRoute.profileView);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsDateRange>(initialRoute.analyticsPeriod);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [evidenceContext, setEvidenceContext] = useState<EvidenceContext | null>(initialRoute.evidenceContext);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(initialRoute.employeeId);
  const [journalInitialEventId, setJournalInitialEventId] = useState<string | null>(initialRoute.drawer === "journal" ? initialRoute.eventId ?? "" : null);
  const [scopeMenu, setScopeMenu] = useState<ScopeMenu | null>(null);
  const analyticsQuery = useMemo<AnalyticsQuery>(() => ({
    organizationId: demoScopeProjects[0].id,
    locationIds: [demoScopeLocations[0].id],
    dateFrom: analyticsPeriod.start,
    dateTo: analyticsPeriod.end,
    timezone: "Europe/Moscow",
  }), [analyticsPeriod.end, analyticsPeriod.start]);

  useEffect(() => {
    writeAppRoute(initialRoute, "replace");
  }, [initialRoute]);

  useEffect(() => {
    const telegram = initializeTelegramShell();
    if (telegram.colorScheme) setTheme(telegram.colorScheme);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void dataSource.getShell(analyticsQuery, { signal: controller.signal }).then(setShell).catch((error: unknown) => {
      handleLoadError(error);
    });
    const timer = window.setInterval(() => {
      void dataSource.getShell(analyticsQuery, { signal: controller.signal }).then(setShell).catch(() => undefined);
    }, 120_000);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [analyticsQuery]);

  useEffect(() => {
    const restoreRoute = () => {
      const route = readAppRoute();
      setActiveSection(route.section);
      setGuestServiceView(route.guestView);
      setProfileView(route.profileView);
      setAnalyticsPeriod(route.analyticsPeriod);
      setEvidenceContext(route.evidenceContext);
      setSelectedEmployeeId(route.employeeId);
      setJournalInitialEventId(route.drawer === "journal" ? route.eventId ?? "" : null);
      setMobileMenuOpen(false);
      setMobileMoreOpen(false);
      setCalendarOpen(false);
      setScopeMenu(null);
    };
    window.addEventListener("popstate", restoreRoute);
    return () => window.removeEventListener("popstate", restoreRoute);
  }, []);

  useEffect(() => {
    if (!mobileMoreOpen) return undefined;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMoreOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMoreOpen]);

  useEffect(() => {
    if (activeSection !== "overview") return undefined;
    const controller = new AbortController();
    void dataSource.getOverview(analyticsQuery, { signal: controller.signal }).then(setOverviewSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery]);

  useEffect(() => {
    if (activeSection !== "guests" && !evidenceContext) return undefined;
    const controller = new AbortController();
    void dataSource.getGuestService(analyticsQuery, { signal: controller.signal }).then(setGuestServiceSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery, evidenceContext]);

  useEffect(() => {
    if (!["team", "performance", "sales"].includes(activeSection) && !selectedEmployeeId) return undefined;
    const controller = new AbortController();
    void dataSource.getTeam(analyticsQuery, { signal: controller.signal }).then(setTeamSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery, selectedEmployeeId]);

  useEffect(() => {
    if (activeSection !== "cameras") return undefined;
    const controller = new AbortController();
    void dataSource.getCameras(analyticsQuery, { signal: controller.signal }).then(setCamerasSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery]);

  useEffect(() => {
    if (activeSection !== "sales") return undefined;
    const controller = new AbortController();
    void dataSource.getSales(analyticsQuery, { signal: controller.signal }).then(setSalesSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery]);

  useEffect(() => {
    if (activeSection !== "profile") return undefined;
    const controller = new AbortController();
    void dataSource.getAccessCenter(analyticsQuery, { signal: controller.signal }).then(setAccessCenterSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [activeSection, analyticsQuery]);

  useEffect(() => {
    if (journalInitialEventId === null) return undefined;
    const controller = new AbortController();
    void dataSource.getEventJournal(analyticsQuery, { signal: controller.signal }).then(setEventJournalSnapshot).catch((error: unknown) => {
      handleLoadError(error);
    });
    return () => controller.abort();
  }, [analyticsQuery, journalInitialEventId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(".main-content")?.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeSection]);

  const selectedEmployee = teamSnapshot?.teamShifts.employees.find((employee) => employee.id === selectedEmployeeId) ?? null;

  function navigateRoute(overrides: Partial<AppRouteState>, mode: "push" | "replace" = "push") {
    const drawer: RouteDrawer = selectedEmployeeId ? "employee" : journalInitialEventId !== null ? "journal" : evidenceContext ? "evidence" : null;
    writeAppRoute({
      section: activeSection,
      guestView: guestServiceView,
      profileView,
      analyticsPeriod,
      drawer,
      employeeId: selectedEmployeeId,
      eventId: journalInitialEventId,
      evidenceContext,
      ...overrides,
    }, mode);
  }

  function selectSection(id: NavigationId) {
    setActiveSection(id);
    setMobileMenuOpen(false);
    setMobileMoreOpen(false);
    setEvidenceContext(null);
    setSelectedEmployeeId(null);
    setJournalInitialEventId(null);
    setCalendarOpen(false);
    setScopeMenu(null);
    navigateRoute({ section: id, drawer: null, employeeId: null, eventId: null, evidenceContext: null });
  }

  function selectGuestServiceView(view: GuestServiceViewId) {
    setGuestServiceView(view);
    navigateRoute({ section: "guests", guestView: view });
  }

  function selectProfileView(view: ProfileViewId) {
    setProfileView(view);
    navigateRoute({ section: "profile", profileView: view });
  }

  function selectAnalyticsPeriod(period: AnalyticsDateRange) {
    setAnalyticsPeriod(period);
    navigateRoute({ analyticsPeriod: period }, "replace");
  }

  function closeDrawer() {
    setEvidenceContext(null);
    setSelectedEmployeeId(null);
    setJournalInitialEventId(null);
    navigateRoute({ drawer: null, employeeId: null, eventId: null, evidenceContext: null });
  }

  function openEmployee(employeeId: string) {
    setEvidenceContext(null);
    setJournalInitialEventId(null);
    setSelectedEmployeeId(employeeId);
    navigateRoute({ drawer: "employee", employeeId, eventId: null, evidenceContext: null });
  }

  function openEvidence(stageId: string, title: string) {
    setSelectedEmployeeId(null);
    setJournalInitialEventId(null);
    setEvidenceContext({ stageId, title });
    navigateRoute({ drawer: "evidence", employeeId: null, eventId: null, evidenceContext: { stageId, title } });
  }

  function openEventJournal(eventId?: string) {
    setEvidenceContext(null);
    setSelectedEmployeeId(null);
    setMobileMenuOpen(false);
    setMobileMoreOpen(false);
    setJournalInitialEventId(eventId ?? "");
    navigateRoute({ drawer: "journal", employeeId: null, eventId: eventId ?? "", evidenceContext: null });
  }

  function completeDemoAuthentication() {
    // NORYX: the server has set the session cookie; open the page the user was going to (inside the app only),
    // with a full load so every request goes out with the new session
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    if (next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login")) {
      window.location.replace(next);
      return;
    }
    const params = new URLSearchParams();
    params.set("section", "overview");
    params.set("organization", demoScopeProjects[0].id);
    params.set("location", demoScopeLocations[0].id);
    window.location.replace(`/?${params.toString()}`);
  }

  if (authVisible) return <AuthScreen onAuthenticated={completeDemoAuthentication} />;

  return (
    <div className={`app-shell ${sidebarCollapsed ? "app-shell--collapsed" : ""}`}>
      <aside className={`sidebar ${mobileMenuOpen ? "sidebar--mobile-open" : ""}`}>
        <div className="sidebar__brand">
          <img className="sidebar__logo sidebar__logo--dark" src="/brand/vedenix-white.svg" alt="VEDENIX" />
          <img className="sidebar__logo sidebar__logo--light" src="/brand/vedenix-black.svg" alt="VEDENIX" />
          <img className="sidebar__logo-mini sidebar__logo-mini--dark" src="/brand/vedenix-mark-white.svg" alt="VEDENIX" />
          <img className="sidebar__logo-mini sidebar__logo-mini--light" src="/brand/vedenix-mark-black.svg" alt="VEDENIX" />
          <IconButton
            className="sidebar__collapse"
            onClick={() => setSidebarCollapsed((value) => !value)}
            title={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
            aria-label={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </IconButton>
          <IconButton className="sidebar__mobile-close" onClick={() => setMobileMenuOpen(false)} aria-label="Закрыть меню">
            <X size={20} />
          </IconButton>
        </div>

        <div className="sidebar__scope" aria-label="Текущий рабочий контекст">
          <button
            className={`scope-switcher scope-switcher--project ${scopeMenu === "project" ? "scope-switcher--open" : ""}`}
            title={sidebarCollapsed ? shell?.scope.organizationName : undefined}
            onClick={() => setScopeMenu((value) => value === "project" ? null : "project")}
            aria-haspopup="menu"
            aria-expanded={scopeMenu === "project"}
          >
            <Building2 className="scope-switcher__icon" size={14} strokeWidth={2} aria-hidden="true" />
            <span className="scope-switcher__copy">
              <small>Проект</small>
              <strong>{typesetRussian(shell?.scope.organizationName ?? "Чайная история")}</strong>
            </span>
            <ChevronDown className="scope-switcher__chevron" size={14} aria-hidden="true" />
          </button>
          {scopeMenu === "project" && (
            <div className="scope-menu scope-menu--project" role="menu" aria-label="Выбор проекта">
              <div className="scope-menu__heading">Доступные проекты</div>
              {demoScopeProjects.map((project) => (
                <button
                  key={project.id}
                  className="scope-menu__option scope-menu__option--selected"
                  role="menuitemradio"
                  aria-checked="true"
                  onClick={() => setScopeMenu(null)}
                >
                  <Building2 size={16} aria-hidden="true" />
                  <span><strong>{project.label}</strong><small>{project.meta}</small></span>
                  <CheckCircle2 size={15} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
          <button
            className={`scope-switcher ${scopeMenu === "location" ? "scope-switcher--open" : ""}`}
            title={sidebarCollapsed ? shell?.scope.locationName : undefined}
            onClick={() => setScopeMenu((value) => value === "location" ? null : "location")}
            aria-haspopup="menu"
            aria-expanded={scopeMenu === "location"}
          >
            <MapPin className="scope-switcher__icon" size={14} strokeWidth={2} />
            <span className="scope-switcher__copy">
              <small>Точка</small>
              <strong>{typesetRussian(shell?.scope.locationName ?? "Северный · Комарова")}</strong>
            </span>
            <ChevronDown className="scope-switcher__chevron" size={14} aria-hidden="true" />
          </button>
          {scopeMenu === "location" && (
            <div className="scope-menu scope-menu--location" role="menu" aria-label="Выбор точки">
              <div className="scope-menu__heading">Точки проекта</div>
              {demoScopeLocations.map((location) => (
                <button
                  key={location.id}
                  className={`scope-menu__option ${location.available ? "scope-menu__option--selected" : ""}`}
                  role="menuitemradio"
                  aria-checked={location.available}
                  disabled={!location.available}
                  onClick={() => setScopeMenu(null)}
                >
                  <MapPin size={16} aria-hidden="true" />
                  <span><strong>{location.label}</strong><small>{location.meta}</small></span>
                  {location.available && <CheckCircle2 size={15} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sidebar__section-label">Разделы</div>

        <nav className="sidebar__nav" aria-label="Основная навигация">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${activeSection === id ? "nav-item--active" : ""}`}
              onClick={() => selectSection(id)}
              aria-current={activeSection === id ? "page" : undefined}
              title={sidebarCollapsed ? label : undefined}
            >
              <Icon size={18} strokeWidth={2} />
              <span>{typesetRussian(label)}</span>
            </button>
          ))}
        </nav>

        <nav className="sidebar__nav sidebar__nav--tools" aria-label="Инструменты">
          <button
            className={`nav-item nav-item--tool ${journalInitialEventId !== null ? "nav-item--active" : ""}`}
            onClick={() => openEventJournal()}
            aria-expanded={journalInitialEventId !== null}
            title={sidebarCollapsed ? "Журнал событий" : undefined}
          >
            <ListFilter size={18} strokeWidth={2} />
            <span>Журнал событий</span>
          </button>
          <button
            className={`nav-item nav-item--tool ${activeSection === "performance" ? "nav-item--active" : ""}`}
            onClick={() => selectSection("performance")}
            aria-current={activeSection === "performance" ? "page" : undefined}
            title={sidebarCollapsed ? "Эффективность сотрудников" : undefined}
          >
            <Gauge size={18} strokeWidth={2} />
            <span>Эффективность</span>
          </button>
        </nav>

        <div className="sidebar__bottom">
          <button className={`sidebar__account ${activeSection === "profile" ? "sidebar__account--active" : ""}`} onClick={() => selectSection("profile")} aria-label="Открыть профиль и настройки" aria-current={activeSection === "profile" ? "page" : undefined}>
            <span className="sidebar__avatar">В</span>
            <span className="sidebar__account-copy"><strong>Профиль</strong><small>{shell?.scope.organizationName ?? ""}</small></span>
            <ChevronRight className="sidebar__account-chevron" size={14} />
          </button>
        </div>
      </aside>

      {scopeMenu && <button className="scope-menu__scrim" onClick={() => setScopeMenu(null)} aria-label="Закрыть выбор рабочего контекста" />}

      {mobileMenuOpen && <button className="scrim" onClick={() => setMobileMenuOpen(false)} aria-label="Закрыть меню" />}

      <header className="topbar">
        <div className="topbar__start">
          <IconButton className="topbar__menu" onClick={() => setMobileMenuOpen(true)} aria-label="Открыть меню">
            <Menu size={18} />
          </IconButton>
          <img className="topbar__mobile-brand topbar__mobile-brand--dark" src="/brand/vedenix-mark-white.svg" alt="" aria-hidden="true" />
          <img className="topbar__mobile-brand topbar__mobile-brand--light" src="/brand/vedenix-mark-black.svg" alt="" aria-hidden="true" />
          <div className="topbar__status">
            {shell?.alerts?.length ? <AlertTriangle className="topbar__status-icon topbar__status-icon--alert" size={14} strokeWidth={2} aria-hidden="true" /> : <CheckCircle2 className="topbar__status-icon" size={14} strokeWidth={2} aria-hidden="true" />}
            <strong>{typesetRussian(shell?.scope.locationName ?? "Северный · Комарова")}</strong>
          </div>
        </div>
        <div className="topbar__actions">
          {activeSection !== "profile" && <div className="global-calendar">
            <button className={`period-button ${calendarOpen ? "period-button--active" : ""}`} onClick={() => setCalendarOpen((value) => !value)} aria-label={`Выбрать дату или период. Сейчас: ${formatAnalyticsPeriod(analyticsPeriod)}`} aria-expanded={calendarOpen}><CalendarDays size={14} /><span>{typesetRussian(formatAnalyticsPeriod(analyticsPeriod))}</span><ChevronDown size={14} /></button>
            {calendarOpen && <CalendarPopover value={analyticsPeriod} onChange={selectAnalyticsPeriod} onClose={() => setCalendarOpen(false)} />}
          </div>}
          <IconButton onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Сменить тему">
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
        </div>
      </header>

      <main className={`main-content main-content--${activeSection}`}>
        {shell?.freshnessLabel && (
          <p className="source-freshness">{typesetRussian(shell.freshnessLabel)}</p>
        )}
        {(shell?.alerts ?? []).map((alert) => (
          <div className="source-alert" role="alert" key={alert.id}>
            <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
            <span><strong>{typesetRussian(`${alert.title} с ${alert.sinceLabel}`)}</strong> {typesetRussian(alert.detail)}</span>
          </div>
        ))}
        {loadError && (
          <div className="loading-panel" role="alert">
            {typesetRussian(`Данные не загрузились: ${loadError}`)}{" "}
            <Button variant="text" onClick={() => window.location.reload()}>Обновить</Button>
          </div>
        )}
        {activeSection === "overview" && <Overview snapshot={overviewSnapshot} onOpenEvidence={openEvidence} onOpenJournal={openEventJournal} />}
        {activeSection === "guests" && <GuestService snapshot={guestServiceSnapshot} activeView={guestServiceView} onViewChange={selectGuestServiceView} onOpenEvidence={openEvidence} />}
        {activeSection === "team" && <TeamShifts snapshot={teamSnapshot} onOpenEmployee={openEmployee} onOpenJournal={openEventJournal} />}
        {activeSection === "performance" && <EmployeePerformancePage snapshot={teamSnapshot} onOpenEmployee={openEmployee} />}
        {activeSection === "cameras" && <Cameras snapshot={camerasSnapshot} />}
        {activeSection === "sales" && <Sales snapshot={salesSnapshot} periodId={periodToSalesId(analyticsPeriod)} onOpenEmployee={openEmployee} />}
        {activeSection === "profile" && (accessCenterSnapshot ? <ProfilePage snapshot={accessCenterSnapshot} theme={theme} activeTab={profileView} onTabChange={selectProfileView} onThemeChange={setTheme} /> : <div className="loading-panel">Загружаем профиль…</div>)}
      </main>

      <nav className="mobile-bottom-nav" aria-label="Основная навигация">
        <div className="mobile-bottom-nav__rail">
          {[
            { id: "overview" as const, label: "Обзор", icon: Aperture },
            { id: "guests" as const, label: "Гости", icon: MessageSquareText },
            { id: "team" as const, label: "Команда", icon: UsersRound },
            { id: "sales" as const, label: "Продажи", icon: CircleDollarSign },
            { id: "journal" as const, label: "События", icon: ListFilter },
          ].map(({ id, label, icon: Icon }) => {
            const active = id === "journal" ? journalInitialEventId !== null : activeSection === id && journalInitialEventId === null;
            return (
              <button
                key={id}
                className={active ? "mobile-bottom-nav__item mobile-bottom-nav__item--active" : "mobile-bottom-nav__item"}
                onClick={() => id === "journal" ? openEventJournal() : selectSection(id)}
                aria-label={label}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={19} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <button
          className={(mobileMoreOpen || ["cameras", "performance", "profile"].includes(activeSection)) ? "mobile-bottom-nav__more mobile-bottom-nav__more--active" : "mobile-bottom-nav__more"}
          onClick={() => setMobileMoreOpen(true)}
          aria-label="Открыть остальные разделы"
          aria-expanded={mobileMoreOpen}
          aria-controls="mobile-more-sheet"
        >
          <Ellipsis size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </nav>

      {mobileMoreOpen && (
        <div className="mobile-more" role="presentation">
          <button className="mobile-more__scrim" onClick={() => setMobileMoreOpen(false)} aria-label="Закрыть меню" />
          <section id="mobile-more-sheet" className="mobile-more__sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-more-title">
            <header className="mobile-more__header">
              <div>
                <span>Навигация</span>
                <h2 id="mobile-more-title">Ещё</h2>
              </div>
              <IconButton onClick={() => setMobileMoreOpen(false)} aria-label="Закрыть меню"><X size={20} /></IconButton>
            </header>

            <div className="mobile-more__context" aria-label="Текущий рабочий контекст">
              <span>Проект</span>
              <strong>{typesetRussian(shell?.scope.organizationName ?? "Чайная история")}</strong>
              <small>{typesetRussian(shell?.scope.locationName ?? "Северный · Комарова")}</small>
            </div>

            <div className="mobile-more__links">
              {[
                { id: "cameras" as const, label: "Камеры", description: "Live и просмотр точек", icon: Camera },
                { id: "performance" as const, label: "Эффективность", description: "Рейтинг и отчёты сотрудников", icon: Gauge },
                { id: "profile" as const, label: "Профиль", description: "Аккаунт, доступы и приложение", icon: UserRound },
              ].map(({ id, label, description, icon: Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    className={active ? "mobile-more__link mobile-more__link--active" : "mobile-more__link"}
                    onClick={() => selectSection(id)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    <span><strong>{label}</strong><small>{description}</small></span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {guestServiceSnapshot && evidenceContext && (
        <ServiceEvidenceDrawer
          snapshot={guestServiceSnapshot}
          context={evidenceContext}
          onClose={closeDrawer}
        />
      )}
      {selectedEmployee && <EmployeeProfileDrawer employee={selectedEmployee} onClose={closeDrawer} />}
      {eventJournalSnapshot && journalInitialEventId !== null && (
        <EventJournalDrawer snapshot={eventJournalSnapshot} initialEventId={journalInitialEventId} onEventChange={(eventId) => navigateRoute({ drawer: "journal", eventId })} onClose={closeDrawer} />
      )}
    </div>
  );
}

function Overview({
  snapshot,
  onOpenEvidence,
  onOpenJournal,
}: {
  snapshot: OverviewPageSnapshot | null;
  onOpenEvidence: (stageId: string, title: string) => void;
  onOpenJournal: (eventId?: string) => void;
}) {
  if (!snapshot) {
    return <div className="loading-panel">Загружаем обзор…</div>;
  }

  const checkOfferRate = snapshot.service.analyzed ? Math.round((snapshot.service.checkOffered / snapshot.service.analyzed) * 100) : null;
  const guests = snapshot.pulse.find((metric) => metric.id === "guests") ?? snapshot.pulse[0];
  const serviceTime = snapshot.pulse.find((metric) => metric.id === "service") ?? snapshot.pulse[1];
  const serviceTarget = serviceTime.targetValue ?? null;
  const serviceCurrentSeconds = durationToSeconds(serviceTime.value);
  const serviceTargetSeconds = durationToSeconds(serviceTarget ?? serviceTime.value);
  const serviceScaleMin = Math.min(150, Math.floor((Math.min(serviceCurrentSeconds, serviceTargetSeconds) * 0.8) / 30) * 30);
  const serviceScaleMax = Math.max(300, Math.ceil((Math.max(serviceCurrentSeconds, serviceTargetSeconds) * 1.2) / 30) * 30);
  const receiptSignal = snapshot.attention[0];
  const speedSignal = snapshot.attention[1];
  const receiptRate = checkOfferRate ?? 0;   // NORYX: the same "mentioned" share as the headline, not the missed share
  const receiptDelta = Number(receiptSignal.comparison.replace("−", "-").match(/[+-]?\d+/)?.[0] ?? 0);
  const previousReceiptRate = Math.max(0, Math.min(100, receiptRate - receiptDelta));
  const standardsPreviousRate = Math.round(
    snapshot.serviceQuality.stages.reduce((sum, stage) => sum + stage.previousRate, 0)
      / Math.max(snapshot.serviceQuality.stages.length, 1),
  );
  const standardsDelta = snapshot.serviceQuality.requiredRate - (snapshot.serviceQuality.previousRequiredRate ?? standardsPreviousRate);

  return (
    <div className="page overview-page overview-page--wireframe">
      <header className="overview-header">
        <div className="overview-header__title">
          <span className="overview-header__context">Операционный обзор</span>
          <h1>{typesetRussian("Обзор точки")}</h1>
        </div>
      </header>

      <section className="decision-grid" aria-label="Главное за сегодня">
        <article className="service-focus">
          <div className="service-focus__header">
            <span>{typesetRussian("Качество сервиса")}</span>
          </div>

          <div className="service-focus__stage">
            <div className="service-focus__score">
              <strong className="vdx-kpi-pixel" style={checkOfferRate === null ? { fontFamily: "inherit", letterSpacing: 0 } : undefined}>{na(checkOfferRate, "%")}</strong>
              <span>{typesetRussian("разговоров с упоминанием чека")}</span>
            </div>
            <div className="service-focus__diagnostic">
              <span className="service-focus__status"><AlertTriangle size={14} />{typesetRussian(receiptSignal.comparison)}</span>
              <h2>{typesetRussian(snapshot.service.analyzed ? `В ${snapshot.service.checkMissed} из ${snapshot.service.analyzed} разговоров чек не упомянули` : snapshot.service.coverageLabel)}</h2>
              <div className="dialogue-matrix-wrap">
                <DialogueOutcomeChart
                  offered={snapshot.service.checkOffered}
                  missed={snapshot.service.checkMissed}
                  pending={snapshot.service.pending}
                />
              </div>
            </div>
          </div>

          <div className="service-focus__footer" aria-label="Распределение проанализированных диалогов">
            <Button variant="text" className="service-focus__action" onClick={() => onOpenEvidence("receipt", "Упоминание чека")}>{typesetRussian("Посмотреть подтверждения")} <ChevronRight size={14} /></Button>
          </div>
        </article>

        <aside className="attention-panel">
          <div className="attention-list">
            <article className="attention-card attention-card--receipt" key={receiptSignal.id}>
              <div className="attention-card__copy">
                <span className={`signal-label signal-label--${receiptSignal.severity}`}><AlertTriangle size={12} strokeWidth={2} />{typesetRussian(severityLabel[receiptSignal.severity])}</span>
                <h3>{typesetRussian(snapshot.service.analyzed ? `${snapshot.service.checkMissed} из ${snapshot.service.analyzed} разговоров без упоминания чека` : receiptSignal.title)}</h3>
                <Button variant="text" onClick={() => onOpenEvidence("receipt", "Упоминание чека")}>{typesetRussian("Открыть подтверждения")} <ChevronRight size={14} /></Button>
              </div>
              <div className="attention-card__visual">
                <CriticalDeltaChart current={receiptRate} previous={previousReceiptRate} />
              </div>
            </article>

            <article className="attention-card attention-card--speed" key={speedSignal.id}>
              <div className="attention-card__copy">
                <span className={`signal-label signal-label--${speedSignal.severity}`}><Clock3 size={12} strokeWidth={2} />{typesetRussian(severityLabel[speedSignal.severity])}</span>
                <h3>{typesetRussian(speedSignal.title)}</h3>
                <Button variant="text" onClick={() => onOpenJournal("event-service-long")}>{typesetRussian("Посмотреть событие")} <ChevronRight size={14} /></Button>
              </div>
              <div className="attention-card__visual">
                <div className="attention-card__metric"><strong>{speedSignal.metric}</strong><small>{typesetRussian(speedSignal.comparison)}</small></div>
                <ServiceSparkline values={(serviceTime.series ?? []).slice(-8)} />
              </div>
            </article>
          </div>
        </aside>
      </section>

      <section className="mobile-overview-kpis" aria-label="Ключевые показатели">
        <article className="mobile-overview-kpi">
          <h2>Гости</h2>
          <div className="mobile-overview-kpi__metric">
            <strong>{guests.value}</strong>
            <span>{typesetRussian(guests.trendLabel)}</span>
          </div>
          <GuestHistogram values={(guests.series ?? []).slice(-8)} />
        </article>

        <article className="mobile-overview-kpi">
          <h2>{typesetRussian("Обслуживание")}</h2>
          <div className="mobile-overview-kpi__metric">
            <strong>{serviceTime.value}</strong>
            <span>{typesetRussian(serviceTime.trendLabel)}</span>
          </div>
          <ServiceSparkline values={(serviceTime.series ?? []).slice(-8)} />
        </article>

        <article className="mobile-overview-kpi mobile-overview-kpi--wide">
          <h2>{typesetRussian("Соблюдение стандартов")}</h2>
          <div className="mobile-overview-kpi__metric">
            <strong>{snapshot.serviceQuality.totalChecks ? `${snapshot.serviceQuality.requiredRate}%` : dash}</strong>
            <span>{snapshot.serviceQuality.totalChecks ? `${standardsDelta >= 0 ? "+" : "−"}${Math.abs(standardsDelta)} п.п. к прошлому периоду` : "проверка после закрытия"}</span>
          </div>
          <StandardsProfile stages={snapshot.serviceQuality.stages} />
        </article>
      </section>

      <section className="pulse-band" aria-label="Операционный пульс">
        <article className="pulse-slice pulse-slice--guests">
          <div className="pulse-slice__heading"><span>Гости</span><small>{typesetRussian(guests.note)}</small></div>
          <div className="pulse-guests__body">
            <div><strong>{guests.value}</strong><span className={`metric-trend metric-trend--${guests.trend}`}>{typesetRussian(guests.trendLabel)}</span></div>
            <GuestHistogram values={guests.series ?? []} />
          </div>
        </article>

        <article className="pulse-slice pulse-slice--service">
          <div className="pulse-slice__heading"><span>{typesetRussian("Время обслуживания")}</span><small>{typesetRussian(serviceTime.note)}</small></div>
          <div className="pulse-service__body">
            <div><strong>{serviceTime.value}</strong><span>{typesetRussian(serviceTime.trendLabel)}</span></div>
            <div className="service-bullet" aria-label={serviceTarget ? `Целевое время ${serviceTarget}, текущее ${serviceTime.value}` : `Текущее время ${serviceTime.value}`}>
              <ServiceTimeTrack
                currentLabel={serviceTime.value}
                currentSeconds={serviceCurrentSeconds}
                targetLabel={serviceTarget}
                targetSeconds={serviceTargetSeconds}
                scaleMin={serviceScaleMin}
                scaleMax={serviceScaleMax}
              />
              {serviceTarget && <div className="service-bullet__target">{typesetRussian("Цель")} <strong>{serviceTarget}</strong></div>}
            </div>
          </div>
        </article>

        <article className="pulse-slice pulse-slice--standards">
          <div className="pulse-slice__heading"><span>{typesetRussian("Соблюдение стандартов")}</span><small>{snapshot.serviceQuality.stages.length} этапов</small></div>
          <div className="pulse-standards__body">
            <div>
              <strong>{snapshot.serviceQuality.totalChecks ? `${snapshot.serviceQuality.requiredRate}%` : dash}</strong>
              <small>{snapshot.serviceQuality.completedChecks} из {snapshot.serviceQuality.totalChecks} выполнено</small>
            </div>
            <div className="pulse-standards__visual">
              <StandardsProfile stages={snapshot.serviceQuality.stages} />
              <span>{snapshot.serviceQuality.totalChecks ? `${standardsDelta >= 0 ? "+" : "−"}${Math.abs(standardsDelta)} п.п. к прошлому периоду` : "проверка после закрытия"}</span>
            </div>
          </div>
        </article>
      </section>

      <section className="evidence-grid" aria-label="Подтверждения и состояние точки">
          <article className="events-panel">
            <div className="panel-heading">
              <div><h2>{typesetRussian("События")}</h2></div>
              <Button variant="text" size="small" className="text-action" onClick={() => onOpenJournal()}>Все события <ChevronRight size={14} /></Button>
            </div>
            <div className="events-list">
              {snapshot.recentEvents.length === 0 && <div className="loading-panel">{typesetRussian("Событий за выбранный день пока нет")}</div>}
              {snapshot.recentEvents.map((event) => {
                return (
                  <OperationalEventCard
                    key={event.id}
                    layout="inline"
                    timeLabel={event.timeLabel}
                    title={event.title}
                    detail={event.detail}
                    sourceLabel={event.sourceLabel}
                    tone={event.severity === "info" ? "positive" : "attention"}
                    onClick={() => onOpenJournal(event.id)}
                  />
                );
              })}
            </div>
          </article>

          <aside className="operations-stack">
            <section className="shift-panel">
              <div className="summary-heading">
                <h3>Смена</h3>
                <span className="status-inline"><CheckCircle2 size={14} />{typesetRussian(snapshot.shift.statusLabel)}</span>
              </div>
              <div className="shift-summary__times">
                <div><span>{typesetRussian("По графику")}</span><strong>{snapshot.shift.scheduleLabel.replace("План ", "")}</strong></div>
                <div><span>Фактически</span><strong>{snapshot.shift.firstSeenLabel.replace("На точке с ", "")}</strong></div>
              </div>
              <MetricTrack className="shift-progress" value={snapshot.shift.completionPercent} label={`Смена завершена на ${snapshot.shift.completionPercent}%`} />
              <div className="shift-meta"><span>{typesetRussian(snapshot.shift.durationLabel)}</span><span>{typesetRussian(snapshot.shift.breaksLabel)}</span></div>
            </section>

            <section className="load-panel" aria-label="Текущая нагрузка точки">
              <div className="summary-heading">
                <h3>{snapshot.scope.periodLabel === "Сегодня" ? "Нагрузка сейчас" : "Нагрузка в последний час"}</h3>
                <span className="load-status">{typesetRussian(snapshot.liveLoad.statusLabel)}</span>
              </div>
              <div className="load-summary">
                <div className="load-stat"><span>{typesetRussian("В зале")}</span><strong>{snapshot.liveLoad.occupancy}</strong><small>{ruPlural(snapshot.liveLoad.occupancy, "гость", "гостя", "гостей")}</small></div>
                <div className="load-stat"><span>{typesetRussian("За час")}</span><strong>{snapshot.liveLoad.lastHour}</strong><small>{ruPlural(snapshot.liveLoad.lastHour, "гость", "гостя", "гостей")}</small></div>
                <div className="load-level">
                  <div><span>Загрузка</span><strong>{snapshot.liveLoad.loadPercent}%</strong></div>
                  <MetricTrack value={snapshot.liveLoad.loadPercent} label={`Загрузка ${snapshot.liveLoad.loadPercent}%`} />
                </div>
              </div>
            </section>
          </aside>
      </section>
    </div>
  );
}

function trendDateLabel(index: number, total: number) {
  const isoDate = shiftIsoDate(analyticsDateLimits.end, index - total + 1);
  const date = parseIsoDate(isoDate);
  return `${date.getUTCDate()} ${monthNamesGenitive[date.getUTCMonth()]}`;
}

function chartEdgeClass(index: number, total: number) {
  if (index < 2) return "chart-hit--start";
  if (index > total - 3) return "chart-hit--end";
  return "";
}

function RateTrendChart({ values, labels }: { values: number[]; labels?: string[] }) {
  const safeValues = values.length > 1 ? values : [0, 0];
  const min = Math.min(...safeValues) - 4;
  const max = Math.max(...safeValues) + 4;
  const range = Math.max(max - min, 1);
  const coordinates = safeValues.map((value, index) => {
    const x = 8 + (index / (safeValues.length - 1)) * 304;
    const y = 72 - ((value - min) / range) * 56;
    return {
      x: Math.round(x),
      y: Math.round(y),
      value,
      label: labels?.[index] ?? trendDateLabel(index, safeValues.length),
    };
  });
  const points = coordinates.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div className="rate-trend" role="group" aria-label="Доля разговоров с упоминанием чека за семь дней">
      <div className="rate-trend__plot">
        <svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-hidden="true">
          <line className="rate-trend__grid" x1="8" y1="16" x2="312" y2="16" />
          <line className="rate-trend__grid" x1="8" y1="44" x2="312" y2="44" />
          <line className="rate-trend__grid" x1="8" y1="72" x2="312" y2="72" />
          <polyline className="rate-trend__line" points={points} />
        </svg>
        {coordinates.map((point, index) => (
          <span
            className={`trend-point-hit chart-hit ${chartEdgeClass(index, coordinates.length)}`}
            key={`${point.label}-${point.value}`}
            style={{ left: `${Math.round((point.x / 320) * 100)}%`, top: `${Math.round((point.y / 88) * 100)}%` }}
            role="img"
            tabIndex={0}
            aria-label={`${point.label}: чек упомянут в ${point.value}% диалогов`}
          >
            <i aria-hidden="true" />
            <ChartTooltip title={point.label} rows={[{ label: "Чек упомянут", value: `${point.value}%` }]} />
          </span>
        ))}
      </div>
      <div className="rate-trend__axis"><span>{labels?.[0] ?? trendDateLabel(0, safeValues.length)}</span><span>{labels?.[safeValues.length - 1] ?? trendDateLabel(safeValues.length - 1, safeValues.length)}</span></div>
    </div>
  );
}

const guestServiceViews: { id: GuestServiceViewId; label: string }[] = [
  { id: "summary", label: "Сводка" },
  { id: "flow", label: "Поток и визиты" },
  { id: "standards", label: "Стандарты обслуживания" },
];

function GuestFlowChart({ snapshot }: { snapshot: GuestServicePageSnapshot }) {
  const maxArrivals = Math.max(...snapshot.guestFlow.hourly.map((hour) => hour.arrivals), 1);
  const maxPresent = Math.max(...snapshot.guestFlow.hourly.map((hour) => hour.present), 1);
  const hourStep = 688 / Math.max(snapshot.guestFlow.hourly.length, 1);
  const coordinates = snapshot.guestFlow.hourly.map((hour, index) => {
    const x = Math.round(16 + hourStep * (index + 0.5));
    const y = 132 - Math.round((hour.present / maxPresent) * 96);
    return { ...hour, x, y };
  });
  const linePoints = coordinates.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div className="guest-flow-chart" role="group" aria-label="Почасовой поток гостей и количество гостей в зале">
      <div className="guest-flow-chart__plot">
        <svg viewBox="0 0 720 156" preserveAspectRatio="none" aria-hidden="true">
          <line className="guest-flow-chart__grid" x1="16" y1="36" x2="704" y2="36" />
          <line className="guest-flow-chart__grid" x1="16" y1="84" x2="704" y2="84" />
          <line className="guest-flow-chart__baseline" x1="16" y1="132" x2="704" y2="132" />
          {coordinates.map((hour, index) => {
            const height = Math.max(4, Math.round((hour.arrivals / maxArrivals) * 96));
            return <rect className="guest-flow-chart__bar" key={hour.label} x={hour.x - Math.min(14, Math.floor(hourStep * 0.35))} y={132 - height} width={Math.min(28, Math.floor(hourStep * 0.7))} height={height} rx="3" />;
          })}
          <polyline className="guest-flow-chart__line" points={linePoints} />
        </svg>
        {coordinates.map((point, index) => (
          <span
            className={`trend-point-hit guest-flow-chart__hit chart-hit ${chartEdgeClass(index, coordinates.length)}`}
            key={`${point.label}-${point.arrivals}-${point.present}`}
            style={{ left: `${Math.round((point.x / 720) * 100)}%`, top: `${Math.round((point.y / 156) * 100)}%` }}
            role="img"
            tabIndex={0}
            aria-label={`${point.label}: вошли ${point.arrivals}, в зале ${point.present}`}
          >
            <i aria-hidden="true" />
            <ChartTooltip title={point.label} rows={[{ label: "Вошли", value: `${point.arrivals}` }, { label: "В зале", value: `${point.present}` }]} />
          </span>
        ))}
      </div>
      <div className="guest-flow-chart__axis" style={{ gridTemplateColumns: `repeat(${Math.max(snapshot.guestFlow.hourly.length, 1)}, 1fr)` }}>{snapshot.guestFlow.hourly.map((hour) => <span key={hour.label}>{hour.label.replace(":00", "")}</span>)}</div>
    </div>
  );
}

function GuestTrendChart({ values, labels }: { values: number[]; labels?: string[] }) {
  const safeValues = values.length > 1 ? values : [0, 0];
  const min = Math.min(...safeValues) - 4;
  const max = Math.max(...safeValues) + 4;
  const range = Math.max(max - min, 1);
  const coordinates = safeValues.map((value, index) => {
    const x = 10 + (index / (safeValues.length - 1)) * 300;
    const y = 74 - ((value - min) / range) * 60;
    return {
      x: Math.round(x),
      y: Math.round(y),
      value,
      label: labels?.[index] ?? trendDateLabel(index, safeValues.length),
    };
  });
  const points = coordinates.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div className="guest-trend-chart" role="group" aria-label="Количество гостей за семь дней">
      <div className="guest-trend-chart__plot">
        <svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-hidden="true">
          <line x1="10" y1="74" x2="310" y2="74" />
          <polyline points={points} />
        </svg>
        {coordinates.map((point, index) => (
          <span
            className={`trend-point-hit chart-hit ${chartEdgeClass(index, coordinates.length)}`}
            key={`${point.label}-${point.value}`}
            style={{ left: `${Math.round((point.x / 320) * 100)}%`, top: `${Math.round((point.y / 88) * 100)}%` }}
            role="img"
            tabIndex={0}
            aria-label={`${point.label}: ${point.value} гостей`}
          >
            <i aria-hidden="true" />
            <ChartTooltip title={point.label} rows={[{ label: "Гости", value: `${point.value}` }]} />
          </span>
        ))}
      </div>
      <div className="guest-trend-chart__axis"><span>{labels?.[0] ?? trendDateLabel(0, safeValues.length)}</span><span>{labels?.[safeValues.length - 1] ?? trendDateLabel(safeValues.length - 1, safeValues.length)}</span></div>
    </div>
  );
}

// shift track: the plan is drawn from 4% to 96%, so the scale adds the same margin on both sides
function scheduleScale(label: string) {
  const match = label.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const open = Number(match[1]) * 60 + Number(match[2]);
  let close = Number(match[3]) * 60 + Number(match[4]);
  if (close <= open) close += 1440;
  const pad = ((close - open) * 0.04) / 0.92;
  return { lo: open - pad, hi: close + pad };
}

function clockOfMinutes(value: number) {
  const minutes = (((Math.round(value / 5) * 5) % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function topIssueStageOf(snapshot: GuestServicePageSnapshot) {
  const stages = snapshot.serviceQuality.stages;
  const byLabel = stages.find((stage) => stage.label === snapshot.serviceQuality.topIssueLabel);
  const byIssues = [...stages].sort((a, b) => b.issues - a.issues)[0];
  return byLabel ?? byIssues ?? { id: "all", label: snapshot.serviceQuality.topIssueLabel };
}

function GuestServiceSummaryView({ snapshot, onViewChange, onOpenEvidence }: { snapshot: GuestServicePageSnapshot; onViewChange: (view: GuestServiceViewId) => void; onOpenEvidence: (stageId: string, title: string) => void }) {
  const topIssueStage = topIssueStageOf(snapshot);
  const journeyStages = [
    { label: "Визиты", value: snapshot.guestFlow.visitors, rate: 100, note: "зафиксированы камерой" },
    { label: "Дождались контакта", value: snapshot.guestFlow.contactedVisitors, rate: snapshot.guestFlow.contactRate, note: snapshot.guestFlow.visitsWithoutContact === null ? "пока не измеряется" : `${snapshot.guestFlow.visitsWithoutContact} ушли без контакта` },
    { label: "Получили обслуживание", value: snapshot.guestFlow.servedVisitors, rate: snapshot.guestFlow.servedVisitors === null ? null : Math.round((snapshot.guestFlow.servedVisitors / Math.max(snapshot.guestFlow.visitors, 1)) * 100), note: snapshot.guestFlow.servedVisitors === null ? "пока не измеряется" : "обслуживание завершено" },
    { label: "Визит связан с покупкой", value: snapshot.guestFlow.linkedPurchases, rate: snapshot.guestFlow.linkedPurchases === null ? null : Math.round((snapshot.guestFlow.linkedPurchases / Math.max(snapshot.guestFlow.visitors, 1)) * 100), note: snapshot.guestFlow.linkedPurchases === null ? "визиты с чеками не сопоставляются" : "камера + 1С" },
  ];

  return (
    <div className="guest-summary-view">
      <section className="guest-feature-band" aria-label="Основные показатели гостевого пути">
        <article className="guest-feature-kpi guest-feature-kpi--primary">
          <div><span>Гости</span></div>
          <strong className="vdx-kpi-pixel">{snapshot.guestFlow.visitors}</strong>
          <p>{snapshot.guestFlow.comparisonLabel?.startsWith("нет") ? snapshot.guestFlow.comparisonLabel : `${signedPercent(snapshot.guestFlow.comparisonPercent)} ${snapshot.guestFlow.comparisonLabel ?? "к сравнимому периоду"}`}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--compact">
          <div><span>Дождались контакта</span></div>
          <strong>{na(snapshot.guestFlow.contactedVisitors)}<small>/{snapshot.guestFlow.visitors}</small></strong>
          <p>{snapshot.guestFlow.contactRate === null ? "пока не измеряется" : `${snapshot.guestFlow.contactRate}% визитов`}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--medium">
          <div><span>Связано с покупкой</span></div>
          <strong>{na(snapshot.guestFlow.linkedPurchases)}</strong>
          <p>{snapshot.guestFlow.linkedPurchases === null ? "визиты с чеками не сопоставляются" : `${Math.round((snapshot.guestFlow.linkedPurchases / Math.max(snapshot.guestFlow.visitors, 1)) * 100)}% всех визитов`}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--issue">
          <div><span>Главное отклонение</span></div>
          <h2>{typesetRussian(`${snapshot.service.checkMissed} диалогов без упоминания чека`)}</h2>
          <Button variant="text" onClick={() => onOpenEvidence("receipt", "Упоминание чека")}>Посмотреть подтверждения <ChevronRight size={14} /></Button>
        </article>
      </section>

      <section className="guest-summary-workspace">
        <article className="guest-journey-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Путь гостя")}</h2><span>{typesetRussian("От входа до связанной покупки")}</span></div></div>
          <div className="guest-journey-list">
            {journeyStages.map((stage, index) => (
              <div className="guest-journey-row" key={stage.label}>
                <span className="guest-journey-row__index">{String(index + 1).padStart(2, "0")}</span>
                <span className="guest-journey-row__name"><strong>{typesetRussian(stage.label)}</strong><small>{typesetRussian(stage.note)}</small></span>
                <span className="guest-journey-row__track"><i style={{ width: `${stage.rate ?? 0}%` }} /></span>
                <strong className="guest-journey-row__value">{na(stage.value)}</strong>
                <span className="guest-journey-row__rate">{na(stage.rate, "%")}</span>
              </div>
            ))}
          </div>
        </article>

        <aside className="guest-summary-insights">
          <section className="guest-trend-panel">
            <div className="service-section-heading">
              <div><h2>{typesetRussian("Посещаемость")}</h2></div>
              <div className="guest-trend-panel__value"><strong>{snapshot.guestFlow.visitors}</strong><small>{snapshot.guestFlow.comparisonLabel?.startsWith("нет") ? "" : signedPercent(snapshot.guestFlow.comparisonPercent)}</small></div>
            </div>
            <GuestTrendChart values={snapshot.guestFlow.trend} labels={snapshot.guestFlow.trendLabels} />
          </section>
          <section className="guest-attention-panel">
            <div className="service-section-heading"><div><h2>{typesetRussian("Требует внимания")}</h2><span>{typesetRussian("Подтверждённые отклонения")}</span></div></div>
            <div className="guest-attention-list">
              <InteractiveRow onClick={() => onOpenEvidence(topIssueStage.id, topIssueStage.label)}><span><strong>{snapshot.serviceQuality.topIssueCount}</strong><small>{typesetRussian(snapshot.serviceQuality.topIssueLabel)}</small></span><ChevronRight size={14} /></InteractiveRow>
              {topIssueStage.id !== "receipt" && <InteractiveRow onClick={() => onOpenEvidence("receipt", "Упоминание чека")}><span><strong>{snapshot.service.checkMissed}</strong><small>Чек не предложен</small></span><ChevronRight size={14} /></InteractiveRow>}
              <InteractiveRow onClick={() => onViewChange("flow")}><span><strong>{na(snapshot.guestFlow.visitsWithoutContact)}</strong><small>Визитов без контакта</small></span><ChevronRight size={14} /></InteractiveRow>
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}

function GuestFlowView({ snapshot }: { snapshot: GuestServicePageSnapshot }) {
  return (
    <div className="guest-flow-view">
      <section className="guest-feature-band" aria-label="Показатели потока гостей">
        <article className="guest-feature-kpi guest-feature-kpi--primary">
          <div><span>Всего визитов</span></div>
          <strong className="vdx-kpi-pixel">{snapshot.guestFlow.visitors}</strong>
          <p>{snapshot.guestFlow.comparisonLabel?.startsWith("нет") ? snapshot.guestFlow.comparisonLabel : `${signedPercent(snapshot.guestFlow.comparisonPercent)} ${snapshot.guestFlow.comparisonLabel ?? "к сравнимому периоду"}`}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--compact">
          <div><span>Пиковый час</span></div>
          <strong>{snapshot.guestFlow.peakGuests}</strong>
          <p>{snapshot.guestFlow.peakHourLabel}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--medium">
          <div><span>Одновременно в зале</span></div>
          <strong>{snapshot.guestFlow.maxConcurrent}</strong>
          <p>в {snapshot.guestFlow.maxConcurrentTimeLabel}</p>
        </article>
        <article className="guest-feature-kpi guest-feature-kpi--wide">
          <div><span>Среднее время в чайной</span></div>
          <h2>{snapshot.guestFlow.medianVisitLabel}</h2>
          <p>{snapshot.guestFlow.visitsWithoutContact === null ? "по камерам, с учётом сверки с дверью" : `${snapshot.guestFlow.visitsWithoutContact} визитов завершились без контакта`}</p>
        </article>
      </section>

      <section className="guest-flow-workspace">
        <article className="guest-hourly-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Поток в течение дня")}</h2><span>{typesetRussian("Столбцы — входы, линия — гости в зале")}</span></div></div>
          <GuestFlowChart snapshot={snapshot} />
        </article>
        <article className="guest-duration-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Длительность визитов")}</h2><span>{typesetRussian("Доли по камерам, пересчитаны на гостей периода")}</span></div></div>
          <div className="guest-duration-list">
            {snapshot.guestFlow.durationBuckets.map((bucket) => (
              <div key={bucket.label}>
                <span><strong>{typesetRussian(bucket.label)}</strong><small>{bucket.count} {ruPlural(bucket.count, "гость", "гостя", "гостей")}</small></span>
                <i><b style={{ width: `${bucket.share}%` }} /></i>
                <em>{bucket.share}%</em>
              </div>
            ))}
          </div>
        </article>
        <article className="guest-week-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Динамика визитов")}</h2><span>{typesetRussian("Последние 7 дней")}</span></div><strong>{snapshot.guestFlow.visitors}</strong></div>
          <GuestTrendChart values={snapshot.guestFlow.trend} labels={snapshot.guestFlow.trendLabels} />
        </article>
        <article className="guest-contact-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Контакт с гостем")}</h2><span>{typesetRussian("Визиты, где ожидалось обслуживание")}</span></div></div>
          <div className="guest-contact-layout">
            <div className="guest-contact-primary">
              <span className="guest-contact-primary__value"><strong>{na(snapshot.guestFlow.contactRate, "%")}</strong><small>контакт состоялся</small></span>
              <div className="guest-contact-track" role="group" aria-label={`Контакт состоялся в ${snapshot.guestFlow.contactedVisitors} из ${snapshot.guestFlow.visitors} визитов`}>
                <span
                  className="chart-hit guest-contact-track__contacted"
                  style={{ width: `${snapshot.guestFlow.contactRate ?? 0}%` }}
                  role="img"
                  tabIndex={0}
                  aria-label={`С контактом: ${snapshot.guestFlow.contactedVisitors} визитов, ${snapshot.guestFlow.contactRate}%`}
                >
                  <ChartTooltip title="С контактом" rows={[{ label: "Визиты", value: `${snapshot.guestFlow.contactedVisitors}` }, { label: "Доля", value: `${snapshot.guestFlow.contactRate}%` }]} />
                </span>
                <span
                  className="chart-hit chart-hit--end guest-contact-track__missed"
                  style={{ width: `${snapshot.guestFlow.contactRate === null ? 0 : 100 - snapshot.guestFlow.contactRate}%` }}
                  role="img"
                  tabIndex={0}
                  aria-label={`Без контакта: ${snapshot.guestFlow.visitsWithoutContact} визитов, ${snapshot.guestFlow.contactRate === null ? "—" : `${100 - snapshot.guestFlow.contactRate}%`}`}
                >
                  <ChartTooltip title="Без контакта" rows={[{ label: "Визиты", value: `${snapshot.guestFlow.visitsWithoutContact}` }, { label: "Доля", value: `${snapshot.guestFlow.contactRate === null ? "—" : `${100 - snapshot.guestFlow.contactRate}%`}` }]} />
                </span>
              </div>
              <small className="guest-contact-primary__total">{snapshot.guestFlow.contactedVisitors === null ? "Контакт с гостем пока не измеряется" : `${snapshot.guestFlow.contactedVisitors} из ${snapshot.guestFlow.visitors} визитов`}</small>
            </div>
            <div className="guest-contact-secondary">
              <span><strong>{na(snapshot.guestFlow.visitsWithoutContact)}</strong><small>без контакта</small></span>
              <span><strong>{snapshot.guestFlow.waitingMinutesLabel ?? dash}</strong><small>суммарное ожидание</small></span>
            </div>
          </div>
        </article>
      </section>

      <section className="guest-visits-panel">
        <div className="service-section-heading"><div><h2>{typesetRussian("Последние визиты")}</h2><span>{typesetRussian("Подтверждённые входы и выходы")}</span></div></div>
        <div className="guest-visit-list">
          {snapshot.guestFlow.visits.map((visit) => (
            <div className="guest-visit-row" key={visit.id}>
              <span><small>Вход</small><strong>{visit.arrivedAt}</strong></span>
              <span><small>Выход</small><strong>{visit.departedAt}</strong></span>
              <span><small>В точке</small><strong>{visit.durationLabel}</strong></span>
              <span><small>Ожидание</small><strong>{visit.waitLabel ?? dash}</strong></span>
              <span className={`guest-visit-row__outcome guest-visit-row__outcome--${visit.outcome}`}><small>Результат</small><strong>{typesetRussian(visit.outcomeLabel)}</strong></span>
              <span><small>Источник</small><strong>{typesetRussian(visit.sourceLabel)}</strong></span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ServiceStandardsView({ snapshot, onOpenEvidence }: { snapshot: GuestServicePageSnapshot; onOpenEvidence: (stageId: string, title: string) => void }) {
  const topIssueStage = topIssueStageOf(snapshot);
  const offerRate = snapshot.service.analyzed ? Math.round((snapshot.service.checkOffered / snapshot.service.analyzed) * 100) : 0;
  const weakestStages = [...snapshot.serviceQuality.stages].sort((a, b) => a.rate - b.rate).slice(0, 3);
  const receiptStage = snapshot.serviceQuality.stages.find((stage) => stage.id === "receipt");
  const receiptDelta = receiptStage ? receiptStage.rate - receiptStage.previousRate : 0;
  const receiptDeltaLabel = `${receiptDelta > 0 ? "+" : receiptDelta < 0 ? "−" : "±"}${Math.abs(receiptDelta)} п.п.`;

  return (
    <div className="service-standards-view">
      <section className="service-kpi-band" aria-label="Главные показатели качества обслуживания">
        <article className="service-kpi service-kpi--primary">
          <div className="service-kpi__heading"><span>{typesetRussian("Чек упомянут")}</span></div>
          <strong className="vdx-kpi-pixel">{offerRate}%</strong>
          <span className={`service-kpi__trend ${receiptDelta < 0 ? "service-kpi__trend--negative" : ""}`}>{receiptStage ? `${receiptDeltaLabel} к прошлому периоду` : "нет данных для сравнения"}</span>
        </article>
        <article className="service-kpi">
          <div className="service-kpi__heading"><span>{typesetRussian("Обязательные этапы")}</span></div>
          <strong>{snapshot.serviceQuality.totalChecks ? `${snapshot.serviceQuality.requiredRate}%` : dash}</strong>
          <span>{snapshot.serviceQuality.completedChecks} из {snapshot.serviceQuality.totalChecks} выполнено</span>
        </article>
        <article className="service-kpi">
          <div className="service-kpi__heading"><span>{typesetRussian("Покрытие анализа")}</span></div>
          <strong>{snapshot.service.analyzed}<small>/{snapshot.service.total}</small></strong>
          <span>{typesetRussian("диалогов с достаточными данными")}</span>
        </article>
        <article className="service-kpi service-kpi--issue">
          <div className="service-kpi__heading"><span>{typesetRussian("Главная проблема")}</span></div>
          <h2>{typesetRussian(snapshot.serviceQuality.topIssueLabel)}</h2>
          <Button variant="text" onClick={() => onOpenEvidence(topIssueStage.id, topIssueStage.label)}>{typesetRussian(`Посмотреть ${snapshot.serviceQuality.topIssueCount} случаев`)} <ChevronRight size={14} /></Button>
        </article>
      </section>

      <section className="service-analysis-grid">
        <article className="service-stages-panel">
          <div className="service-section-heading">
            <div><h2>{typesetRussian("Этапы обслуживания")}</h2><span>{typesetRussian("Доля выполнения и изменение к сопоставимому дню")}</span></div>
          </div>
          <div className="service-stage-list">
            {snapshot.serviceQuality.stages.map((stage, index) => {
              const delta = stage.rate - stage.previousRate;
              return (
                <InteractiveRow className="service-stage-row" key={stage.id} onClick={() => onOpenEvidence(stage.id, stage.label)}>
                  <span className="service-stage-row__state">{String(index + 1).padStart(2, "0")}</span>
                  <span className="service-stage-row__name"><strong>{typesetRussian(stage.label)}</strong><small>{stage.issues} проблемных из {stage.analyzed}</small></span>
                  <span className="service-stage-row__track"><i style={{ width: `${stage.rate}%` }} /></span>
                  <span className="service-stage-row__metrics">
                    <strong className="service-stage-row__rate">{stage.rate}%</strong>
                    <span className={`service-stage-row__delta ${delta < 0 ? "service-stage-row__delta--negative" : ""}`}>{delta > 0 ? "+" : ""}{delta} п.п.</span>
                  </span>
                  <ChevronRight size={14} />
                </InteractiveRow>
              );
            })}
          </div>
        </article>

        <aside className="service-insights">
          <section className="service-trend-panel">
            <div className="service-section-heading">
              <div><h2>{typesetRussian("Упоминание чека")}</h2></div>
              <div className="service-trend-panel__value"><strong>{offerRate}%</strong><small>{receiptStage ? receiptDeltaLabel : ""}</small></div>
            </div>
            <RateTrendChart values={snapshot.serviceQuality.checkOfferTrend} labels={snapshot.serviceQuality.checkOfferTrendLabels} />
          </section>

          <section className="service-issues-panel">
            <div className="service-section-heading"><div><h2>{typesetRussian("Слабые этапы")}</h2><span>{typesetRussian("Минимальная доля выполнения")}</span></div></div>
            <div className="service-issue-list">
              {weakestStages.map((stage) => (
                <InteractiveRow key={stage.id} onClick={() => onOpenEvidence(stage.id, stage.label)}>
                  <span><strong>{typesetRussian(stage.label)}</strong><small>{stage.issues} проблемных случаев</small></span>
                  <span><strong>{stage.rate}%</strong><ChevronRight size={14} /></span>
                </InteractiveRow>
              ))}
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}

function GuestService({ snapshot, activeView, onViewChange, onOpenEvidence }: { snapshot: GuestServicePageSnapshot | null; activeView: GuestServiceViewId; onViewChange: (view: GuestServiceViewId) => void; onOpenEvidence: (stageId: string, title: string) => void }) {
  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>(".main-content");
    scroller?.scrollTo({ top: 0, behavior: "auto" });
  }, [activeView]);

  if (!snapshot) return <div className="loading-panel">Загружаем аналитику сервиса…</div>;

  return (
    <div className={`page guest-service-page guest-service-page--${activeView}`}>
      <header className="overview-header guest-service-page__header">
        <div className="overview-header__title">
          <span className="overview-header__context">Путь гостя</span>
          <h1>{typesetRussian("Гости и сервис")}</h1>
        </div>
      </header>
      <SegmentedControl
        className={`guest-view-nav guest-view-nav--${activeView}`}
        ariaLabel="Представления раздела Гости и сервис"
        value={activeView}
        onChange={onViewChange}
        items={guestServiceViews.map((view) => ({ id: view.id, label: typesetRussian(view.label) }))}
      />
      {activeView === "summary" && <GuestServiceSummaryView snapshot={snapshot} onViewChange={onViewChange} onOpenEvidence={onOpenEvidence} />}
      {activeView === "flow" && <GuestFlowView snapshot={snapshot} />}
      {activeView === "standards" && <ServiceStandardsView snapshot={snapshot} onOpenEvidence={onOpenEvidence} />}
    </div>
  );
}

function TeamShifts({
  snapshot,
  onOpenEmployee,
  onOpenJournal,
}: {
  snapshot: TeamPageSnapshot | null;
  onOpenEmployee: (employeeId: string) => void;
  onOpenJournal: (eventId: string) => void;
}) {
  if (!snapshot) return <div className="loading-panel">Загружаем смены…</div>;

  const team = snapshot.teamShifts;
  const shiftScale = scheduleScale(team.scheduleLabel);
  const nowMinutes = Math.floor(((Date.now() / 60000) + 180) % 1440);
  const nowInScale = shiftScale ? (nowMinutes < shiftScale.lo ? nowMinutes + 1440 : nowMinutes) : 0;
  const shiftNowPercent = shiftScale && snapshot.scope.periodLabel === "Сегодня" && nowInScale <= shiftScale.hi
    ? Math.round(((nowInScale - shiftScale.lo) / (shiftScale.hi - shiftScale.lo)) * 100) : null;

  return (
    <div className="page team-page">
      <header className="overview-header team-page__header">
        <div className="overview-header__title">
          <span className="overview-header__context">Команда</span>
          <h1>{typesetRussian("Смены и присутствие")}</h1>
        </div>
      </header>

      <section className="team-summary-band" aria-label="Состояние смены сегодня">
        <article className="team-summary-cell team-summary-cell--status">
          <div className="team-summary-cell__heading"><span>{typesetRussian("Статус смены")}</span><small>{typesetRussian(team.employeeLabel)}</small></div>
          <h2>{typesetRussian(team.statusLabel)}</h2>
          <div className="team-summary-cell__meta"><strong>{team.firstSeenLabel}</strong><span>{typesetRussian(`первое присутствие · план ${team.scheduleLabel.split("–")[0]}`)}</span></div>
        </article>

        <article className="team-summary-cell team-summary-cell--shift">
          <div className="team-summary-cell__heading"><span>{typesetRussian("Активная смена")}</span><small>Сейчас</small></div>
          <strong className="team-summary-cell__value">{team.scheduleLabel}</strong>
          <div className="team-summary-cell__footer"><span>{typesetRussian(team.durationLabel)}</span><span>{typesetRussian(team.breakLabel)}</span></div>
        </article>

        <article className="team-summary-cell team-summary-cell--discipline">
          <div className="team-summary-cell__heading"><span>{typesetRussian("Дисциплина смен")}</span></div>
          <div className="team-period-brief">
            <span><strong>{team.period.onTime}<small>/{team.period.total}</small></strong><em>{typesetRussian("смен начаты вовремя")}</em></span>
            <span><strong>{team.period.lateCount}</strong><em>{typesetRussian("опоздание")}</em></span>
          </div>
        </article>
      </section>

      <section className="team-workspace">
        <div className="team-main-column">
          <article className="shift-timeline-panel">
            <div className="service-section-heading">
              <div><h2>{typesetRussian("Линия смены")}</h2><span>{typesetRussian("План и подтверждённое присутствие")}</span></div>
            </div>
            <div className="shift-timeline" role="img" aria-label={`План ${team.scheduleLabel}. Присутствие с ${team.firstSeenLabel} до ${team.currentTimeLabel}, ${team.breakLabel}`}>
              <div className="shift-timeline__row">
                <span className="shift-timeline__label"><strong>План</strong><small>{team.scheduleLabel}</small></span>
                <span className="shift-timeline__track shift-timeline__track--plan"><i /></span>
              </div>
              <div className="shift-timeline__row">
                <span className="shift-timeline__label"><strong>Присутствие</strong><small>{team.firstSeenLabel}–{team.currentTimeLabel}</small></span>
                <span className="shift-timeline__track shift-timeline__track--presence">
                  {team.presenceIntervals.map((interval) => (
                    <i
                      className={`shift-timeline__segment shift-timeline__segment--${interval.kind}`}
                      key={interval.label}
                      style={{ left: `${interval.startPercent}%`, width: `${interval.endPercent - interval.startPercent}%` }}
                      title={interval.label}
                    />
                  ))}
                  {shiftNowPercent !== null && <b style={{ left: `${shiftNowPercent}%` }} />}
                </span>
              </div>
              <div className="shift-timeline__axis">{shiftScale ? [0, 1.5, 2.5, 3.5, 4.5, 6].map((k) => <span key={k}>{clockOfMinutes(shiftScale.lo + ((shiftScale.hi - shiftScale.lo) * k) / 6)}</span>) : null}</div>
              <div className="shift-timeline__note"><Clock3 size={12} /><span>{typesetRussian(team.breakLabel)}</span></div>
            </div>
          </article>

          <article className="team-performance-panel team-performance-panel--compact">
            <div className="service-section-heading">
              <div><h2>{typesetRussian("Эффективность сотрудников")}</h2><span>{typesetRussian("Продажи, сервис и события работы")}</span></div>
            </div>
            <div className="team-performance-list">
              {team.employees.length === 0 && <div className="loading-panel">{typesetRussian("Сотрудники появятся, когда 1С отдаст продавца по каждому чеку")}</div>}
              {team.employees.map((employee) => (
                <InteractiveRow
                  className="team-performance-row"
                  key={employee.id}
                  type="button"
                  onClick={() => onOpenEmployee(employee.id)}
                  aria-label={`Подробнее о ${employee.label}`}
                >
                  <span className="team-performance-row__identity">
                    <span className="team-performance-row__avatar"><UserRound size={15} /></span>
                    <span><strong>{typesetRussian(employee.label)}</strong><small>{typesetRussian(employee.shiftStatusLabel)}</small></span>
                  </span>
                  <span className="team-performance-row__revenue"><small>Выручка</small><strong>{employee.revenue.toLocaleString("ru-RU")} ₽</strong></span>
                  <span className="team-performance-row__receipt"><small>Чек упомянут</small><strong>{na(employee.receiptOfferRate, "%")}</strong></span>
                  <span className="team-performance-row__service"><small>Обслуживание</small><strong>{employee.averageServiceTime}</strong></span>
                  <span className="team-performance-row__issues"><small>События</small><strong>{employee.events.length}</strong></span>
                  <span className="team-performance-row__open"><span>Подробнее</span><ChevronRight size={14} /></span>
                </InteractiveRow>
              ))}
            </div>
          </article>
        </div>

        <aside className="team-side-column">
          <article className="shift-events-panel">
            <div className="panel-heading"><h2>{typesetRussian("События смены")}</h2><span>{team.events.length}</span></div>
            <div className="shift-event-list">
              {team.events.map((event) => (
                <OperationalEventCard
                  key={event.id}
                  layout="inline"
                  timeLabel={event.timeLabel}
                  title={event.title}
                  detail={event.detail}
                  tone={event.tone === "cold" ? "positive" : event.tone === "hot" ? "attention" : "neutral"}
                  onClick={() => onOpenJournal(event.id)}
                />
              ))}
            </div>
          </article>
        </aside>
      </section>

      <section className="team-history-panel team-history-panel--wide">
        <div className="panel-heading"><h2>{typesetRussian("Последние смены")}</h2><span>{team.history.length} смен</span></div>
        <div className="team-history-list">
          {team.history.map((shift) => (
            <div className="team-history-row" key={shift.id}>
              <span className="team-history-row__identity"><strong>{typesetRussian(shift.employeeLabel)}</strong><small>{typesetRussian(shift.dateLabel)}</small></span>
              <span className="team-history-row__times">
                <span><small>План</small><strong>{shift.scheduleLabel}</strong></span>
                <span><small>Факт</small><strong>{typesetRussian(shift.actualLabel)}</strong></span>
              </span>
              <span className={`team-history-row__status team-history-row__status--${shift.status}`}>
                {shift.status === "late" || shift.status === "early" ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                {typesetRussian(shift.statusLabel)}
              </span>
            </div>
          ))}
        </div>
      </section>

    </div>
  );
}

function employeeEfficiencyScore(employee: TeamEmployeePerformance): number | null {
  // NORYX: the index needs all three parts; with a part not measured it would rank people by zeros
  if (employee.receiptOfferRate === null || employee.onTimeShiftRate === null || !durationToSeconds(employee.averageServiceTime)) return null;
  const serviceSeconds = durationToSeconds(employee.averageServiceTime);
  const serviceScore = Math.max(40, Math.min(100, Math.round(100 - Math.max(0, serviceSeconds - 180) * 0.35)));
  return Math.round((employee.receiptOfferRate ?? 0) * 0.4 + (employee.onTimeShiftRate ?? 0) * 0.35 + serviceScore * 0.25);
}

function employeeCountLabel(count: number) {
  const tail = count % 100;
  const unit = count % 10;
  if (tail >= 11 && tail <= 14) return `${count} сотрудников`;
  if (unit === 1) return `${count} сотрудник`;
  if (unit >= 2 && unit <= 4) return `${count} сотрудника`;
  return `${count} сотрудников`;
}

function EmployeePerformancePage({ snapshot, onOpenEmployee }: { snapshot: TeamPageSnapshot | null; onOpenEmployee: (employeeId: string) => void }) {
  const [isMobileLayout, setIsMobileLayout] = useState(() => typeof window !== "undefined" && window.matchMedia("(width < 768px)").matches);
  const [locationFilter, setLocationFilter] = useState("all");
  const [sortMetric, setSortMetric] = useState<"score" | "receipt" | "service" | "onTime" | "revenue" | "events">("revenue");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [showAllEmployees, setShowAllEmployees] = useState(false);
  const locations = useMemo(() => {
    if (!snapshot) return [];
    return Array.from(new Map(snapshot.teamShifts.employees.map((employee) => [employee.locationId ?? snapshot.scope.locationId, employee.locationLabel ?? snapshot.scope.locationName])).entries());
  }, [snapshot]);
  const employees = useMemo(() => {
    if (!snapshot) return [];
    const metricValue = (employee: TeamEmployeePerformance) => {
      if (sortMetric === "receipt") return employee.receiptOfferRate ?? -1;
      if (sortMetric === "service") return durationToSeconds(employee.averageServiceTime);
      if (sortMetric === "onTime") return employee.onTimeShiftRate ?? -1;
      if (sortMetric === "revenue") return employee.revenue;
      if (sortMetric === "events") return employee.events.length;
      return employeeEfficiencyScore(employee) ?? -1;
    };
    return snapshot.teamShifts.employees
      .filter((employee) => locationFilter === "all" || (employee.locationId ?? snapshot.scope.locationId) === locationFilter)
      .sort((left, right) => (metricValue(left) - metricValue(right)) * (sortDirection === "asc" ? 1 : -1));
  }, [locationFilter, snapshot, sortDirection, sortMetric]);
  const visibleEmployees = showAllEmployees ? employees : employees.slice(0, 5);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [toneFilter, setToneFilter] = useState<"all" | OperationalEventTone>("all");
  const selectedEmployee = employees.find((employee) => employee.id === selectedEmployeeId) ?? employees[0];
  const filteredEvents = useMemo(() => selectedEmployee?.events.filter((event) => toneFilter === "all" || event.tone === toneFilter) ?? [], [selectedEmployee, toneFilter]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [mobileEventDetailOpen, setMobileEventDetailOpen] = useState(false);
  const selectedEvent = filteredEvents.find((event) => event.id === selectedEventId) ?? filteredEvents[0];

  useEffect(() => {
    const media = window.matchMedia("(width < 768px)");
    const syncLayout = () => setIsMobileLayout(media.matches);
    syncLayout();
    media.addEventListener("change", syncLayout);
    return () => media.removeEventListener("change", syncLayout);
  }, []);

  useEffect(() => {
    if (!selectedEmployeeId && employees[0]) setSelectedEmployeeId(employees[0].id);
  }, [employees, selectedEmployeeId]);

  useEffect(() => {
    if (selectedEmployeeId && !employees.some((employee) => employee.id === selectedEmployeeId)) setSelectedEmployeeId(employees[0]?.id ?? "");
  }, [employees, selectedEmployeeId]);

  useEffect(() => {
    setSelectedEventId(filteredEvents[0]?.id ?? "");
    setMobileEventDetailOpen(false);
  }, [filteredEvents]);

  if (!snapshot) return <div className="loading-panel">Загружаем эффективность сотрудников…</div>;

  const attentionCount = selectedEmployee?.events.filter((event) => event.tone === "attention").length ?? 0;
  const positiveCount = selectedEmployee?.events.filter((event) => event.tone === "positive").length ?? 0;

  return (
    <div className="page employee-performance-page">
      <header className="overview-header employee-performance-page__header">
        <div className="overview-header__title">
          <span className="overview-header__context">Команда</span>
          <h1>{typesetRussian("Эффективность сотрудников")}</h1>
        </div>
      </header>

      <section className="performance-ranking-panel" aria-labelledby="performance-ranking-title">
        <div className="performance-section-heading">
          <h2 id="performance-ranking-title">Рейтинг сотрудников</h2>
          <div className="performance-ranking-controls">
            <SelectField wrapperClassName="performance-control" aria-label="Фильтр по точке" value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setShowAllEmployees(false); }}><option value="all">Все точки</option>{locations.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectField>
            <SelectField wrapperClassName="performance-control" aria-label="Сортировка рейтинга" value={sortMetric} onChange={(event) => { const value = event.target.value as typeof sortMetric; setSortMetric(value); setSortDirection(value === "service" ? "asc" : "desc"); }}><option value="score">Индекс</option><option value="receipt">Чек упомянут</option><option value="service">Обслуживание</option><option value="onTime">Смены вовремя</option><option value="revenue">Выручка</option><option value="events">Количество событий</option></SelectField>
            <IconButton className={`performance-sort-direction ${sortDirection === "asc" ? "performance-sort-direction--asc" : ""}`} onClick={() => setSortDirection((value) => value === "asc" ? "desc" : "asc")} aria-label={sortDirection === "desc" ? "Сортировать по возрастанию" : "Сортировать по убыванию"} title={sortDirection === "desc" ? "По убыванию" : "По возрастанию"}><ChevronDown size={14} /></IconButton>
            <span className="performance-ranking-count">{employeeCountLabel(employees.length)}</span>
          </div>
        </div>
        <div className="performance-ranking-list">
          {visibleEmployees.length === 0 && <div className="loading-panel">{typesetRussian("Сотрудники появятся, когда 1С отдаст продавца по каждому чеку")}</div>}
          {visibleEmployees.map((employee, index) => {
            const score = employeeEfficiencyScore(employee);
            const isSelected = selectedEmployee?.id === employee.id;
            return (
              <article className={`performance-ranking-row ${!isMobileLayout && isSelected ? "performance-ranking-row--active" : ""}`} key={employee.id}>
                <button className="performance-ranking-row__select" onClick={() => isMobileLayout ? onOpenEmployee(employee.id) : setSelectedEmployeeId(employee.id)} aria-pressed={isMobileLayout ? undefined : isSelected} aria-label={isMobileLayout ? `Открыть карточку: ${employee.label}` : `Выбрать сотрудника: ${employee.label}`}>
                  <span className="performance-ranking-row__rank">{String(index + 1).padStart(2, "0")}</span>
                  <span className="performance-ranking-row__identity"><span className="team-performance-row__avatar"><UserRound size={15} /></span><span><strong>{typesetRussian(employee.label)}</strong><small>{typesetRussian(employee.shiftStatusLabel)}</small></span></span>
                  <span className="performance-ranking-row__metric"><small>Чек упомянут</small><strong>{na(employee.receiptOfferRate, "%")}</strong></span>
                  <span className="performance-ranking-row__metric"><small>Обслуживание</small><strong>{employee.averageServiceTime}</strong></span>
                  {employee.onTimeShiftRate === null ? <span className="performance-ranking-row__metric"><small>Выручка</small><strong>{employee.revenue.toLocaleString("ru-RU")} ₽</strong></span> : <span className="performance-ranking-row__metric"><small>Смены вовремя</small><strong>{na(employee.onTimeShiftRate, "%")}</strong></span>}
                  <span className="performance-ranking-row__score"><small>Индекс</small><strong>{score ?? dash}</strong><i><b style={{ width: `${score ?? 0}%` }} /></i></span>
                  <span className="performance-ranking-row__mobile-metrics" aria-hidden="true">
                    <span><small>Выручка</small><strong>{employee.revenue.toLocaleString("ru-RU")} ₽</strong></span>
                    <span><small>Чек упомянут</small><strong>{na(employee.receiptOfferRate, "%")}</strong></span>
                    <span><small>Обслуживание</small><strong>{employee.averageServiceTime}</strong></span>
                    <span><small>События</small><strong>{employee.events.length}</strong></span>
                  </span>
                  {isMobileLayout && <ChevronRight className="performance-ranking-row__mobile-chevron" size={16} aria-hidden="true" />}
                </button>
                <button className="performance-ranking-row__report" onClick={() => onOpenEmployee(employee.id)}>Подробнее <ChevronRight size={14} /></button>
              </article>
            );
          })}
        </div>
        {employees.length > 5 && <Button variant="text" fullWidth className="performance-ranking-more" onClick={() => setShowAllEmployees((value) => !value)}>{showAllEmployees ? "Показать топ-5" : `Показать ещё ${employees.length - 5}`}<ChevronDown className={showAllEmployees ? "performance-ranking-more__icon--open" : ""} size={14} /></Button>}
      </section>

      {selectedEmployee && (
        <section className="performance-journal-panel" aria-labelledby="performance-journal-title">
          <div className="performance-journal-panel__header">
            <div>
              <span className="performance-journal-panel__eyebrow">Журнал эффективности</span>
              <h2 id="performance-journal-title">{typesetRussian(selectedEmployee.label)}</h2>
            </div>
            <div className="performance-journal-panel__actions">
              <SegmentedControl
                className="performance-tone-switch"
                ariaLabel="Фильтр событий"
                value={toneFilter}
                onChange={setToneFilter}
                itemClassName={(_, active) => active ? "performance-tone-switch__active" : undefined}
                items={[
                  { id: "all", label: `Все ${selectedEmployee.events.length}` },
                  { id: "positive", label: `Положительные ${positiveCount}` },
                  { id: "attention", label: `Требуют внимания ${attentionCount}` },
                ]}
              />
            </div>
          </div>

          <div className={`performance-journal-workspace ${mobileEventDetailOpen ? "mobile-event-detail-open" : ""}`}>
            <div className="performance-journal-list">
              {filteredEvents.length > 0 ? filteredEvents.map((event) => (
                <OperationalEventCard key={event.id} timeLabel={event.timeLabel} dateLabel={event.dateLabel} title={event.title} detail={event.detail} tone={event.tone} selected={selectedEvent?.id === event.id} onClick={() => { setSelectedEventId(event.id); setMobileEventDetailOpen(true); }} />
              )) : <div className="performance-journal-empty">Событий этого типа нет.</div>}
            </div>

            <div className="performance-journal-detail" aria-live="polite">
              <MobileEventBackButton onClick={() => setMobileEventDetailOpen(false)} />
              {selectedEvent ? (
                <>
                  <header>
                    <span className={`employee-event-status employee-event-status--${selectedEvent.tone}`}>{selectedEvent.tone === "attention" ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}{typesetRussian(selectedEvent.statusLabel)}</span>
                    <h3>{typesetRussian(selectedEvent.title)}</h3>
                    <p>{typesetRussian(`${selectedEvent.dateLabel}, ${selectedEvent.timeLabel} · ${selectedEvent.detail}`)}</p>
                  </header>
                  <div className="evidence-facts employee-event-facts">
                    <div><Camera size={14} /><span>Визит<strong>{typesetRussian(selectedEvent.visitLabel)}</strong></span></div>
                    <div><ReceiptText size={14} /><span>Касса<strong>{typesetRussian(selectedEvent.receiptLabel)}</strong></span></div>
                    <div><ScanSearch size={14} /><span>Источники<strong>{typesetRussian(selectedEvent.sourceLabel)}</strong></span></div>
                  </div>
                  <EventProofPanel key={selectedEvent.id} proofs={selectedEvent.proofs} quote={selectedEvent.evidence} context={{ visitLabel: selectedEvent.visitLabel, receiptLabel: selectedEvent.receiptLabel, sourceLabel: selectedEvent.sourceLabel }} />
                  <div className="evidence-reason employee-event-reason"><span>{selectedEvent.tone === "attention" ? "Почему требует внимания" : "Почему отмечено"}</span><p>{typesetRussian(selectedEvent.explanation)}</p></div>
                </>
              ) : <div className="evidence-detail__empty">Выберите событие.</div>}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function EmployeeProfileDrawer({ employee, onClose }: { employee: TeamEmployeePerformance; onClose: () => void }) {
  const dates = useMemo(() => Array.from(new Set([
    ...employee.dailySnapshots.map((snapshot) => snapshot.dateLabel),
    ...employee.events.map((event) => event.dateLabel),
  ])), [employee.dailySnapshots, employee.events]);
  const [selectedDate, setSelectedDate] = useState(dates[0] ?? "Сегодня");
  const filteredEvents = useMemo(() => employee.events.filter((event) => event.dateLabel === selectedDate), [employee.events, selectedDate]);
  const [selectedEventId, setSelectedEventId] = useState(filteredEvents[0]?.id ?? "");
  const [mobileEventDetailOpen, setMobileEventDetailOpen] = useState(false);

  useEffect(() => {
    const nextDate = dates[0] ?? "Сегодня";
    setSelectedDate(nextDate);
    setSelectedEventId(employee.events.find((event) => event.dateLabel === nextDate)?.id ?? "");
    setMobileEventDetailOpen(false);
  }, [dates, employee]);

  useEffect(() => {
    setSelectedEventId(filteredEvents[0]?.id ?? "");
    setMobileEventDetailOpen(false);
  }, [filteredEvents]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  const selectedEvent = filteredEvents.find((event) => event.id === selectedEventId) ?? filteredEvents[0];
  const selectedSnapshot = employee.dailySnapshots.find((snapshot) => snapshot.dateLabel === selectedDate) ?? employee.dailySnapshots[0] ?? employee;
  const averageCheck = Math.round(selectedSnapshot.revenue / Math.max(selectedSnapshot.checks, 1));
  const positiveEvents = filteredEvents.filter((event) => event.tone === "positive").length;
  const attentionEvents = filteredEvents.filter((event) => event.tone === "attention").length;

  return (
    <>
      <button className="evidence-backdrop" onClick={onClose} aria-label="Закрыть карточку сотрудника" />
      <aside className="employee-drawer" role="dialog" aria-modal="true" aria-labelledby="employee-profile-title">
        <header className="employee-drawer__header">
          <div className="employee-drawer__identity">
            <span className="team-performance-row__avatar"><UserRound size={16} /></span>
            <div><h2 id="employee-profile-title">{typesetRussian(employee.label)}</h2><p>{typesetRussian(employee.shiftStatusLabel)}</p></div>
          </div>
          <div className="unified-drawer__actions"><DateNavigator dates={dates} value={selectedDate} onChange={setSelectedDate} /><IconButton onClick={onClose} aria-label="Закрыть" autoFocus><X size={18} /></IconButton></div>
        </header>

        <div className="employee-drawer__content">
          <section className="employee-profile-overview" aria-label="Показатели сотрудника за выбранный период">
            <div className="employee-profile-section-heading"><div><h3>Результат сотрудника</h3><p>Ключевые показатели за выбранную дату</p></div></div>
            <div className="employee-profile-primary-metrics">
              <article><small>Выручка</small><strong>{selectedSnapshot.revenue.toLocaleString("ru-RU")} ₽</strong><span>{selectedSnapshot.checks} чеков</span></article>
              <article><small>Чек упомянут</small><strong>{na(selectedSnapshot.receiptOfferRate, "%")}</strong><span>по проанализированным диалогам</span></article>
              <article><small>Обслуживание</small><strong>{selectedSnapshot.averageServiceTime}</strong><span>среднее время</span></article>
              <article><small>Смена вовремя</small><strong>{na(selectedSnapshot.onTimeShiftRate, "%")}</strong><span>Отклонений: {selectedSnapshot.issueCount}</span></article>
            </div>
            <div className="employee-profile-secondary-metrics">
              <span><small>Чеки</small><strong>{selectedSnapshot.checks}</strong></span>
              <span><small>Средний чек</small><strong>{averageCheck.toLocaleString("ru-RU")} ₽</strong></span>
              <span><small>Позиций в чеке</small><strong>{selectedSnapshot.itemsPerCheck.toLocaleString("ru-RU")}</strong></span>
              <span><small>Зафиксировано событий</small><strong>{filteredEvents.length}</strong></span>
            </div>
          </section>

          <section className="employee-events-section">
            <div className="employee-events-section__heading">
              <div><h3>События</h3><p>Результаты, отклонения и подтверждающие материалы</p></div>
              <div className="employee-event-summary"><span><i className="employee-event-dot employee-event-dot--positive" />{positiveEvents} положительных</span><span><i className="employee-event-dot employee-event-dot--attention" />{attentionEvents} требуют внимания</span></div>
            </div>
            <div className={`employee-event-workspace ${mobileEventDetailOpen ? "mobile-event-detail-open" : ""}`}>
              <div className="employee-event-list">
                {filteredEvents.map((event) => (
                  <OperationalEventCard key={event.id} timeLabel={event.timeLabel} dateLabel={event.dateLabel} title={event.title} detail={event.detail} tone={event.tone} selected={selectedEvent?.id === event.id} onClick={() => { setSelectedEventId(event.id); setMobileEventDetailOpen(true); }} />
                ))}
              </div>

              <div className="employee-event-detail" aria-live="polite">
                <MobileEventBackButton onClick={() => setMobileEventDetailOpen(false)} />
                {selectedEvent ? (
                  <>
                    <header>
                      <span className={`employee-event-status employee-event-status--${selectedEvent.tone}`}>{selectedEvent.tone === "attention" ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}{typesetRussian(selectedEvent.statusLabel)}</span>
                      <h3>{typesetRussian(selectedEvent.title)}</h3>
                      <p>{typesetRussian(`${selectedEvent.dateLabel}, ${selectedEvent.timeLabel} · ${selectedEvent.detail}`)}</p>
                    </header>
                    <div className="evidence-facts employee-event-facts">
                      <div><Camera size={14} /><span>Визит<strong>{typesetRussian(selectedEvent.visitLabel)}</strong></span></div>
                      <div><ReceiptText size={14} /><span>Касса<strong>{typesetRussian(selectedEvent.receiptLabel)}</strong></span></div>
                      <div><ScanSearch size={14} /><span>Источники<strong>{typesetRussian(selectedEvent.sourceLabel)}</strong></span></div>
                    </div>
                    <EventProofPanel
                      key={selectedEvent.id}
                      proofs={selectedEvent.proofs}
                      quote={selectedEvent.evidence}
                      context={{ visitLabel: selectedEvent.visitLabel, receiptLabel: selectedEvent.receiptLabel, sourceLabel: selectedEvent.sourceLabel }}
                    />
                    <div className="evidence-reason employee-event-reason"><span>{selectedEvent.tone === "attention" ? "Почему требует внимания" : "Почему отмечено"}</span><p>{typesetRussian(selectedEvent.explanation)}</p></div>
                  </>
                ) : <div className="evidence-detail__empty">Событий за выбранный период нет.</div>}
              </div>
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}

// NORYX: the access center saves through the backend (/api/v1/access/...); with mock data it stays local as before
const accessApiBase = import.meta.env.VITE_DATA_SOURCE === "backend" ? (import.meta.env.VITE_API_BASE_URL ?? "") : "";
async function accessCall<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${accessApiBase}/v1/access${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Vedenix-Request": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message ?? `Ошибка ${response.status}`);
  return payload.data as T;
}

function ProfilePage({ snapshot, theme, activeTab, onTabChange, onThemeChange }: { snapshot: AccessCenterSnapshot; theme: Theme; activeTab: ProfileViewId; onTabChange: (tab: ProfileViewId) => void; onThemeChange: (theme: Theme) => void }) {
  const [users, setUsers] = useState<AccessUser[]>(snapshot.users);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(snapshot.organizations[0]?.id ?? "");
  const initialOrganizationUsers = snapshot.users.filter((user) => user.organizationId === (snapshot.organizations[0]?.id ?? ""));
  const [selectedUserId, setSelectedUserId] = useState(initialOrganizationUsers[0]?.id ?? "");
  const [dirty, setDirty] = useState(false);
  const [displayName, setDisplayName] = useState(() => [...snapshot.internalAdmins, ...snapshot.users].find((user) => user.id === snapshot.currentUserId)?.displayName ?? "");
  const [profileDirty, setProfileDirty] = useState(false);
  const [applicationDirty, setApplicationDirty] = useState(false);
  const [startSection, setStartSection] = useState<PrimaryNavigationId>("overview");
  const [rememberContext, setRememberContext] = useState(true);
  const [liveUpdates, setLiveUpdates] = useState(true);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [mobileAccessDetailOpen, setMobileAccessDetailOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState<AccessRoleId>("manager");
  const [newUserAllLocations, setNewUserAllLocations] = useState(false);
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [issuedPassword, setIssuedPassword] = useState<{ name: string; login: string; password: string } | null>(null);
  const currentUser = [...snapshot.internalAdmins, ...snapshot.users].find((user) => user.id === snapshot.currentUserId) ?? snapshot.internalAdmins[0];
  const selectedOrganization = snapshot.organizations.find((organization) => organization.id === selectedOrganizationId) ?? snapshot.organizations[0];
  const organizationUsers = users.filter((user) => user.organizationId === selectedOrganizationId);
  const selectedUser = organizationUsers.find((user) => user.id === selectedUserId) ?? organizationUsers[0];
  const knownLocations = selectedOrganization?.locationLabels ?? [];

  useEffect(() => {
    setDirty(false);
  }, [activeTab, selectedOrganizationId, selectedUserId]);

  useEffect(() => {
    if (activeTab !== "access") setMobileAccessDetailOpen(false);
  }, [activeTab]);

  useEffect(() => {
    const firstUser = users.find((user) => user.organizationId === selectedOrganizationId);
    if (firstUser && !users.some((user) => user.id === selectedUserId && user.organizationId === selectedOrganizationId)) setSelectedUserId(firstUser.id);
  }, [selectedOrganizationId, selectedUserId, users]);

  const updateSelectedUser = (updater: (user: AccessUser) => AccessUser) => {
    setUsers((current) => current.map((user) => user.id === selectedUserId ? updater(user) : user));
    setDirty(true);
  };

  const changeRole = (roleId: AccessRoleId) => {
    const role = snapshot.roleOptions.find((option) => option.id === roleId);
    updateSelectedUser((user) => ({
      ...user,
      roleId,
      roleLabel: role?.label ?? user.roleLabel,
      permissions: user.permissions.map((permission) => ({
        ...permission,
        enabled: accessRoleDefaults[roleId].includes(permission.id),
        source: "role",
      })),
    }));
  };

  const togglePermission = (permission: AccessPermission) => {
    updateSelectedUser((user) => ({
      ...user,
      permissions: user.permissions.map((item) => item.id === permission.id ? {
        ...item,
        enabled: !item.enabled,
        source: accessRoleDefaults[user.roleId].includes(item.id) === !item.enabled ? "role" : "override",
      } : item),
    }));
  };

  const setAllLocations = (allLocations: boolean) => {
    setIsLocationPickerOpen(false);
    updateSelectedUser((user) => ({
      ...user,
      allLocations,
      locationLabels: allLocations ? knownLocations : user.locationLabels.filter((location) => knownLocations.includes(location)).slice(0, 1),
    }));
  };

  const toggleLocation = (location: string) => {
    updateSelectedUser((user) => {
      const exists = user.locationLabels.includes(location);
      const nextLocations = exists ? user.locationLabels.filter((item) => item !== location) : [...user.locationLabels, location];
      return { ...user, allLocations: false, locationLabels: nextLocations.length > 0 ? nextLocations : [location] };
    });
  };

  const sectionPermissions = selectedUser?.permissions.filter((permission) => permission.group === "sections") ?? [];
  const sensitivePermissions = selectedUser?.permissions.filter((permission) => permission.group === "sensitive") ?? [];
  const visiblePermissions = selectedUser?.permissions.filter((permission) => permission.enabled) ?? [];
  const roleDescription = snapshot.roleOptions.find((option) => option.id === selectedUser?.roleId)?.description;
  const canEdit = snapshot.canManageAccess && Boolean(selectedUser);
  const clientRoleOptions = snapshot.roleOptions.filter((role) => role.id !== "superadmin");
  const selectedLocationsCount = selectedUser?.locationLabels.length ?? 0;
  const selectedLocationsLabel = selectedLocationsCount === 1 ? "1 точка выбрана" : selectedLocationsCount < 5 ? `${selectedLocationsCount} точки выбраны` : `${selectedLocationsCount} точек выбрано`;

  const openAddUser = () => {
    setNewUserName("");
    setNewUserRole("manager");
    setNewUserAllLocations(false);
    setIsAddingUser(true);
  };

  const addUser = async () => {
    const displayName = newUserName.trim();
    if (!displayName || !selectedOrganization) return;
    if (accessApiBase) {
      setAccessBusy(true); setAccessError(null);
      try {
        const result = await accessCall<{ user: AccessUser; login: string; temporaryPassword: string }>("POST", "/users", { displayName, roleId: newUserRole });
        setUsers((current) => [...current, result.user]);
        setSelectedUserId(result.user.id);
        setIsAddingUser(false);
        setIssuedPassword({ name: displayName, login: result.login, password: result.temporaryPassword });
      } catch (error) {
        setAccessError(error instanceof Error ? error.message : "Не удалось добавить пользователя");
      } finally {
        setAccessBusy(false);
      }
      return;
    }
    const role = clientRoleOptions.find((option) => option.id === newUserRole) ?? clientRoleOptions[0];
    const permissionTemplate = snapshot.users.find((user) => user.organizationId === selectedOrganization.id)?.permissions ?? [];
    const user: AccessUser = {
      id: `user-${Date.now()}`,
      organizationId: selectedOrganization.id,
      displayName,
      contextLabel: newUserAllLocations ? "Клиент · вся сеть" : "Клиент · одна точка",
      roleId: role.id,
      roleLabel: role.label,
      status: "active",
      statusLabel: "Активен",
      organizationLabel: selectedOrganization.label,
      locationLabels: newUserAllLocations ? knownLocations : knownLocations.slice(0, 1),
      allLocations: newUserAllLocations,
      lastSeenLabel: "Доступ ещё не использован",
      updatedLabel: "Добавлен сейчас",
      permissions: permissionTemplate.map((permission) => ({
        ...permission,
        enabled: accessRoleDefaults[role.id].includes(permission.id),
        source: "role",
      })),
    };
    setUsers((current) => [...current, user]);
    setSelectedUserId(user.id);
    setIsAddingUser(false);
  };

  const saveSelectedUser = async () => {
    if (!selectedUser) return;
    if (!accessApiBase) { setDirty(false); return; }
    setAccessBusy(true); setAccessError(null);
    try {
      const result = await accessCall<{ user: AccessUser }>("PATCH", `/users/${encodeURIComponent(selectedUser.id)}`, {
        roleId: selectedUser.roleId,
        status: selectedUser.status,
        permissions: selectedUser.permissions.map((permission) => ({ id: permission.id, enabled: permission.enabled })),
      });
      if (result.user) setUsers((current) => current.map((user) => user.id === result.user.id ? result.user : user));
      setDirty(false);
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Не удалось сохранить");
    } finally {
      setAccessBusy(false);
    }
  };

  const issueNewPassword = async () => {
    if (!selectedUser || !accessApiBase) return;
    if (!window.confirm(`Выдать ${selectedUser.displayName} новый временный пароль? Старый перестанет работать.`)) return;
    setAccessBusy(true); setAccessError(null);
    try {
      const result = await accessCall<{ login: string; temporaryPassword: string }>("POST", `/users/${encodeURIComponent(selectedUser.id)}/password`);
      setIssuedPassword({ name: selectedUser.displayName, login: result.login, password: result.temporaryPassword });
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Не удалось выдать пароль");
    } finally {
      setAccessBusy(false);
    }
  };

  const resetSelectedUser = () => {
    const originalUser = snapshot.users.find((user) => user.id === selectedUserId);
    if (originalUser) {
      setUsers((current) => current.map((user) => user.id === selectedUserId ? {
        ...originalUser,
        permissions: originalUser.permissions.map((permission) => ({ ...permission })),
      } : user));
    }
    setDirty(false);
  };

  const scrollProfileToTop = () => {
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".main-content")?.scrollTo({ top: 0, behavior: "auto" }));
  };

  const closeMobileAccessDetail = () => {
    if (dirty && !window.confirm("Отменить несохранённые изменения?")) return;
    if (dirty) resetSelectedUser();
    setIsLocationPickerOpen(false);
    setMobileAccessDetailOpen(false);
    scrollProfileToTop();
  };

  const changeProfileTab = (tab: ProfileViewId) => {
    if (tab === activeTab) return;
    if (activeTab === "access" && dirty && !window.confirm("Отменить несохранённые изменения?")) return;
    if (activeTab === "access" && dirty) resetSelectedUser();
    onTabChange(tab);
  };

  return (
    <section className="profile-page" aria-labelledby="profile-page-title">
      <header className="profile-page__header">
        <h1 id="profile-page-title">Профиль</h1>
        <Button variant="text" onClick={() => { window.location.href = "/logout"; }}>Выйти</Button>
      </header>

      <div className="profile-page__workspace">
        <nav className="profile-page__nav" aria-label="Разделы профиля">
          <InteractiveRow className={activeTab === "account" ? "profile-page__nav-item profile-page__nav-item--active" : "profile-page__nav-item"} onClick={() => changeProfileTab("account")} aria-current={activeTab === "account" ? "page" : undefined}><UserRound size={16} /><span><strong>Аккаунт</strong><small>Личные данные и безопасность</small></span></InteractiveRow>
          <InteractiveRow className={activeTab === "access" ? "profile-page__nav-item profile-page__nav-item--active" : "profile-page__nav-item"} onClick={() => changeProfileTab("access")} aria-current={activeTab === "access" ? "page" : undefined}><ShieldCheck size={16} /><span><strong>Доступы</strong><small>Клиенты, роли и разрешения</small></span></InteractiveRow>
          <InteractiveRow className={activeTab === "application" ? "profile-page__nav-item profile-page__nav-item--active" : "profile-page__nav-item"} onClick={() => changeProfileTab("application")} aria-current={activeTab === "application" ? "page" : undefined}><Sun size={16} /><span><strong>Интерфейс</strong><small>Тема и рабочий контекст</small></span></InteractiveRow>
        </nav>

        <div className={`profile-page__content profile-page__content--${activeTab}`}>

          {activeTab === "account" && currentUser && (
            <section className="access-profile">
              <header className="access-profile__hero">
                <span className="access-profile__avatar">{displayName.slice(0, 1)}</span>
                <div><span className="access-status-label access-status-label--active">{currentUser.statusLabel}</span><h3>{typesetRussian(displayName)}</h3><p>{typesetRussian(currentUser.roleLabel)} · был в системе {typesetRussian(currentUser.lastSeenLabel)}</p></div>
                <Button variant="primary" size="small" className="access-save" disabled={!profileDirty} onClick={() => setProfileDirty(false)}>Сохранить</Button>
              </header>

              <div className="profile-settings-grid">
                <section className="profile-settings-panel">
                  <header><div><h4>Личные данные</h4><p>То, как аккаунт отображается внутри VEDENIX</p></div></header>
                  <div className="profile-field"><label htmlFor="profile-display-name">Отображаемое имя</label><input id="profile-display-name" value={displayName} onChange={(event) => { setDisplayName(event.target.value); setProfileDirty(true); }} /></div>
                  <div className="profile-readonly-row"><span>Роль</span><strong>{currentUser.roleLabel}</strong></div>
                  <div className="profile-readonly-row"><span>Статус</span><strong>{currentUser.statusLabel}</strong></div>
                </section>

                <section className="profile-settings-panel">
                  <header><div><h4>Доступ и безопасность</h4><p>Текущая область доступа и активная сессия</p></div></header>
                  <div className="profile-readonly-row"><span>Область</span><strong>Все заведения и точки</strong></div>
                  <div className="profile-readonly-row"><span>Текущая сессия</span><strong>Этот браузер · сейчас</strong></div>
                  <div className="profile-readonly-row"><span>Способ входа</span><strong>Логин и пароль · сессия 90 дней</strong></div>
                </section>

                <section className="profile-settings-panel profile-settings-panel--wide">
                  <header><div><h4>Команда VEDENIX</h4><p>Внутренние суперадминистраторы с доступом ко всем заведениям</p></div><span>{snapshot.internalAdmins.length}</span></header>
                  <div className="profile-admin-list">{snapshot.internalAdmins.map((admin) => <article key={admin.id}><span className="access-user-row__avatar">{admin.displayName.slice(0, 1)}</span><span><strong>{typesetRussian(admin.displayName)}</strong><small>{typesetRussian(admin.roleLabel)}</small></span><em>{typesetRussian(admin.lastSeenLabel)}</em></article>)}</div>
                </section>
              </div>
            </section>
          )}

          {activeTab === "application" && (
            <section className="application-settings">
              <header className="application-settings__heading"><div><h3>Настройки приложения</h3><p>Интерфейс и рабочий контекст для этого аккаунта</p></div><Button variant="primary" size="small" className="access-save" disabled={!applicationDirty} onClick={() => setApplicationDirty(false)}>Сохранить</Button></header>
              <div className="application-settings__grid">
                <section className="profile-settings-panel">
                  <header><div><h4>Оформление</h4><p>Тема интерфейса применяется сразу</p></div></header>
                  <div className="profile-setting-row"><span><strong>Тема</strong><small>Внешний вид кабинета</small></span><SegmentedControl className="profile-segmented" ariaLabel="Тема интерфейса" value={theme} items={[{ id: "light", label: "Светлая" }, { id: "dark", label: "Тёмная" }]} itemClassName={(_, active) => active ? "profile-segmented__active" : undefined} onChange={(value) => { onThemeChange(value); setApplicationDirty(true); }} /></div>
                  <div className="profile-setting-row"><span><strong>Язык</strong><small>Язык интерфейса</small></span><strong>Русский</strong></div>
                  <div className="profile-setting-row"><span><strong>Часовой пояс</strong><small>Даты и события</small></span><strong>Москва · UTC+3</strong></div>
                </section>

                <section className="profile-settings-panel">
                  <header><div><h4>Экран при входе</h4><p>Куда возвращаться после авторизации</p></div></header>
                  <label className="profile-select-field"><span>Стартовый раздел</span><div><select value={startSection} onChange={(event) => { setStartSection(event.target.value as PrimaryNavigationId); setApplicationDirty(true); }}>{navigation.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><ChevronDown size={14} /></div></label>
                  <label className="profile-select-field"><span>Заведение по умолчанию</span><div><select><option>Чайная история</option></select><ChevronDown size={14} /></div></label>
                  <label className="profile-select-field"><span>Точка по умолчанию</span><div><select><option>Северный · Комарова</option></select><ChevronDown size={14} /></div></label>
                </section>

                <section className="profile-settings-panel profile-settings-panel--wide">
                  <header><div><h4>Поведение</h4><p>Как приложение восстанавливает контекст и обновляет данные</p></div></header>
                  <ToggleButton className="profile-toggle-row" checked={rememberContext} label="Запоминать последнее заведение и точку" description="Приоритетнее значений по умолчанию" onClick={() => { setRememberContext((value) => !value); setApplicationDirty(true); }} />
                  <ToggleButton className="profile-toggle-row" checked={liveUpdates} label="Обновлять данные в реальном времени" description="Без ручной перезагрузки дашборда" onClick={() => { setLiveUpdates((value) => !value); setApplicationDirty(true); }} />
                </section>
              </div>
            </section>
          )}

          {activeTab === "access" && selectedOrganization && (
            <div className={`access-management ${mobileAccessDetailOpen ? "access-management--detail" : ""}`}>
              <section className="access-organization-bar">
                <label><span>Заведение</span><div><select value={selectedOrganizationId} onChange={(event) => { setSelectedOrganizationId(event.target.value); setMobileAccessDetailOpen(false); }}>{snapshot.organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.label}</option>)}</select><ChevronDown size={14} /></div></label>
                <p><strong>{selectedOrganization.statusLabel}</strong><span>{organizationUsers.length} {ruPlural(organizationUsers.length, "пользователь", "пользователя", "пользователей")} · {knownLocations.length} {ruPlural(knownLocations.length, "точка", "точки", "точек")}</span></p>
              </section>

              <div className="access-center">
                <section className="access-user-panel" aria-label={`Пользователи ${selectedOrganization.label}`}>
                  <div className="access-panel-heading"><div><h3>Пользователи</h3><span>{organizationUsers.length}</span></div>{snapshot.canManageAccess && <Button variant="text" size="small" className="access-add-user" onClick={openAddUser}><UserPlus size={14} /><span>Добавить</span></Button>}</div>
                  <div className="access-user-list">
                    {organizationUsers.map((user) => (
                      <InteractiveRow key={user.id} className={`access-user-row ${user.id === selectedUser?.id ? "access-user-row--active" : ""}`} onClick={() => { setSelectedUserId(user.id); setMobileAccessDetailOpen(true); scrollProfileToTop(); }} aria-pressed={user.id === selectedUser?.id}>
                        <span className="access-user-row__avatar">{user.displayName.slice(0, 1)}</span>
                        <span className="access-user-row__copy"><strong>{typesetRussian(user.displayName)}</strong><small>{typesetRussian(user.roleLabel)}</small></span>
                        <span className={`access-status-dot access-status-dot--${user.status}`} title={user.statusLabel} />
                      </InteractiveRow>
                    ))}
                  </div>
                </section>

                {selectedUser && <section className="access-detail" aria-live="polite">
                  <Button variant="text" size="small" className="mobile-access-back" onClick={closeMobileAccessDetail}><ChevronLeft size={14} />Назад к пользователям</Button>
                  <header className="access-detail__header">
                    <div><span className={`access-status-label access-status-label--${selectedUser.status}`}>{selectedUser.statusLabel}</span><h3>{typesetRussian(selectedUser.displayName)}</h3><p>{typesetRussian(selectedUser.contextLabel)} · был в системе {typesetRussian(selectedUser.lastSeenLabel)}</p></div>
                    {canEdit && <Button variant="ghost" size="small" className="access-status-action" onClick={() => updateSelectedUser((user) => ({ ...user, status: user.status === "active" ? "paused" : "active", statusLabel: user.status === "active" ? "Приостановлен" : "Активен" }))}>{selectedUser.status === "active" ? "Приостановить" : "Возобновить"}</Button>}
                  </header>

                  <div className="access-scope-grid">
                    <article className="access-scope-card">
                      <span>Базовая роль</span>
                      <label className="access-role-select"><select value={selectedUser.roleId} disabled={!canEdit} onChange={(event) => changeRole(event.target.value as AccessRoleId)}>{clientRoleOptions.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}</select><ChevronDown size={14} /></label>
                      <small>{typesetRussian(roleDescription ?? "")}</small>
                    </article>
                    <article className="access-scope-card">
                      <span>Заведение</span><strong>{typesetRussian(selectedOrganization.label)}</strong><small>Доступ не выходит за пределы этого клиента</small>
                    </article>
                    <article className="access-scope-card access-scope-card--locations">
                      <div className="access-location-copy">
                        <span>Точки</span>
                        {selectedUser.allLocations
                          ? <p className="access-location-summary">{typesetRussian(knownLocations.join(" · "))}</p>
                          : <div className="access-location-picker"><button className="access-location-picker__trigger" onClick={() => setIsLocationPickerOpen((value) => !value)} disabled={!canEdit} aria-expanded={isLocationPickerOpen}><span>{selectedLocationsLabel}</span><ChevronDown size={14} /></button>{isLocationPickerOpen && <div className="access-location-menu">{knownLocations.map((location) => <button key={location} className={selectedUser.locationLabels.includes(location) ? "access-location--active" : ""} onClick={() => canEdit && toggleLocation(location)} disabled={!canEdit}><CheckCircle2 size={12} /><span>{typesetRussian(location)}</span></button>)}</div>}</div>}
                      </div>
                      <div className="access-scope-switch"><button className={selectedUser.allLocations ? "access-scope-switch__active" : ""} onClick={() => canEdit && setAllLocations(true)} disabled={!canEdit}>Вся сеть</button><button className={!selectedUser.allLocations ? "access-scope-switch__active" : ""} onClick={() => canEdit && setAllLocations(false)} disabled={!canEdit}>Выбранные</button></div>
                    </article>
                  </div>

                  <div className="access-permission-grid">
                    <AccessPermissionGroup title="Разделы" description="Какие части кабинета доступны" permissions={sectionPermissions} canEdit={canEdit} onToggle={togglePermission} />
                    <AccessPermissionGroup title="Чувствительные данные" description="Дополнительный доступ поверх разделов" permissions={sensitivePermissions} canEdit={canEdit} onToggle={togglePermission} />
                  </div>

                  <section className="access-summary"><div><h4>Что увидит пользователь</h4><p>{selectedOrganization.label} · {selectedUser.allLocations ? "вся сеть" : selectedUser.locationLabels.join(" · ")} · {visiblePermissions.length} разрешений</p></div><div className="access-summary__tokens">{visiblePermissions.map((permission) => <span key={permission.id}>{typesetRussian(permission.label)}</span>)}</div></section>
                  <footer className="access-detail__footer"><span>{dirty ? "Есть несохранённые изменения" : typesetRussian(selectedUser.updatedLabel)}</span>{canEdit && accessApiBase && <Button variant="ghost" size="small" disabled={accessBusy} onClick={issueNewPassword}>Новый пароль</Button>}{canEdit && <Button variant="primary" size="small" className="access-save" disabled={!dirty || accessBusy} onClick={saveSelectedUser}>{accessBusy ? "Сохраняем…" : "Сохранить изменения"}</Button>}</footer>
                  {accessError && <p className="loading-panel" role="alert">{typesetRussian(accessError)}</p>}
                  {issuedPassword && (
                    <section className="loading-panel" role="status" aria-live="polite">
                      <p><strong>{typesetRussian(`Доступ для ${issuedPassword.name}`)}</strong></p>
                      <p>Адрес: <strong>{window.location.host}</strong> · логин: <strong>{issuedPassword.login}</strong> · временный пароль: <strong>{issuedPassword.password}</strong></p>
                      <p>{typesetRussian("Передайте лично или по телефону. После закрытия пароль больше не показывается.")}</p>
                      <Button variant="text" onClick={() => setIssuedPassword(null)}>Готово, передал</Button>
                    </section>
                  )}
                </section>}
              </div>
            </div>
          )}
        </div>
      </div>

      {isAddingUser && selectedOrganization && (
        <>
          <button className="access-create-backdrop" onClick={() => setIsAddingUser(false)} aria-label="Закрыть добавление пользователя" />
          <section className="access-create-dialog" role="dialog" aria-modal="true" aria-labelledby="access-create-title">
            <header>
              <div><h2 id="access-create-title">Добавить пользователя</h2><p>{typesetRussian(selectedOrganization.label)}</p></div>
              <IconButton onClick={() => setIsAddingUser(false)} aria-label="Закрыть"><X size={18} /></IconButton>
            </header>
            <div className="access-create-form">
              <label><span>Имя пользователя</span><input autoFocus value={newUserName} onChange={(event) => setNewUserName(event.target.value)} placeholder="Например, Управляющий Северный" /></label>
              <label><span>Базовая роль</span><div><select value={newUserRole} onChange={(event) => setNewUserRole(event.target.value as AccessRoleId)}>{clientRoleOptions.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}</select><ChevronDown size={14} /></div></label>
              <div className="access-create-scope"><span>Первоначальный доступ</span><div className="access-scope-switch"><button className={newUserAllLocations ? "access-scope-switch__active" : ""} type="button" onClick={() => setNewUserAllLocations(true)}>Вся сеть</button><button className={!newUserAllLocations ? "access-scope-switch__active" : ""} type="button" onClick={() => setNewUserAllLocations(false)}>Одна точка</button></div><small>{newUserAllLocations ? typesetRussian(knownLocations.join(" · ")) : typesetRussian(knownLocations[0] ?? "Точки ещё не добавлены")}</small></div>
            </div>
            <footer><Button variant="ghost" className="access-create-cancel" onClick={() => setIsAddingUser(false)}>Отмена</Button><Button variant="primary" className="access-save" disabled={!newUserName.trim() || accessBusy} onClick={addUser}>{accessBusy ? "Добавляем…" : "Добавить пользователя"}</Button></footer>
          </section>
        </>
      )}
    </section>
  );
}

function AccessPermissionGroup({ title, description, permissions, canEdit, onToggle }: { title: string; description: string; permissions: AccessPermission[]; canEdit: boolean; onToggle: (permission: AccessPermission) => void }) {
  return (
    <section className="access-permission-group">
      <header><div><h4>{title}</h4><p>{description}</p></div><span>{permissions.filter((permission) => permission.enabled).length}/{permissions.length}</span></header>
      <div>{permissions.map((permission) => (
        <button key={permission.id} className="access-permission-row" onClick={() => canEdit && onToggle(permission)} disabled={!canEdit} aria-pressed={permission.enabled}>
          <span><strong>{typesetRussian(permission.label)}</strong><small>{permission.source === "override" ? "Изменено вручную" : "По базовой роли"}</small></span>
          <i className={`access-toggle ${permission.enabled ? "access-toggle--active" : ""}`}><b /></i>
        </button>
      ))}</div>
    </section>
  );
}

const journalCategoryLabels: Record<EventJournalCategory, string> = {
  service: "Сервис",
  shift: "Смена",
  sales: "Продажи",
  guest: "Гости",
};

const journalSourceFilters = [
  { id: "all", label: "Все источники" },
  { id: "audio", label: "Звук" },
  { id: "camera", label: "Камеры" },
  { id: "pos", label: "Касса" },
] as const;

function eventWord(count: number) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "событий";
  if (last === 1) return "событие";
  if (last >= 2 && last <= 4) return "события";
  return "событий";
}

function sourceMatches(event: EventJournalEvent, sourceId: string) {
  if (sourceId === "audio") return event.sourceLabel.includes("Звук");
  if (sourceId === "camera") return event.sourceLabel.includes("Камера");
  if (sourceId === "pos") return event.sourceLabel.includes("1С") || event.sourceLabel.includes("Касса") || event.receiptLabel.includes("Чек");
  return true;
}

function EventJournalDrawer({ snapshot, initialEventId, onEventChange, onClose }: { snapshot: EventJournalSnapshot; initialEventId: string; onEventChange: (eventId: string) => void; onClose: () => void }) {
  const dates = useMemo(() => Array.from(new Set(snapshot.events.map((event) => event.dateLabel))), [snapshot.events]);
  const employees = useMemo(() => Array.from(new Map(snapshot.events.map((event) => [event.employeeId, event.employeeLabel])).entries()), [snapshot.events]);
  const locations = useMemo(() => Array.from(new Map(snapshot.events.map((event) => [event.locationId, event.locationLabel])).entries()), [snapshot.events]);
  const categories = useMemo(() => Array.from(new Set(snapshot.events.map((event) => event.category))), [snapshot.events]);
  const [dateFilter, setDateFilter] = useState("all");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileEventDetailOpen, setMobileEventDetailOpen] = useState(Boolean(initialEventId));

  const filteredEvents = useMemo(() => snapshot.events.filter((event) => (
    (dateFilter === "all" || event.dateLabel === dateFilter)
    && (employeeFilter === "all" || event.employeeId === employeeFilter)
    && (categoryFilter === "all" || event.category === categoryFilter)
    && (locationFilter === "all" || event.locationId === locationFilter)
    && sourceMatches(event, sourceFilter)
  )), [categoryFilter, dateFilter, employeeFilter, locationFilter, snapshot.events, sourceFilter]);

  const [selectedEventId, setSelectedEventId] = useState(initialEventId || filteredEvents[0]?.id || "");
  const selectedEvent = filteredEvents.find((event) => event.id === selectedEventId) ?? filteredEvents[0];
  const hasActiveFilters = dateFilter !== "all" || employeeFilter !== "all" || categoryFilter !== "all" || sourceFilter !== "all" || locationFilter !== "all";
  const activeFilterCount = [dateFilter, employeeFilter, categoryFilter, sourceFilter, locationFilter].filter((value) => value !== "all").length;

  useEffect(() => {
    setSelectedEventId(initialEventId && snapshot.events.some((event) => event.id === initialEventId) ? initialEventId : snapshot.events[0]?.id ?? "");
    setMobileEventDetailOpen(Boolean(initialEventId));
  }, [initialEventId, snapshot.events]);

  useEffect(() => {
    if (!filteredEvents.some((event) => event.id === selectedEventId)) setSelectedEventId(filteredEvents[0]?.id ?? "");
  }, [filteredEvents, selectedEventId]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  const resetFilters = () => {
    setDateFilter("all");
    setEmployeeFilter("all");
    setCategoryFilter("all");
    setSourceFilter("all");
    setLocationFilter("all");
  };

  return (
    <>
      <button className="evidence-backdrop" onClick={onClose} aria-label="Закрыть журнал событий" />
      <aside className="employee-drawer journal-drawer" role="dialog" aria-modal="true" aria-labelledby="event-journal-title">
        <header className="employee-drawer__header journal-drawer__header">
          <div className="employee-drawer__identity">
            <span className="team-performance-row__avatar"><Clock3 size={16} /></span>
            <div><h2 id="event-journal-title">Журнал событий</h2><p>{snapshot.events.length} {eventWord(snapshot.events.length)} · {typesetRussian(snapshot.scope.organizationName)}</p></div>
          </div>
          <IconButton onClick={onClose} aria-label="Закрыть" autoFocus><X size={18} /></IconButton>
        </header>

        <div className={`journal-drawer__content ${mobileEventDetailOpen ? "journal-drawer__content--detail" : ""}`}>
          <Button variant="secondary" size="small" className="journal-filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((value) => !value)}>
            <ListFilter size={14} />
            Фильтры{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
            <ChevronDown className={filtersOpen ? "journal-filter-toggle__icon--open" : ""} size={14} />
          </Button>
          <button className={`journal-filter-scrim ${filtersOpen ? "journal-filter-scrim--open" : ""}`} onClick={() => setFiltersOpen(false)} aria-label="Закрыть фильтры" />
          <section className={`journal-filters ${filtersOpen ? "journal-filters--open" : ""}`} aria-label="Фильтры журнала событий">
            <header className="journal-filters__mobile-header"><div><span>Журнал событий</span><h3>Фильтры</h3></div><IconButton onClick={() => setFiltersOpen(false)} aria-label="Закрыть фильтры"><X size={18} /></IconButton></header>
            <div className="journal-filter-field journal-filter-field--global-context"><SelectField label="Дата" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}><option value="all">Все даты</option>{dates.map((date) => <option key={date} value={date}>{date}</option>)}</SelectField></div>
            <div className="journal-filter-field"><SelectField label="Сотрудник" value={employeeFilter} onChange={(event) => setEmployeeFilter(event.target.value)}><option value="all">Все сотрудники</option>{employees.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectField></div>
            <div className="journal-filter-field"><SelectField label="Тип события" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">Все типы</option>{categories.map((category) => <option key={category} value={category}>{journalCategoryLabels[category]}</option>)}</SelectField></div>
            <div className="journal-filter-field"><SelectField label="Источник" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>{journalSourceFilters.map((source) => <option key={source.id} value={source.id}>{source.label}</option>)}</SelectField></div>
            <div className="journal-filter-field journal-filter-field--global-context"><SelectField label="Точка" value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}><option value="all">Все точки</option>{locations.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectField></div>
            <Button variant="text" className="journal-filters__reset" onClick={resetFilters} disabled={!hasActiveFilters}>Сбросить</Button>
            <Button variant="primary" className="journal-filters__apply" onClick={() => setFiltersOpen(false)} fullWidth>Показать {filteredEvents.length} {eventWord(filteredEvents.length)}</Button>
          </section>

          <div className={`evidence-drawer__body employee-event-workspace journal-workspace ${mobileEventDetailOpen ? "mobile-event-detail-open" : ""}`}>
            <section className="evidence-list">
              <div className="evidence-list__heading"><h3>События</h3><span>{filteredEvents.length}</span></div>
              <div className="evidence-list__items">
                {filteredEvents.map((event) => (
                  <OperationalEventCard key={event.id} timeLabel={event.timeLabel} dateLabel={event.dateLabel} title={event.title} detail={`${event.employeeLabel} · ${event.detail}`} tone={event.tone} selected={mobileEventDetailOpen && selectedEvent?.id === event.id} onClick={() => { setFiltersOpen(false); setSelectedEventId(event.id); setMobileEventDetailOpen(true); onEventChange(event.id); }} />
                ))}
                {filteredEvents.length === 0 && <div className="journal-list-empty">По выбранным фильтрам событий нет.</div>}
              </div>
            </section>

            <section className="evidence-detail employee-event-detail" aria-live="polite">
              <MobileEventBackButton onClick={() => { setMobileEventDetailOpen(false); onEventChange(""); }} />
              {selectedEvent ? (
                <>
                  <header>
                    <span className={`employee-event-status employee-event-status--${selectedEvent.tone}`}>{selectedEvent.tone === "attention" ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}{typesetRussian(selectedEvent.statusLabel)}</span>
                    <h3>{typesetRussian(selectedEvent.title)}</h3>
                    <p>{typesetRussian(`${selectedEvent.dateLabel}, ${selectedEvent.timeLabel} · ${selectedEvent.categoryLabel}`)}</p>
                  </header>
                  <div className="evidence-facts journal-event-facts">
                    <div><UserRound size={14} /><span>Сотрудник<strong>{typesetRussian(selectedEvent.employeeLabel)}</strong></span></div>
                    <div><Camera size={14} /><span>Визит<strong>{typesetRussian(selectedEvent.visitLabel)}</strong></span></div>
                    <div><ReceiptText size={14} /><span>Касса<strong>{typesetRussian(selectedEvent.receiptLabel)}</strong></span></div>
                    <div><ScanSearch size={14} /><span>Источники<strong>{typesetRussian(selectedEvent.sourceLabel)}</strong></span></div>
                  </div>
                  <EventProofPanel key={selectedEvent.id} proofs={selectedEvent.proofs} quote={selectedEvent.evidence} context={{ visitLabel: selectedEvent.visitLabel, receiptLabel: selectedEvent.receiptLabel, sourceLabel: selectedEvent.sourceLabel }} />
                  <div className="evidence-reason employee-event-reason"><span>{selectedEvent.tone === "attention" ? "Почему требует внимания" : "Почему отмечено"}</span><p>{typesetRussian(selectedEvent.explanation)}</p></div>
                </>
              ) : <div className="evidence-detail__empty">Измените фильтры, чтобы увидеть события.</div>}
            </section>
          </div>
        </div>
      </aside>
    </>
  );
}

type CameraMode = "live" | "heatmap";

function CameraViewport({
  feed,
  mode,
  analyticsVisible,
  compact = false,
}: {
  feed: CamerasPageSnapshot["cameras"]["feeds"][number];
  mode: CameraMode;
  analyticsVisible: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`camera-viewport ${compact ? "camera-viewport--compact" : ""}`}>
      <img src={feed.previewSrc} alt="" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} onLoad={(event) => { event.currentTarget.style.visibility = "visible"; }} />
      <div className="camera-viewport__shade" aria-hidden="true" />
      {mode === "heatmap" && <div className="camera-heatmap" aria-hidden="true" />}
      {mode === "live" && analyticsVisible && (
        <div className="camera-detections" aria-label={`В кадре: ${feed.guests} гостей, ${feed.staff} сотрудников`}>
          {feed.guests > 0 && <span className="camera-detection camera-detection--guest"><i>Гость</i></span>}
          {feed.guests > 1 && <span className="camera-detection camera-detection--guest camera-detection--guest-second"><i>Гость</i></span>}
          {feed.staff > 0 && <span className="camera-detection camera-detection--staff"><i>Сотрудник</i></span>}
        </div>
      )}
      <div className="camera-viewport__topline">
        <span className={`camera-status camera-status--${feed.status}`}><i />{typesetRussian(feed.statusLabel)}</span>
        <span>{typesetRussian(feed.freshnessLabel)}</span>
      </div>
      <div className="camera-viewport__caption">
        <span><strong>{typesetRussian(feed.name)}</strong><small>{typesetRussian(feed.zoneLabel)}</small></span>
        {!compact && mode === "live" && <span className="camera-viewport__count">{feed.guests} гостя · {feed.staff} сотрудник</span>}
        {!compact && mode === "heatmap" && <span className="camera-viewport__count">Активность за выбранный период</span>}
      </div>
    </div>
  );
}

function Cameras({ snapshot }: { snapshot: CamerasPageSnapshot | null }) {
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [mode, setMode] = useState<CameraMode>("live");
  const [analyticsVisible, setAnalyticsVisible] = useState(false);

  useEffect(() => {
    if (!selectedCameraId && snapshot?.cameras.feeds[0]) setSelectedCameraId(snapshot.cameras.feeds[0].id);
  }, [selectedCameraId, snapshot]);

  if (!snapshot) return <div className="loading-panel">Загружаем камеры…</div>;

  const cameras = snapshot.cameras;
  const selected = cameras.feeds.find((feed) => feed.id === selectedCameraId) ?? cameras.feeds[0];
  const secondary = cameras.feeds.filter((feed) => feed.id !== selected.id);

  return (
    <div className="page cameras-page">
      <header className="overview-header cameras-page__header">
        <div className="overview-header__title">
          <span className="overview-header__context">Live-наблюдение</span>
          <h1>{typesetRussian("Камеры точки")}</h1>
        </div>
      </header>

      <section className="camera-command-bar" aria-label="Режим просмотра камер">
        <div className="camera-command-bar__summary">
          <strong>{cameras.liveCount} из {cameras.totalCount}</strong>
          <span>{typesetRussian("камер в эфире")}</span>
        </div>

        <SegmentedControl
          className={`camera-mode-switch camera-mode-switch--${mode}`}
          ariaLabel="Режим камеры"
          value={mode}
          onChange={setMode}
          itemClassName={(_, active) => active ? "camera-mode-switch__active" : undefined}
          items={[{ id: "live", label: "Live" }, { id: "heatmap", label: typesetRussian("Где находились гости") }]}
        />

        <div className="camera-command-bar__actions">
          {mode === "live" && (
            <Button variant="ghost" className={`camera-analytics-toggle ${analyticsVisible ? "camera-analytics-toggle--active" : ""}`} onClick={() => setAnalyticsVisible((value) => !value)} aria-pressed={analyticsVisible}>
              <span className="camera-analytics-toggle__track" aria-hidden="true"><i /></span>
              <span>{typesetRussian("Аналитика")}</span>
            </Button>
          )}
        </div>
      </section>

      <section className="camera-workspace" aria-label="Камеры выбранной точки">
        <article className="camera-primary">
          <CameraViewport feed={selected} mode={mode} analyticsVisible={analyticsVisible} />
        </article>
        <div className="camera-secondary-grid">
          {secondary.map((feed) => (
            <InteractiveRow className="camera-secondary" key={feed.id} onClick={() => setSelectedCameraId(feed.id)} aria-label={`Открыть камеру ${feed.name}`}>
              <CameraViewport feed={feed} mode={mode} analyticsVisible={analyticsVisible} compact />
            </InteractiveRow>
          ))}
        </div>
      </section>

      <nav className="camera-mobile-switcher" aria-label="Другие камеры">
        {secondary.map((feed) => (
          <InteractiveRow className="camera-mobile-preview" key={feed.id} onClick={() => setSelectedCameraId(feed.id)} aria-label={`Открыть камеру ${feed.name}`}>
            <CameraViewport feed={feed} mode={mode} analyticsVisible={false} compact />
          </InteractiveRow>
        ))}
      </nav>
    </div>
  );
}

function rubOrDash(value: number | null) {
  return value === null ? dash : formatRubles(value);
}

function formatRubles(value: number) {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
}

function ChartTooltip({ title, rows }: { title: string; rows: { label: string; value: string }[] }) {
  return (
    <span className="chart-tooltip" role="tooltip">
      <strong>{typesetRussian(title)}</strong>
      {rows.map((row) => <span key={`${row.label}-${row.value}`}><small>{typesetRussian(row.label)}</small><b>{row.value}</b></span>)}
    </span>
  );
}

function RevenueTrend({ values, labels, startLabel, endLabel }: { values: number[]; labels: string[]; startLabel: string; endLabel: string }) {
  const maximum = Math.max(...values, 1);
  const minimum = Math.min(...values, 0);
  const range = Math.max(maximum - minimum, 1);
  const coordinates = values.map((value, index) => {
    const x = values.length === 1 ? 50 : Math.round((index / (values.length - 1)) * 1000) / 10;
    const y = Math.round((86 - ((value - minimum) / range) * 70) * 10) / 10;
    return { x, y, value, label: labels[index] ?? `${index + 1}` };
  });
  const points = coordinates.map((point) => `${point.x},${point.y}`).join(" ");
  const area = `0,94 ${points} 100,94`;

  return (
    <div className="sales-revenue-chart" aria-label={`Динамика выручки: от ${startLabel} до ${endLabel}`}>
      <div className="sales-revenue-chart__canvas">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line className="sales-revenue-chart__guide" x1="0" y1="22" x2="100" y2="22" />
          <line className="sales-revenue-chart__guide" x1="0" y1="56" x2="100" y2="56" />
          <line className="sales-revenue-chart__guide" x1="0" y1="94" x2="100" y2="94" />
          <polygon className="sales-revenue-chart__area" points={area} />
          <polyline className="sales-revenue-chart__line" points={points} />
        </svg>
        {coordinates.map((point, index) => (
          <span
            className={`sales-revenue-point chart-hit ${index < 2 ? "chart-hit--start" : ""} ${index > coordinates.length - 3 ? "chart-hit--end" : ""}`}
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
            key={`${point.label}-${point.value}`}
            aria-label={`${point.label}: ${point.value} рублей`}
            role="img"
            tabIndex={0}
          >
            <i aria-hidden="true" />
            <ChartTooltip title={point.label} rows={[{ label: "Выручка", value: `${new Intl.NumberFormat("ru-RU").format(point.value)} ₽` }]} />
          </span>
        ))}
      </div>
      <div className="sales-revenue-chart__axis"><span>{typesetRussian(startLabel)}</span><span>{typesetRussian(endLabel)}</span></div>
    </div>
  );
}

function CategoryStack({ shares, categories, revenue, amounts, compact = false }: { shares: Record<string, number>; categories: { id: string; label: string }[]; revenue?: number; amounts?: Record<string, number>; compact?: boolean }) {
  const description = categories.map((category) => `${category.label} ${shares[category.id] ?? 0}%`).join(", ");

  return (
    <div className={`sales-category-stack ${compact ? "sales-category-stack--compact" : ""}`} aria-label={description}>
      <div className="sales-category-stack__bar">
        {categories.map((category, index) => {
          const share = shares[category.id] ?? 0;
          const amount = amounts?.[category.id] ?? (revenue ? Math.round((revenue * share) / 100) : null);
          return (
            <span className={`sales-category sales-category--${category.id} chart-hit ${index === 0 ? "chart-hit--start" : ""} ${index === categories.length - 1 ? "chart-hit--end" : ""}`} style={{ width: `${share}%` }} key={category.id} role="img" tabIndex={0} aria-label={`${category.label}: ${share}%${amount ? `, ${formatRubles(amount)}` : ""}`}>
              <ChartTooltip title={category.label} rows={[{ label: "Доля", value: `${share}%` }, ...(amount ? [{ label: "Выручка", value: formatRubles(amount) }] : [])]} />
            </span>
          );
        })}
      </div>
      {!compact && <div className="sales-category-stack__legend">{categories.map((category) => <span key={category.id}><i className={`sales-category sales-category--${category.id}`} />{typesetRussian(category.label)} <strong>{shares[category.id] ?? 0}%</strong></span>)}</div>}
    </div>
  );
}

function CategoryPie({ shares, categories, amounts }: { shares: Record<string, number>; categories: { id: string; label: string }[]; amounts?: Record<string, number> }) {
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  let cursor = 0;
  const slices = categories.map((category) => {
    const start = cursor;
    const end = cursor + (shares[category.id] ?? 0);
    cursor = end;
    const startAngle = -90 + start * 3.6;
    const endAngle = -90 + end * 3.6;
    const startPoint = { x: 50 + 47 * Math.cos((startAngle * Math.PI) / 180), y: 50 + 47 * Math.sin((startAngle * Math.PI) / 180) };
    const endPoint = { x: 50 + 47 * Math.cos((endAngle * Math.PI) / 180), y: 50 + 47 * Math.sin((endAngle * Math.PI) / 180) };
    return {
      ...category,
      share: shares[category.id] ?? 0,
      amount: amounts?.[category.id],
      path: `M 50 50 L ${startPoint.x} ${startPoint.y} A 47 47 0 ${end - start > 50 ? 1 : 0} 1 ${endPoint.x} ${endPoint.y} Z`,
    };
  });
  const description = categories.map((category) => `${category.label} ${shares[category.id] ?? 0}%`).join(", ");
  const activeCategory = slices.find((category) => category.id === activeCategoryId) ?? null;

  return (
    <div className="sales-category-pie" aria-label={description}>
      <svg viewBox="0 0 100 100" role="img" aria-label={description}>
        {slices.map((category) => (
          <path
            className={`sales-category-pie__slice sales-category-pie__slice--${category.id}`}
            d={category.path}
            key={category.id}
            tabIndex={0}
            aria-label={`${category.label}: ${category.share}%${category.amount ? `, ${formatRubles(category.amount)}` : ""}`}
            onMouseEnter={() => setActiveCategoryId(category.id)}
            onMouseLeave={() => setActiveCategoryId(null)}
            onFocus={() => setActiveCategoryId(category.id)}
            onBlur={() => setActiveCategoryId(null)}
          />
        ))}
      </svg>
      {activeCategory && (
        <div className="sales-category-pie__tooltip" aria-hidden="true">
          <strong>{typesetRussian(activeCategory.label)}</strong>
          <span>{activeCategory.share}%</span>
          {activeCategory.amount != null && <small>{formatRubles(activeCategory.amount)}</small>}
        </div>
      )}
    </div>
  );
}

function CategoryTrend({ points, categories }: { points: { label: string; revenue: number; share: Record<string, number> }[]; categories: { id: string; label: string }[] }) {
  const maximum = Math.max(...points.map((point) => point.revenue), 1);

  return (
    <div className="sales-category-history-chart" aria-label="Динамика выручки по категориям за 12 месяцев">
      <div className="sales-category-history-chart__bars">
        {points.map((point, index) => (
          <span className={`sales-category-month chart-hit ${index < 2 ? "chart-hit--start" : ""} ${index > points.length - 3 ? "chart-hit--end" : ""}`} key={point.label} role="img" tabIndex={0} aria-label={`${point.label}: ${formatRubles(point.revenue)}`}>
            <span className="sales-category-month__column" style={{ height: `${Math.max(18, Math.round((point.revenue / maximum) * 100))}%` }} aria-hidden="true">
              {categories.map((category) => <i className={`sales-category sales-category--${category.id}`} style={{ height: `${point.share[category.id] ?? 0}%` }} key={category.id} />)}
            </span>
            <span>{point.label}</span>
            <ChartTooltip title={point.label} rows={[{ label: "Выручка", value: formatRubles(point.revenue) }, ...categories.map((category) => ({ label: category.label, value: `${point.share[category.id] ?? 0}%` }))]} />
          </span>
        ))}
      </div>
      <div className="sales-category-history-chart__legend">
        {categories.map((category) => <span key={category.id}><i className={`sales-category sales-category--${category.id}`} />{typesetRussian(category.label)}</span>)}
      </div>
    </div>
  );
}

function LeverFrequencyChart({ newGuests, totalGuests }: { newGuests: number; totalGuests: number }) {
  const returning = Math.max(totalGuests - newGuests, 0);
  const newShare = Math.round((newGuests / Math.max(totalGuests, 1)) * 100);
  return (
    <div className="sales-lever-frequency" role="img" aria-label={`${totalGuests} гостей: ${newGuests} новых, ${returning} вернувшихся`}>
      <div className="sales-lever-primary"><strong>{new Intl.NumberFormat("ru-RU").format(totalGuests)}</strong><span>{typesetRussian("покупателей с картой за период")}</span></div>
      <div className="sales-lever-frequency__bar" aria-hidden="true"><i style={{ width: `${newShare}%` }} /><i style={{ width: `${100 - newShare}%` }} /></div>
      <div className="sales-lever-frequency__legend">
        <span><i /><small>{typesetRussian("Новые")}</small><strong>{newGuests} · {newShare}%</strong></span>
        <span><i /><small>{typesetRussian("Вернувшиеся")}</small><strong>{returning} · {100 - newShare}%</strong></span>
      </div>
    </div>
  );
}

function LeverReturnChart({ returnRate, retentionRate }: { returnRate: number; retentionRate: number }) {
  return (
    <div className="sales-lever-returns" role="img" aria-label={`Вернулись ${returnRate}%, удержание когорты ${retentionRate}%`}>
      <div className="sales-lever-return-row">
        <span>{typesetRussian("Вернулись")}</span><strong>{returnRate}%</strong>
        <i><b style={{ width: `${returnRate}%` }} /></i>
      </div>
      <div className="sales-lever-return-row">
        <span>{typesetRussian("Удержание когорты")}</span><strong>{retentionRate.toLocaleString("ru-RU")}%</strong>
        <i><b style={{ width: `${retentionRate}%` }} /></i>
      </div>
    </div>
  );
}

function LeverPurchaseChart({ median, largeChecks, totalChecks, threshold }: { median: number; largeChecks: number; totalChecks: number; threshold: number }) {
  const largeShare = Math.round((largeChecks / Math.max(totalChecks, 1)) * 100);
  return (
    <div className="sales-lever-purchase" role="img" aria-label={`Медианный чек ${formatRubles(median)}, ${largeChecks} крупных чеков из ${totalChecks}, порог ${formatRubles(threshold)}`}>
      <div className="sales-lever-purchase__metrics">
        <span><small>{typesetRussian("Медианный чек")}</small><strong>{formatRubles(median)}</strong></span>
        <span><small>{typesetRussian("Крупный чек от")}</small><strong>{formatRubles(threshold)}</strong></span>
      </div>
      <div className="sales-lever-purchase__share">
        <div><span>{typesetRussian("Крупные чеки")}</span><strong>{largeChecks} · {largeShare}%</strong></div>
        <i><b style={{ width: `${largeShare}%` }} /></i>
        <small>{typesetRussian(`${largeChecks} из ${totalChecks} чеков`)}</small>
      </div>
    </div>
  );
}

function Sales({ snapshot, periodId, onOpenEmployee }: { snapshot: SalesPageSnapshot | null; periodId: SalesPeriodId; onOpenEmployee: (employeeId: string) => void }) {
  if (!snapshot) return <div className="loading-panel">Загружаем продажи…</div>;

  const sales = snapshot.sales;
  const period = sales.periods.find((item) => item.id === periodId) ?? sales.periods[0];
  const relationshipMaximum = Math.max(period.recommendationAverageCheck ?? 0, period.baselineAverageCheck ?? 0, 1);
  const itemsMaximum = Math.max(period.upsellItemsPerCheck ?? 0, period.baselineItemsPerCheck ?? 0, 1);
  const loyaltyTotal = Math.max(period.loyaltyGuests, 1);
  const peakRevenue = Math.max(...period.revenueSeries);
  const peakRevenueIndex = period.revenueSeries.indexOf(peakRevenue);
  const peakRevenueLabel = period.revenueSeriesLabels[peakRevenueIndex] ?? period.seriesEndLabel;

  return (
    <div className="page sales-page">
      <header className="overview-header sales-page__header">
        <div className="overview-header__title">
          <span className="overview-header__context">Коммерческая аналитика</span>
          <h1>Продажи</h1>
        </div>
      </header>

      <section className="sales-overview-grid" aria-label="Главный результат продаж">
        <article className="sales-revenue-hero">
          <div className="sales-revenue-hero__heading">
            <div>
              <span>Выручка за период</span>
              <strong>{formatRubles(period.revenue)}</strong>
            </div>
            <p><b>{period.comparisonLabel.startsWith("нет") ? "" : signedPercent(period.revenueChange)}</b> {typesetRussian(period.comparisonLabel)}</p>
          </div>
          <RevenueTrend values={period.revenueSeries} labels={period.revenueSeriesLabels} startLabel={period.seriesStartLabel} endLabel={period.seriesEndLabel} />
          <div className="sales-revenue-hero__footer">
            <span>Пик <strong>{peakRevenueLabel} · {new Intl.NumberFormat("ru-RU").format(peakRevenue)} ₽</strong></span>
            {period.revenuePerVisitor !== null && <span>На посетителя <strong>{formatRubles(period.revenuePerVisitor)}</strong></span>}
          </div>
        </article>

        <div className="sales-result-rail">
          <article className="sales-result-card">
            <span>Чеки</span>
            <strong>{new Intl.NumberFormat("ru-RU").format(period.checks)}</strong>
            <small>{period.comparisonLabel.startsWith("нет") ? "" : signedPercent(period.checksChange)} {typesetRussian(period.comparisonLabel)}</small>
          </article>
          <article className="sales-result-card">
            <span>{typesetRussian("Средний чек")}</span>
            <strong>{formatRubles(period.averageCheck)}</strong>
            <small>{period.comparisonLabel.startsWith("нет") ? "" : signedPercent(period.averageCheckChange)} {typesetRussian(period.comparisonLabel)}</small>
          </article>
          <article className="sales-result-card">
            <span>{typesetRussian("Позиций в чеке")}</span>
            <strong>{naLocale(period.itemsPerCheck)}</strong>
            <small>{period.comparisonLabel.startsWith("нет") ? "" : `${period.itemsPerCheckChange >= 0 ? "+" : "−"}${Math.abs(period.itemsPerCheckChange).toLocaleString("ru-RU")}`} {typesetRussian(period.comparisonLabel)}</small>
          </article>
        </div>
      </section>

      <div className="sales-section-heading">
        <div><span>Факторы результата</span><h2>Что формирует выручку</h2></div>
      </div>

      <section className="sales-levers-panel" aria-label="Рычаги выручки">
        <div className="sales-levers-grid">
          <article className="sales-lever-card">
            <header><span>{typesetRussian("Частота")}</span></header>
            <LeverFrequencyChart newGuests={period.newGuests} totalGuests={period.totalGuests} />
          </article>
          <article className="sales-lever-card">
            <header><span>{typesetRussian("Возвращаемость клиентов")}</span></header>
            <LeverReturnChart returnRate={period.returnRate} retentionRate={period.retentionRate} />
          </article>
          <article className="sales-lever-card">
            <header><span>{typesetRussian("Размер покупки")}</span></header>
            <LeverPurchaseChart median={period.medianCheck} largeChecks={period.largeChecks} totalChecks={period.checks} threshold={period.largeCheckThreshold} />
          </article>
        </div>
      </section>

      <div className="sales-section-heading">
        <div><span>Товарный микс</span><h2>Что покупают гости</h2></div>
      </div>

      <section className="sales-product-grid">
        <article className="sales-mix-panel">
          <div className="panel-heading"><h2>{typesetRussian("Структура продаж")}</h2></div>
          <div className="sales-mix-composition">
            <div className="sales-mix-list">
              {sales.categories.map((category) => (
                <div className="sales-mix-row" key={category.id}>
                  <i className={`sales-category sales-category--${category.id}`} aria-hidden="true" />
                  <span><strong>{typesetRussian(category.label)}</strong><small>{formatRubles(category.revenue[periodId])}</small></span>
                  <strong>{category.share[periodId]}%</strong>
                </div>
              ))}
            </div>
            <CategoryPie
              shares={Object.fromEntries(sales.categories.map((category) => [category.id, category.share[periodId]]))}
              categories={sales.categories}
              amounts={Object.fromEntries(sales.categories.map((category) => [category.id, category.revenue[periodId]]))}
            />
          </div>
        </article>
        <article className="sales-category-history-panel">
          <div className="panel-heading">
            <div><h2>{typesetRussian("Динамика товарного микса")}</h2><span>{typesetRussian("По месяцам · данные с ноября 2026")}</span></div>
            <strong>{formatRubles(sales.categoryTrend.at(-1)?.revenue ?? 0)}</strong>
          </div>
          <CategoryTrend points={sales.categoryTrend} categories={sales.categories} />
        </article>
      </section>

      <div className="sales-section-heading">
        <div><span>Точки сети</span><h2>Где формируется результат</h2></div>
      </div>

      <section className="sales-location-cards" aria-label="Сравнение точек сети">
          {sales.locations.map((location) => {
            const revenue = location.revenue[periodId];
            const checks = location.checks[periodId];
            return (
              <article className={`sales-location-card ${location.id === snapshot.scope.locationId ? "sales-location-card--current" : ""}`} key={location.id}>
                <header><span><strong>{typesetRussian(location.name)}</strong></span>{location.id === snapshot.scope.locationId && <i>Текущая точка</i>}</header>
                <div className="sales-location-card__primary"><span>Выручка</span><strong>{formatRubles(revenue)}</strong></div>
                <div className="sales-location-card__metrics">
                  <span><small>Чеки</small><strong>{new Intl.NumberFormat("ru-RU").format(checks)}</strong></span>
                  <span><small>{typesetRussian("Средний чек")}</small><strong>{formatRubles(Math.round(revenue / checks))}</strong></span>
                  <span><small>{typesetRussian("Новые гости")}</small><strong>{new Intl.NumberFormat("ru-RU").format(location.newGuests[periodId])}</strong></span>
                  <span><small>{typesetRussian("Вернулись")}</small><strong>{location.returnRate[periodId]}%</strong></span>
                  <span><small>{typesetRussian("Удержание")}</small><strong>{location.retentionRate[periodId]}%</strong></span>
                  <span><small>{typesetRussian("Крупные чеки")}</small><strong>{new Intl.NumberFormat("ru-RU").format(location.largeChecks[periodId])}</strong></span>
                </div>
                <div className="sales-location-card__mix"><span>Структура выручки</span><CategoryStack shares={location.categoryShare[periodId]} categories={sales.categories} revenue={revenue} /></div>
              </article>
            );
          })}
      </section>

      <div className="sales-section-heading">
        <div><span>Операционная аналитика</span><h2>Почему меняется результат</h2></div>
      </div>

      <section className="sales-detail-grid">
        <article className="sales-loyalty-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Лояльность и возвращаемость")}</h2><span>{typesetRussian("Гости с картой · окно 30 дней")}</span></div></div>
          <div className="sales-loyalty-summary">
            <span><strong>{new Intl.NumberFormat("ru-RU").format(period.loyaltyGuests)}</strong><small>{typesetRussian("гостей с картой")}</small></span>
            <span><strong>{period.returnRate}%</strong><small>возвращаемость</small></span>
            <span><strong>{period.retentionRate}%</strong><small>{typesetRussian("удержание когорты")}</small></span>
          </div>
          <div className="sales-loyalty-split" role="img" aria-label={`${period.newGuests} новых и ${period.returningGuests} вернувшихся гостей`}>
            <div>
              <span style={{ width: `${Math.round((period.newGuests / loyaltyTotal) * 100)}%` }} />
              <span style={{ width: `${Math.round((period.returningGuests / loyaltyTotal) * 100)}%` }} />
            </div>
            <p><span><i />Новые <strong>{period.newGuests}</strong></span><span><i />Вернувшиеся <strong>{period.returningGuests}</strong></span></p>
          </div>
        </article>

        {period.recommendationAverageCheck !== null && (
        <article className="sales-relations-panel">
          <div className="service-section-heading"><div><h2>{typesetRussian("Рекомендация и чек")}</h2><span>{typesetRussian("Медианный чек продаж с личной рекомендацией и без неё")}</span></div></div>
          <div className="sales-relations-grid">
            <section className="sales-relation-card sales-relation-card--wide">
              <span>{typesetRussian("Рекомендация → медианный чек")}</span>
              <div className="sales-comparison-bars" aria-label={`Медианный чек с рекомендацией ${period.recommendationAverageCheck} рублей, без подтверждённой рекомендации ${period.baselineAverageCheck} рублей`}>
                <span><small>С рекомендацией</small><i><span className="chart-hit chart-hit--end" style={{ width: `${Math.round(((period.recommendationAverageCheck ?? 0) / relationshipMaximum) * 100)}%` }} /></i><strong>{rubOrDash(period.recommendationAverageCheck)}</strong></span>
                <span><small>{typesetRussian("Без подтверждения")}</small><i><span className="chart-hit chart-hit--end" style={{ width: `${Math.round(((period.baselineAverageCheck ?? 0) / relationshipMaximum) * 100)}%` }} /></i><strong>{rubOrDash(period.baselineAverageCheck)}</strong></span>
              </div>
            </section>
          </div>
        </article>
        )}
      </section>

      <div className="sales-section-heading">
        <div><span>Команда</span><h2>Кто создаёт выручку</h2></div>
      </div>

      <section className="sales-employees-panel">
        <div className="panel-heading"><h2>{typesetRussian("Продажи сотрудников")}</h2></div>
        <div className="sales-employee-list">
          {sales.employees.length === 0 && <div className="loading-panel">{typesetRussian("Сотрудники появятся, когда 1С отдаст продавца по каждому чеку")}</div>}
          {sales.employees.map((employee) => {
            const revenue = employee.revenue[periodId];
            const checks = employee.checks[periodId];
            return (
              <InteractiveRow
                className="sales-employee-row"
                key={employee.id}
                type="button"
                onClick={() => onOpenEmployee(employee.id)}
                aria-label={`Подробнее о ${employee.label}`}
              >
                <span className="sales-employee-row__identity"><strong>{typesetRussian(employee.label)}</strong><small>{typesetRussian(`${employee.attributionLabel} · ${employee.issueCount[periodId]} наруш.`)}</small></span>
                <span className="sales-employee-row__metric"><small>Выручка</small><strong>{formatRubles(revenue)}</strong></span>
                <span className="sales-employee-row__metric"><small>Чеки</small><strong>{new Intl.NumberFormat("ru-RU").format(checks)}</strong></span>
                <span className="sales-employee-row__metric"><small>{typesetRussian("Средний чек")}</small><strong>{formatRubles(Math.round(revenue / checks))}</strong></span>
                <span className="sales-employee-row__metric"><small>{typesetRussian("Позиций в чеке")}</small><strong>{naLocale(employee.itemsPerCheck[periodId])}</strong></span>
                <span className="sales-employee-row__metric"><small>{typesetRussian("Чек упомянут")}</small><strong>{na(employee.receiptOfferRate[periodId], "%")}</strong></span>
                <span className="sales-employee-row__metric"><small>{typesetRussian("Обслуживание")}</small><strong>{employee.averageServiceTime[periodId]}</strong></span>
                <span className="sales-employee-row__open">Подробнее <ChevronRight size={14} /></span>
              </InteractiveRow>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function caseWord(count: number) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "случаев";
  if (last === 1) return "случай";
  if (last >= 2 && last <= 4) return "случая";
  return "случаев";
}

function ServiceEvidenceDrawer({
  snapshot,
  context,
  onClose,
}: {
  snapshot: GuestServicePageSnapshot;
  context: EvidenceContext;
  onClose: () => void;
}) {
  const allCases = useMemo(
    () => snapshot.serviceQuality.evidenceCases.filter((item) => item.stageId === context.stageId),
    [context.stageId, snapshot.serviceQuality.evidenceCases],
  );
  const dates = useMemo(() => Array.from(new Set(allCases.map((item) => item.dateLabel))), [allCases]);
  const [selectedDate, setSelectedDate] = useState(dates[0] ?? "Сегодня");
  const cases = useMemo(() => allCases.filter((item) => item.dateLabel === selectedDate), [allCases, selectedDate]);
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id ?? "");
  const [mobileEventDetailOpen, setMobileEventDetailOpen] = useState(false);

  useEffect(() => {
    const nextDate = dates[0] ?? "Сегодня";
    setSelectedDate(nextDate);
    setSelectedCaseId(allCases.find((item) => item.dateLabel === nextDate)?.id ?? "");
    setMobileEventDetailOpen(false);
  }, [allCases, dates]);

  useEffect(() => {
    setSelectedCaseId(cases[0]?.id ?? "");
    setMobileEventDetailOpen(false);
  }, [cases]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  const selectedCase = cases.find((item) => item.id === selectedCaseId) ?? cases[0];
  const selectedProofs = useMemo<TeamEmployeeEventProof[]>(() => {
    if (!selectedCase) return [];
    const proofs: TeamEmployeeEventProof[] = [
      { id: `${selectedCase.id}-audio`, kind: "audio", label: "Расшифровка", meta: `диалог ${selectedCase.durationLabel}`, content: "Фрагмент расшифровки, на котором основано событие." },
    ];
    if (selectedCase.sourceLabel.toLowerCase().includes("камера")) proofs.push({ id: `${selectedCase.id}-image`, kind: "image", label: "Кадр камеры", meta: selectedCase.visitLabel, content: "Кадр подтверждает связанный визит и присутствие в зоне обслуживания." });
    proofs.push({ id: `${selectedCase.id}-data`, kind: "data", label: "Связанные данные", meta: selectedCase.sourceLabel, content: `${selectedCase.visitLabel} · ${selectedCase.receiptLabel}` });
    return proofs;
  }, [selectedCase]);

  return (
    <>
      <button className="evidence-backdrop" onClick={onClose} aria-label="Закрыть подтверждения" />
      <aside className="evidence-drawer" role="dialog" aria-modal="true" aria-labelledby="evidence-title">
        <header className="evidence-drawer__header">
          <div>
            <h2 id="evidence-title">{typesetRussian(context.title)}</h2>
            <p>{typesetRussian(`${snapshot.scope.locationName} · ${cases.length} ${caseWord(cases.length)}`)}</p>
          </div>
          <div className="unified-drawer__actions"><DateNavigator dates={dates} value={selectedDate} onChange={setSelectedDate} /><IconButton className="evidence-drawer__close" onClick={onClose} aria-label="Закрыть" autoFocus><X size={18} /></IconButton></div>
        </header>

        <div className={`evidence-drawer__body employee-event-workspace ${mobileEventDetailOpen ? "mobile-event-detail-open" : ""}`}>
          <section className="employee-event-list" aria-label="Список событий">
              {cases.map((item) => (
                <OperationalEventCard
                  key={item.id}
                  timeLabel={item.timeLabel}
                  dateLabel={item.dateLabel}
                  title={item.ruleLabel}
                  detail={`${item.employeeLabel} · ${item.durationLabel}`}
                  tone="attention"
                  selected={item.id === selectedCase?.id}
                  onClick={() => { setSelectedCaseId(item.id); setMobileEventDetailOpen(true); }}
                />
              ))}
          </section>

          <section className="employee-event-detail" aria-live="polite">
            <MobileEventBackButton onClick={() => setMobileEventDetailOpen(false)} />
            {selectedCase ? (
              <>
                <header>
                  <span className="employee-event-status employee-event-status--attention"><AlertTriangle size={12} />Требует внимания</span>
                  <h3>{typesetRussian(selectedCase.ruleLabel)}</h3>
                  <p>{typesetRussian(`${selectedCase.dateLabel}, ${selectedCase.timeLabel} · диалог ${selectedCase.durationLabel}`)}</p>
                </header>

                <div className="evidence-facts service-event-facts">
                  <div><UserRound size={14} /><span>Сотрудник<strong>{typesetRussian(selectedCase.employeeLabel)}</strong></span></div>
                  <div><Camera size={14} /><span>Визит<strong>{typesetRussian(selectedCase.visitLabel)}</strong></span></div>
                  <div><ReceiptText size={14} /><span>Касса<strong>{typesetRussian(selectedCase.receiptLabel)}</strong></span></div>
                  <div><ScanSearch size={14} /><span>Источники<strong>{typesetRussian(selectedCase.sourceLabel)}</strong></span></div>
                </div>

                <EventProofPanel
                  key={selectedCase.id}
                  proofs={selectedProofs}
                  quote={selectedCase.excerpt}
                  context={{ visitLabel: selectedCase.visitLabel, receiptLabel: selectedCase.receiptLabel, sourceLabel: selectedCase.sourceLabel }}
                />

                <div className="evidence-reason employee-event-reason">
                  <span>Почему требует внимания</span>
                  <p>{typesetRussian(selectedCase.explanation)}</p>
                </div>
              </>
            ) : (
              <div className="evidence-detail__empty">За выбранную дату событий нет.</div>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}

function ModulePlaceholder({ title }: { title: string }) {
  return (
    <div className="page page--placeholder">
      <p className="eyebrow">Следующий модуль</p>
      <h1>{title}</h1>
      <p>{typesetRussian("Раздел уже включён в навигационную архитектуру. Его рабочие состояния собираются следующим этапом.")}</p>
    </div>
  );
}
