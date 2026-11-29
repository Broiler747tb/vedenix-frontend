import type {
  AccessCenterSnapshot,
  AccessPermission,
  AccessRoleId,
  DataRequestOptions,
  CamerasPageSnapshot,
  DashboardDataSource,
  EventJournalCategory,
  EventJournalEvent,
  GuestServicePageSnapshot,
  OverviewPageSnapshot,
  SalesPageSnapshot,
  ServiceEvidenceCase,
  ShellSnapshot,
  TeamPageSnapshot,
} from "./contracts";

function resolveMock<T>(value: T, options?: DataRequestOptions): Promise<T> {
  if (options?.signal?.aborted) {
    return Promise.reject(new DOMException("The request was aborted", "AbortError"));
  }
  return Promise.resolve(value);
}

const accessRoleOptions: AccessCenterSnapshot["roleOptions"] = [
  { id: "superadmin", label: "Суперадминистратор VEDENIX", description: "Все клиенты, точки, данные и внутренние настройки." },
  { id: "owner", label: "Владелец клиента", description: "Вся организация клиента и выбранные чувствительные данные." },
  { id: "manager", label: "Управляющий", description: "Назначенные точки и операционные разделы." },
  { id: "observer", label: "Наблюдатель", description: "Ограниченный доступ только для просмотра." },
];

const permissionBlueprint = [
  { id: "overview", label: "Обзор", group: "sections" },
  { id: "guests", label: "Гости и сервис", group: "sections" },
  { id: "team", label: "Команда", group: "sections" },
  { id: "cameras", label: "Камеры", group: "sections" },
  { id: "sales", label: "Продажи", group: "sections" },
  { id: "journal", label: "Журнал событий", group: "sections" },
  { id: "live-video", label: "Live-видео", group: "sensitive" },
  { id: "evidence", label: "Доказательные фрагменты", group: "sensitive" },
  { id: "transcripts", label: "Тексты диалогов", group: "sensitive" },
  { id: "employee-names", label: "Имена и показатели сотрудников", group: "sensitive" },
  { id: "export", label: "Экспорт данных", group: "sensitive" },
  { id: "financials", label: "Финансовые показатели", group: "sensitive" },
] as const;

const roleDefaults: Record<AccessRoleId, string[]> = {
  superadmin: permissionBlueprint.map((permission) => permission.id),
  owner: ["overview", "guests", "team", "cameras", "sales", "journal", "live-video", "evidence", "employee-names", "financials"],
  manager: ["overview", "guests", "team", "cameras", "journal", "evidence", "employee-names"],
  observer: ["overview", "guests", "journal"],
};

function accessPermissions(roleId: AccessRoleId, overrides: Record<string, boolean> = {}): AccessPermission[] {
  return permissionBlueprint.map((permission) => ({
    ...permission,
    group: permission.group as AccessPermission["group"],
    enabled: permission.id in overrides ? overrides[permission.id] : roleDefaults[roleId].includes(permission.id),
    source: permission.id in overrides ? "override" : "role",
  }));
}

function journalCategory(title: string): { id: EventJournalCategory; label: string } {
  const normalized = title.toLocaleLowerCase("ru-RU");
  if (normalized.includes("смен") || normalized.includes("присутств") || normalized.includes("перерыв") || normalized.includes("опоздан") || normalized.includes("уход") || normalized.includes("точка открыта")) return { id: "shift", label: "Смена" };
  if (normalized.includes("рекомендац") || normalized.includes("чек") || normalized.includes("лояльност")) return { id: "sales", label: "Продажи" };
  if (normalized.includes("гост") || normalized.includes("визит")) return { id: "guest", label: "Гости" };
  return { id: "service", label: "Сервис" };
}

const evidenceBlueprints = [
  {
    stageId: "greeting",
    count: 2,
    ruleLabel: "Приветствие не зафиксировано",
    excerpt: "«Что будете заказывать?»",
    explanation: "Диалог начался сразу с вопроса о заказе. Приветствие до первой реплики сотрудника не обнаружено.",
  },
  {
    stageId: "needs",
    count: 9,
    ruleLabel: "Запрос гостя не уточнён",
    excerpt: "«Могу предложить молочный улун.»",
    explanation: "Рекомендация прозвучала до вопроса о предпочтениях, вкусе или желаемом формате напитка.",
  },
  {
    stageId: "recommendation",
    count: 6,
    ruleLabel: "Нет персональной рекомендации",
    excerpt: "«Всё меню перед вами, выбирайте.»",
    explanation: "После ответа гостя сотрудник не связал предложение с озвученными предпочтениями.",
  },
  {
    stageId: "additional",
    count: 10,
    ruleLabel: "Дополнительное предложение пропущено",
    excerpt: "«Тогда один чай, с вас 540 рублей.»",
    explanation: "Перед расчётом не обнаружено предложение дополнения к основному заказу.",
  },
  {
    stageId: "impression",
    count: 7,
    ruleLabel: "Впечатление гостя не уточнено",
    excerpt: "«Заказ готов, можете забирать.»",
    explanation: "После выдачи заказа сотрудник не уточнил впечатление или готовность гостя скорректировать напиток.",
  },
  {
    stageId: "loyalty",
    count: 11,
    ruleLabel: "Программа лояльности не предложена",
    excerpt: "«Если всё, с вас 640 рублей.»",
    explanation: "До завершения расчёта не обнаружено упоминание программы лояльности или вопрос о карте гостя.",
  },
  {
    stageId: "receipt",
    count: 7,
    ruleLabel: "Чек не предложен",
    excerpt: "«Оплата прошла, спасибо.»",
    explanation: "После успешной оплаты и до завершения диалога предложение бумажного или электронного чека не обнаружено.",
  },
  {
    stageId: "farewell",
    count: 3,
    ruleLabel: "Нет благодарности или прощания",
    excerpt: "«Готово.»",
    explanation: "После выдачи заказа не обнаружено благодарности, прощания или приглашения вернуться.",
  },
] as const;

function evidenceTime(stageIndex: number, caseIndex: number) {
  const totalMinutes = (18 * 60 + 42) - ((stageIndex * 47 + caseIndex * 13) % 480);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const serviceEvidenceCases: ServiceEvidenceCase[] = evidenceBlueprints.flatMap((blueprint, stageIndex) => (
  Array.from({ length: blueprint.count + 2 }, (_, caseIndex) => {
    const identified = (stageIndex + caseIndex) % 5 !== 4;
    const amount = 420 + ((stageIndex * 70 + caseIndex * 40) % 520);
    const dateLabel = caseIndex < blueprint.count ? "Сегодня" : caseIndex === blueprint.count ? "11 ноября" : "10 ноября";
    return {
      id: `${blueprint.stageId}-${dateLabel}-${caseIndex + 1}`,
      stageId: blueprint.stageId,
      dateLabel,
      timeLabel: evidenceTime(stageIndex, caseIndex),
      durationLabel: `01:${String(20 + ((stageIndex + caseIndex) * 7) % 40).padStart(2, "0")}`,
      employeeLabel: identified ? `Сотрудник №${((stageIndex + caseIndex) % 3) + 1}` : "Сотрудник не определён",
      ruleLabel: blueprint.ruleLabel,
      excerpt: blueprint.excerpt,
      explanation: blueprint.explanation,
      visitLabel: `Визит ${String(caseIndex + 1).padStart(2, "0")} · камера D5`,
      receiptLabel: caseIndex % 4 === 3 ? "Связанный чек не найден" : `Чек №${1840 + stageIndex * 20 + caseIndex} · ${amount} ₽`,
      sourceLabel: caseIndex % 3 === 0 ? "Звук + камера + 1С" : "Звук + камера",
    };
  })
));

type MockProductSnapshot = OverviewPageSnapshot
  & GuestServicePageSnapshot
  & TeamPageSnapshot
  & CamerasPageSnapshot
  & SalesPageSnapshot;

const snapshot: MockProductSnapshot = {
  scope: {
    organizationId: "tea-story",
    organizationName: "Чайная история",
    locationId: "north-komarova",
    locationName: "Северный · Комарова",
    periodLabel: "Сегодня",
  },
  freshness: "live",
  freshnessLabel: "Данные обновлены 1 мин назад",
  attention: [
    {
      id: "receipt-offer",
      severity: "critical",
      title: "Сотрудник не предлагает чек",
      description: "В 7 диалогах из 24 предложение чека не обнаружено.",
      metric: "29%",
      comparison: "+11 п.п. к вчера",
      locationName: "Северный · Комарова",
      coverage: "Проанализировано 24 из 31 диалога",
    },
    {
      id: "service-time",
      severity: "warning",
      title: "Обслуживание стало медленнее",
      description: "Медианное время обслуживания выросло в вечерний период.",
      metric: "4:18",
      comparison: "+56 сек к норме",
      locationName: "Северный · Комарова",
      coverage: "На основе 46 обслуживаний",
    },
  ],
  pulse: [
    {
      id: "guests",
      label: "Гости",
      value: "128",
      note: "За текущий день",
      trend: "up",
      trendLabel: "+8% к прошлому воскресенью",
      series: [8, 12, 9, 17, 22, 19, 27, 31, 24, 36, 42, 38],
    },
    {
      id: "service",
      label: "Среднее время обслуживания",
      value: "3:42",
      note: "46 обслуживаний",
      trend: "down",
      trendLabel: "+34 сек к целевому",
      targetValue: "3:08",
      series: [176, 194, 202, 188, 216, 222, 238, 258, 246, 272, 264, 258],
    },
    {
      id: "check-offer",
      label: "Предложили чек",
      value: "71%",
      note: "17 из 24 диалогов",
      trend: "down",
      trendLabel: "−11 п.п. ко вчера",
    },
  ],
  service: {
    analyzed: 24,
    total: 31,
    checkOffered: 17,
    checkMissed: 7,
    pending: 7,
    coverageLabel: "77% диалогов уже обработано",
  },
  serviceQuality: {
    requiredRate: 72,
    completedChecks: 138,
    totalChecks: 192,
    topIssueLabel: "Программа лояльности не предложена",
    topIssueCount: 11,
    checkOfferTrend: [78, 74, 76, 73, 79, 82, 71],
    stages: [
      { id: "greeting", label: "Приветствие", rate: 92, previousRate: 90, issues: 2, analyzed: 24 },
      { id: "needs", label: "Выявление запроса", rate: 63, previousRate: 71, issues: 9, analyzed: 24 },
      { id: "recommendation", label: "Персональная рекомендация", rate: 75, previousRate: 78, issues: 6, analyzed: 24 },
      { id: "additional", label: "Дополнительное предложение", rate: 58, previousRate: 66, issues: 10, analyzed: 24 },
      { id: "impression", label: "Проверка впечатления", rate: 71, previousRate: 68, issues: 7, analyzed: 24 },
      { id: "loyalty", label: "Программа лояльности", rate: 54, previousRate: 60, issues: 11, analyzed: 24 },
      { id: "receipt", label: "Предложение чека", rate: 71, previousRate: 82, issues: 7, analyzed: 24 },
      { id: "farewell", label: "Благодарность и прощание", rate: 88, previousRate: 84, issues: 3, analyzed: 24 },
    ],
    evidenceCases: serviceEvidenceCases,
  },
  guestFlow: {
    visitors: 128,
    comparisonPercent: 8,
    contactedVisitors: 122,
    servedVisitors: 116,
    linkedPurchases: 104,
    peakHourLabel: "16:00–17:00",
    peakGuests: 20,
    maxConcurrent: 9,
    maxConcurrentTimeLabel: "18:20",
    medianVisitLabel: "2 мин 20 сек",
    visitsWithoutContact: 6,
    contactRate: 95,
    waitingMinutesLabel: "19 мин",
    hourly: [
      { label: "10:00", arrivals: 8, present: 2 },
      { label: "11:00", arrivals: 12, present: 3 },
      { label: "12:00", arrivals: 9, present: 2 },
      { label: "13:00", arrivals: 14, present: 4 },
      { label: "14:00", arrivals: 18, present: 6 },
      { label: "15:00", arrivals: 16, present: 5 },
      { label: "16:00", arrivals: 20, present: 7 },
      { label: "17:00", arrivals: 17, present: 9 },
      { label: "18:00", arrivals: 14, present: 6 },
    ],
    durationBuckets: [
      { label: "До 1 минуты", count: 35, share: 27 },
      { label: "1–5 минут", count: 59, share: 46 },
      { label: "5–20 минут", count: 31, share: 24 },
      { label: "20–60 минут", count: 3, share: 3 },
      { label: "Более часа", count: 0, share: 0 },
    ],
    trend: [112, 118, 121, 116, 124, 119, 128],
    visits: [
      { id: "visit-128", arrivedAt: "18:42", departedAt: "18:46", durationLabel: "4 мин 12 сек", waitLabel: "34 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
      { id: "visit-127", arrivedAt: "18:36", departedAt: "18:39", durationLabel: "3 мин 08 сек", waitLabel: "21 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
      { id: "visit-126", arrivedAt: "18:31", departedAt: "18:33", durationLabel: "1 мин 46 сек", waitLabel: "—", outcomeLabel: "Ушёл без контакта", outcome: "left", sourceLabel: "Камера D5" },
      { id: "visit-125", arrivedAt: "18:24", departedAt: "18:30", durationLabel: "6 мин 12 сек", waitLabel: "2 мин 12 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
      { id: "visit-124", arrivedAt: "18:18", departedAt: "18:22", durationLabel: "4 мин 01 сек", waitLabel: "48 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
      { id: "visit-123", arrivedAt: "18:12", departedAt: "18:15", durationLabel: "2 мин 44 сек", waitLabel: "39 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
      { id: "visit-122", arrivedAt: "18:08", departedAt: "18:09", durationLabel: "58 сек", waitLabel: "—", outcomeLabel: "Ушёл без контакта", outcome: "left", sourceLabel: "Камера D5" },
      { id: "visit-121", arrivedAt: "18:03", departedAt: "18:07", durationLabel: "3 мин 52 сек", waitLabel: "17 сек", outcomeLabel: "Обслужен", outcome: "served", sourceLabel: "Камера D5 + звук" },
    ],
  },
  serviceCoverage: {
    applicableVisits: 31,
    speechDetected: 27,
    analyzedDialogs: 24,
    excludedVisits: 4,
    pendingDialogs: 3,
  },
  shift: {
    statusLabel: "Присутствие подтверждено",
    scheduleLabel: "План 10:00–22:00",
    firstSeenLabel: "На точке с 09:47",
    durationLabel: "8 ч 23 мин присутствия",
    breaksLabel: "1 перерыв · 27 мин",
    coverageLabel: "Камера D5 · стабильное покрытие",
    completionPercent: 70,
  },
  teamShifts: {
    statusLabel: "Сотрудник присутствовал к открытию",
    employeeLabel: "Сотрудник №3",
    scheduleLabel: "10:00–22:00",
    firstSeenLabel: "09:47",
    currentTimeLabel: "18:10",
    durationLabel: "8 ч 23 мин присутствия",
    breakLabel: "1 перерыв · 27 мин",
    presenceIntervals: [
      { startPercent: 2, endPercent: 35, kind: "present", label: "09:47–14:05" },
      { startPercent: 35, endPercent: 39, kind: "break", label: "14:05–14:32" },
      { startPercent: 39, endPercent: 67, kind: "present", label: "14:32–18:10" },
    ],
    period: {
      onTime: 6,
      total: 7,
      lateCount: 1,
      lateMinutes: 12,
      earlyCount: 1,
      earlyMinutes: 9,
      unstaffedMinutes: 42,
    },
    events: [
      { id: "shift-arrival", timeLabel: "09:47", title: "Присутствие подтверждено", detail: "За 13 мин до открытия", tone: "cold" },
      { id: "shift-opened", timeLabel: "09:49", title: "Точка открыта", detail: "За 11 мин до графика", tone: "cold" },
      { id: "shift-absence", timeLabel: "12:18", title: "Сотрудник отсутствовал", detail: "4 мин · рабочая зона без сотрудника", tone: "hot" },
      { id: "shift-return-short", timeLabel: "12:22", title: "Сотрудник вернулся", detail: "Присутствие снова подтверждено", tone: "cold" },
      { id: "shift-break", timeLabel: "14:05", title: "Начался перерыв", detail: "27 мин · в пределах нормы", tone: "neutral" },
      { id: "shift-return", timeLabel: "14:32", title: "Сотрудник вернулся", detail: "Присутствие подтверждено", tone: "cold" },
    ],
    history: [
      { id: "shift-today", dateLabel: "Сегодня", employeeLabel: "Сотрудник №3", scheduleLabel: "10:00–22:00", actualLabel: "09:47–сейчас", statusLabel: "Идёт по плану", status: "active" },
      { id: "shift-nov-8", dateLabel: "8 ноября", employeeLabel: "Сотрудник №2", scheduleLabel: "10:00–22:00", actualLabel: "10:12–22:03", statusLabel: "Опоздание 12 мин", status: "late" },
      { id: "shift-nov-7", dateLabel: "7 ноября", employeeLabel: "Сотрудник №1", scheduleLabel: "10:00–22:00", actualLabel: "09:56–21:51", statusLabel: "Ранний уход 9 мин", status: "early" },
      { id: "shift-nov-6", dateLabel: "6 ноября", employeeLabel: "Сотрудник №3", scheduleLabel: "10:00–22:00", actualLabel: "09:52–22:04", statusLabel: "По плану", status: "on-time" },
      { id: "shift-nov-5", dateLabel: "5 ноября", employeeLabel: "Сотрудник №2", scheduleLabel: "10:00–22:00", actualLabel: "09:49–22:01", statusLabel: "По плану", status: "on-time" },
    ],
    employees: [
      {
        id: "employee-3", label: "Сотрудник №3", shiftStatusLabel: "На смене сейчас", attributionLabel: "Лицо + кассовая сессия", revenue: 58240, checks: 49, itemsPerCheck: 2.6, receiptOfferRate: 86, averageServiceTime: "3:18", onTimeShiftRate: 86, issueCount: 1,
        dailySnapshots: [
          { dateLabel: "Сегодня", revenue: 58240, checks: 49, itemsPerCheck: 2.6, receiptOfferRate: 86, averageServiceTime: "3:18", onTimeShiftRate: 86, issueCount: 1 },
          { dateLabel: "8 ноября", revenue: 51680, checks: 45, itemsPerCheck: 2.4, receiptOfferRate: 91, averageServiceTime: "3:12", onTimeShiftRate: 100, issueCount: 0 },
        ],
        events: [
          { id: "employee-3-standard", tone: "positive", statusLabel: "Стандарт выполнен", dateLabel: "Сегодня", timeLabel: "18:55", title: "Гость обслужен по стандарту", detail: "Чек предложен · обслуживание 3:06", evidenceLabel: "Фрагмент диалога", evidence: "«Ваш чек нужен?»", explanation: "Обязательные этапы диалога выполнены, время обслуживания находится в пределах цели.", sourceLabel: "Звук + камера + 1С", visitLabel: "Визит 03 · камера D5", receiptLabel: "Чек №1943 · 1 120 ₽", proofs: [
            { id: "employee-3-standard-audio", kind: "audio", label: "Аудиофрагмент", meta: "00:18 · обезличено", content: "Реплика с предложением чека найдена перед завершением расчёта." },
            { id: "employee-3-standard-data", kind: "data", label: "Данные визита", meta: "Звук + камера + 1С", content: "Контакт 18:55:04–18:58:10 · чек закрыт в 18:58:12." },
          ] },
          { id: "employee-3-check", tone: "attention", statusLabel: "Требует внимания", dateLabel: "Сегодня", timeLabel: "18:42", title: "Чек не предложен", detail: "Диалог 01:34", evidenceLabel: "Обезличенный фрагмент", evidence: "«С вас 770 рублей.»", explanation: "До завершения расчёта предложение чека не обнаружено.", sourceLabel: "Звук + 1С", visitLabel: "Визит 01 · камера D5", receiptLabel: "Чек №1940 · 770 ₽", proofs: [
            { id: "employee-3-check-audio", kind: "audio", label: "Аудиофрагмент", meta: "01:34 · обезличено", content: "В доступном фрагменте предложение чека не обнаружено." },
            { id: "employee-3-check-data", kind: "data", label: "Данные кассы", meta: "Чек №1940", content: "Чек закрыт в 18:43:51 на сумму 770 ₽." },
          ] },
          { id: "employee-3-arrival", tone: "positive", statusLabel: "По плану", dateLabel: "Сегодня", timeLabel: "09:47", title: "Смена начата вовремя", detail: "За 13 минут до открытия", evidenceLabel: "Подтверждение присутствия", evidence: "Сотрудник присутствует в рабочей зоне с 09:47.", explanation: "Присутствие подтверждено до планового открытия точки в 10:00.", sourceLabel: "Камера + расписание", visitLabel: "Камера D5 · зона кассы", receiptLabel: "Кассовая сессия открыта в 09:49", proofs: [
            { id: "employee-3-arrival-frame", kind: "image", label: "Кадр камеры", meta: "09:47 · камера D5", content: "Присутствие сотрудника подтверждено в рабочей зоне." },
            { id: "employee-3-arrival-data", kind: "data", label: "Расписание", meta: "Смена 10:00–22:00", content: "Первое присутствие: 09:47 · кассовая сессия: 09:49." },
          ] },
          { id: "employee-3-history", tone: "positive", statusLabel: "Стандарт выполнен", dateLabel: "8 ноября", timeLabel: "17:36", title: "Все обязательные этапы выполнены", detail: "Диалог 02:18 · обслуживание 3:12", evidenceLabel: "Фрагмент диалога", evidence: "«Спасибо, будем рады видеть вас снова.»", explanation: "В диалоге подтверждены приветствие, рекомендация, предложение чека и прощание.", sourceLabel: "Звук + камера + 1С", visitLabel: "Визит 22 · камера D5", receiptLabel: "Чек №1908 · 980 ₽", proofs: [
            { id: "employee-3-history-audio", kind: "audio", label: "Аудиофрагмент", meta: "02:18 · обезличено", content: "Обязательные этапы диалога подтверждены в правильной последовательности." },
            { id: "employee-3-history-data", kind: "data", label: "Анализ диалога", meta: "8 из 8 этапов", content: "Все обязательные этапы отмечены как выполненные." },
          ] },
        ],
      },
      {
        id: "employee-2", label: "Сотрудник №2", shiftStatusLabel: "Последняя смена 8 ноября", attributionLabel: "Лицо + расписание + 1С", revenue: 47280, checks: 43, itemsPerCheck: 2.3, receiptOfferRate: 71, averageServiceTime: "4:06", onTimeShiftRate: 71, issueCount: 3,
        dailySnapshots: [
          { dateLabel: "8 ноября", revenue: 47280, checks: 43, itemsPerCheck: 2.3, receiptOfferRate: 71, averageServiceTime: "4:06", onTimeShiftRate: 71, issueCount: 3 },
          { dateLabel: "7 ноября", revenue: 50340, checks: 46, itemsPerCheck: 2.5, receiptOfferRate: 89, averageServiceTime: "3:26", onTimeShiftRate: 100, issueCount: 0 },
        ],
        events: [
          { id: "employee-2-good", tone: "positive", statusLabel: "Стандарт выполнен", dateLabel: "8 ноября", timeLabel: "19:04", title: "Персональная рекомендация принята", detail: "2 позиции добавлены в чек", evidenceLabel: "Фрагмент диалога", evidence: "«К этому чаю хорошо подойдёт жасминовая конфета.»", explanation: "Рекомендация сотрудника привела к добавлению позиции в чек.", sourceLabel: "Звук + 1С", visitLabel: "Визит 29 · камера D5", receiptLabel: "Чек №1901 · 1 280 ₽", proofs: [
            { id: "employee-2-good-audio", kind: "audio", label: "Аудиофрагмент", meta: "00:26 · обезличено", content: "Зафиксирована персональная рекомендация дополнительной позиции." },
            { id: "employee-2-good-data", kind: "data", label: "Состав чека", meta: "Чек №1901", content: "После рекомендации добавлены 2 позиции на 360 ₽." },
          ] },
          { id: "employee-2-service", tone: "attention", statusLabel: "Требует внимания", dateLabel: "8 ноября", timeLabel: "18:31", title: "Обслуживание дольше нормы", detail: "6:12 · превышение на 2:12", evidenceLabel: "Временная шкала визита", evidence: "Контакт начат в 18:31, расчёт завершён в 18:37.", explanation: "Продолжительность обслуживания превысила целевое значение точки.", sourceLabel: "Камера + 1С", visitLabel: "Визит 26 · камера D5", receiptLabel: "Чек №1897 · 920 ₽", proofs: [
            { id: "employee-2-service-frame", kind: "image", label: "Кадр визита", meta: "18:31 · камера D5", content: "Начало подтверждённого контакта с гостем." },
            { id: "employee-2-service-data", kind: "data", label: "Временная шкала", meta: "06:12", content: "Контакт 18:31:12–18:37:24 · цель точки 04:00." },
          ] },
          { id: "employee-2-loyalty", tone: "attention", statusLabel: "Требует внимания", dateLabel: "8 ноября", timeLabel: "16:08", title: "Программа лояльности не предложена", detail: "Диалог 01:22", evidenceLabel: "Обезличенный фрагмент", evidence: "«С вас 640 рублей.»", explanation: "До завершения расчёта не обнаружено упоминание программы лояльности или вопрос о карте гостя.", sourceLabel: "Звук + камера + 1С", visitLabel: "Визит 18 · камера D5", receiptLabel: "Чек №1884 · 640 ₽", proofs: [
            { id: "employee-2-loyalty-audio", kind: "audio", label: "Аудиофрагмент", meta: "01:22 · обезличено", content: "Вопрос о карте гостя и упоминание программы лояльности не обнаружены." },
            { id: "employee-2-loyalty-data", kind: "data", label: "Данные кассы", meta: "Чек №1884", content: "Чек закрыт в 16:09:34 на сумму 640 ₽." },
          ] },
          { id: "employee-2-late", tone: "attention", statusLabel: "Требует внимания", dateLabel: "8 ноября", timeLabel: "10:12", title: "Опоздание на смену", detail: "12 минут после начала графика", evidenceLabel: "Подтверждение присутствия", evidence: "Первое присутствие зафиксировано камерой в 10:12.", explanation: "По расписанию смена должна была начаться в 10:00.", sourceLabel: "Камера + расписание", visitLabel: "Камера D5 · зона кассы", receiptLabel: "Кассовая сессия открыта в 10:14", proofs: [
            { id: "employee-2-late-frame", kind: "image", label: "Кадр камеры", meta: "10:12 · камера D5", content: "Первое подтверждённое присутствие сотрудника в рабочей зоне." },
            { id: "employee-2-late-data", kind: "data", label: "План и факт", meta: "Опоздание 12 мин", content: "План: 10:00 · первое присутствие: 10:12 · касса: 10:14." },
          ] },
          { id: "employee-2-history", tone: "positive", statusLabel: "По плану", dateLabel: "7 ноября", timeLabel: "22:01", title: "Смена завершена без отклонений", detail: "Присутствие подтверждено до конца смены", evidenceLabel: "Подтверждение присутствия", evidence: "Сотрудник находился в рабочей зоне до 22:01.", explanation: "Начало, перерывы и завершение смены соответствуют графику.", sourceLabel: "Камера + расписание + 1С", visitLabel: "Камера D5 · зона кассы", receiptLabel: "Кассовая сессия закрыта в 22:02", proofs: [
            { id: "employee-2-history-frame", kind: "image", label: "Кадр камеры", meta: "22:01 · камера D5", content: "Присутствие сотрудника подтверждено в конце смены." },
            { id: "employee-2-history-data", kind: "data", label: "План и факт", meta: "Смена 10:00–22:00", content: "Фактическое присутствие: 09:52–22:01." },
          ] },
        ],
      },
      {
        id: "employee-1", label: "Сотрудник №1", shiftStatusLabel: "Последняя смена 7 ноября", attributionLabel: "Лицо + расписание + 1С", revenue: 42800, checks: 40, itemsPerCheck: 2.2, receiptOfferRate: 68, averageServiceTime: "4:24", onTimeShiftRate: 68, issueCount: 4,
        dailySnapshots: [
          { dateLabel: "7 ноября", revenue: 42800, checks: 40, itemsPerCheck: 2.2, receiptOfferRate: 68, averageServiceTime: "4:24", onTimeShiftRate: 68, issueCount: 4 },
          { dateLabel: "6 ноября", revenue: 45490, checks: 42, itemsPerCheck: 2.4, receiptOfferRate: 83, averageServiceTime: "3:38", onTimeShiftRate: 100, issueCount: 0 },
        ],
        events: [
          { id: "employee-1-positive", tone: "positive", statusLabel: "Положительное событие", dateLabel: "7 ноября", timeLabel: "20:06", title: "Гость вернулся за рекомендацией", detail: "Повторный визит в тот же день", evidenceLabel: "Связанные визиты", evidence: "Повторный чек содержит ранее рекомендованную позицию.", explanation: "Система связала повторный визит и покупку рекомендованной позиции.", sourceLabel: "Камера + 1С", visitLabel: "Визит 33 · камера D5", receiptLabel: "Чек №1829 · 690 ₽", proofs: [
            { id: "employee-1-positive-frame", kind: "image", label: "Кадр визита", meta: "20:06 · камера D5", content: "Повторный визит гостя подтверждён в зоне кассы." },
            { id: "employee-1-positive-data", kind: "data", label: "Связанные чеки", meta: "2 визита", content: "Рекомендованная позиция присутствует в повторном чеке." },
          ] },
          { id: "employee-1-service", tone: "attention", statusLabel: "Требует внимания", dateLabel: "7 ноября", timeLabel: "19:12", title: "Обслуживание дольше нормы", detail: "6:44 · превышение на 2:44", evidenceLabel: "Временная шкала визита", evidence: "Контакт начат в 19:12, расчёт завершён в 19:19.", explanation: "Продолжительность обслуживания превысила целевое значение точки.", sourceLabel: "Камера + 1С", visitLabel: "Визит 29 · камера D5", receiptLabel: "Чек №1824 · 1 120 ₽", proofs: [
            { id: "employee-1-service-frame", kind: "image", label: "Кадр визита", meta: "19:12 · камера D5", content: "Начало подтверждённого контакта с гостем." },
            { id: "employee-1-service-data", kind: "data", label: "Временная шкала", meta: "06:44", content: "Контакт 19:12:08–19:18:52 · цель точки 04:00." },
          ] },
          { id: "employee-1-loyalty", tone: "attention", statusLabel: "Требует внимания", dateLabel: "7 ноября", timeLabel: "18:06", title: "Программа лояльности не предложена", detail: "Диалог 01:41", evidenceLabel: "Обезличенный фрагмент", evidence: "«С вас 830 рублей.»", explanation: "В диалоге не обнаружен вопрос о карте гостя или предложение программы лояльности.", sourceLabel: "Звук + камера + 1С", visitLabel: "Визит 24 · камера D5", receiptLabel: "Чек №1817 · 830 ₽", proofs: [
            { id: "employee-1-loyalty-audio", kind: "audio", label: "Аудиофрагмент", meta: "01:41 · обезличено", content: "Упоминание программы лояльности не обнаружено." },
            { id: "employee-1-loyalty-data", kind: "data", label: "Данные кассы", meta: "Чек №1817", content: "Чек закрыт в 18:07:52 на сумму 830 ₽." },
          ] },
          { id: "employee-1-check", tone: "attention", statusLabel: "Требует внимания", dateLabel: "7 ноября", timeLabel: "17:24", title: "Чек не предложен", detail: "Диалог 01:18", evidenceLabel: "Обезличенный фрагмент", evidence: "«Итого 510 рублей.»", explanation: "Предложение чека не обнаружено до завершения расчёта.", sourceLabel: "Звук + 1С", visitLabel: "Визит 21 · камера D5", receiptLabel: "Чек №1811 · 510 ₽", proofs: [
            { id: "employee-1-check-audio", kind: "audio", label: "Аудиофрагмент", meta: "01:18 · обезличено", content: "Предложение чека не обнаружено до завершения расчёта." },
            { id: "employee-1-check-data", kind: "data", label: "Данные кассы", meta: "Чек №1811", content: "Чек закрыт в 17:25:31 на сумму 510 ₽." },
          ] },
          { id: "employee-1-early", tone: "attention", statusLabel: "Требует внимания", dateLabel: "7 ноября", timeLabel: "21:51", title: "Ранний уход", detail: "9 минут до конца смены", evidenceLabel: "Подтверждение присутствия", evidence: "Последнее присутствие сотрудника зафиксировано в 21:51.", explanation: "По расписанию смена должна была завершиться в 22:00.", sourceLabel: "Камера + расписание", visitLabel: "Камера D5 · зона кассы", receiptLabel: "Кассовая сессия закрыта в 21:53", proofs: [
            { id: "employee-1-early-frame", kind: "image", label: "Кадр камеры", meta: "21:51 · камера D5", content: "Последнее подтверждённое присутствие сотрудника в рабочей зоне." },
            { id: "employee-1-early-data", kind: "data", label: "План и факт", meta: "Ранний уход 9 мин", content: "План: до 22:00 · последнее присутствие: 21:51." },
          ] },
          { id: "employee-1-history", tone: "positive", statusLabel: "Стандарт выполнен", dateLabel: "6 ноября", timeLabel: "16:42", title: "Чек и программа лояльности предложены", detail: "Диалог 01:52 · обслуживание 3:28", evidenceLabel: "Фрагмент диалога", evidence: "«Карта гостя есть? Чек вам нужен?»", explanation: "Оба обязательных предложения обнаружены до завершения расчёта.", sourceLabel: "Звук + камера + 1С", visitLabel: "Визит 17 · камера D5", receiptLabel: "Чек №1762 · 730 ₽", proofs: [
            { id: "employee-1-history-audio", kind: "audio", label: "Аудиофрагмент", meta: "01:52 · обезличено", content: "Предложение программы лояльности и чека подтверждено." },
            { id: "employee-1-history-data", kind: "data", label: "Данные визита", meta: "Звук + камера + 1С", content: "Диалог связан с чеком №1762 на сумму 730 ₽." },
          ] },
        ],
      },
    ],
  },
  cameras: {
    liveCount: 3,
    totalCount: 3,
    recordingLabel: "Видео не записывается",
    feeds: [
      {
        id: "checkout",
        name: "Касса",
        zoneLabel: "Зона обслуживания",
        status: "live",
        statusLabel: "В эфире",
        freshnessLabel: "Кадр обновлён сейчас",
        previewSrc: "/cameras/mock-checkout-v1.png",
        guests: 2,
        staff: 1,
      },
      {
        id: "entrance",
        name: "Вход",
        zoneLabel: "Вход и очередь",
        status: "live",
        statusLabel: "В эфире",
        freshnessLabel: "1 сек назад",
        previewSrc: "/cameras/mock-entrance-v1.png",
        guests: 3,
        staff: 0,
      },
      {
        id: "hall",
        name: "Зал",
        zoneLabel: "Гостевая зона",
        status: "live",
        statusLabel: "В эфире",
        freshnessLabel: "2 сек назад",
        previewSrc: "/cameras/mock-hall-v1.png",
        guests: 4,
        staff: 1,
      },
    ],
  },
  sales: {
    sourceLabel: "1С",
    freshnessLabel: "Обновлено сейчас",
    periods: [
      {
        id: "today",
        label: "Сегодня",
        comparisonLabel: "к прошлому воскресенью",
        revenue: 148320,
        revenueChange: 8,
        checks: 132,
        checksChange: 5,
        averageCheck: 1124,
        averageCheckChange: 3,
        itemsPerCheck: 2.4,
        itemsPerCheckChange: 0.2,
        medianCheck: 780,
        largeChecks: 18,
        largeCheckThreshold: 2500,
        loyaltyGuests: 96,
        totalGuests: 164,
        newGuests: 31,
        returningGuests: 65,
        returnRate: 38,
        retentionRate: 42,
        revenuePerVisitor: 905,
        revenueSeries: [7, 11, 9, 16, 21, 18, 26, 31, 29, 38, 34, 42],
        revenueSeriesLabels: ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "сейчас"],
        seriesStartLabel: "10:00",
        seriesEndLabel: "сейчас",
        checksPerHundredVisitors: 81,
        linkedVisits: 104,
        recommendationAverageCheck: 1188,
        baselineAverageCheck: 1042,
        serviceSample: 38,
        upsellItemsPerCheck: 2.8,
        baselineItemsPerCheck: 2.1,
        unattendedVisits: 6,
        unattendedWithoutReceipt: 2,
      },
      {
        id: "week",
        label: "7 дней",
        comparisonLabel: "к предыдущим 7 дням",
        revenue: 963480,
        revenueChange: 6,
        checks: 884,
        checksChange: 4,
        averageCheck: 1090,
        averageCheckChange: 2,
        itemsPerCheck: 2.3,
        itemsPerCheckChange: 0.1,
        medianCheck: 760,
        largeChecks: 126,
        largeCheckThreshold: 2500,
        loyaltyGuests: 618,
        totalGuests: 1102,
        newGuests: 184,
        returningGuests: 434,
        returnRate: 37,
        retentionRate: 41,
        revenuePerVisitor: 872,
        revenueSeries: [118, 126, 121, 139, 133, 151, 176],
        revenueSeriesLabels: ["4 ноя", "5 ноя", "6 ноя", "7 ноя", "8 ноя", "9 ноя", "сегодня"],
        seriesStartLabel: "4 ноября",
        seriesEndLabel: "сегодня",
        checksPerHundredVisitors: 79,
        linkedVisits: 712,
        recommendationAverageCheck: 1164,
        baselineAverageCheck: 1038,
        serviceSample: 246,
        upsellItemsPerCheck: 2.7,
        baselineItemsPerCheck: 2.1,
        unattendedVisits: 42,
        unattendedWithoutReceipt: 15,
      },
      {
        id: "month",
        label: "30 дней",
        comparisonLabel: "к предыдущим 30 дням",
        revenue: 3874260,
        revenueChange: 11,
        checks: 3528,
        checksChange: 7,
        averageCheck: 1098,
        averageCheckChange: 4,
        itemsPerCheck: 2.3,
        itemsPerCheckChange: 0.2,
        medianCheck: 748,
        largeChecks: 512,
        largeCheckThreshold: 2500,
        loyaltyGuests: 1444,
        totalGuests: 1444,
        newGuests: 256,
        returningGuests: 1188,
        returnRate: 71,
        retentionRate: 41,
        revenuePerVisitor: 884,
        revenueSeries: [782, 846, 814, 906, 938, 1012, 1086, 1044, 1128, 1182],
        revenueSeriesLabels: ["12 окт", "15 окт", "18 окт", "21 окт", "24 окт", "27 окт", "30 окт", "2 ноя", "5 ноя", "сегодня"],
        seriesStartLabel: "12 октября",
        seriesEndLabel: "сегодня",
        checksPerHundredVisitors: 80,
        linkedVisits: 2860,
        recommendationAverageCheck: 1152,
        baselineAverageCheck: 1026,
        serviceSample: 982,
        upsellItemsPerCheck: 2.7,
        baselineItemsPerCheck: 2.0,
        unattendedVisits: 164,
        unattendedWithoutReceipt: 58,
      },
    ],
    locations: [
      {
        id: "north-komarova",
        name: "Северный · Комарова",
        coverageLabel: "Касса + операционные данные",
        revenue: { today: 148320, week: 963480, month: 3874260 },
        checks: { today: 132, week: 884, month: 3528 },
        newGuests: { today: 31, week: 184, month: 724 },
        returnRate: { today: 71, week: 70, month: 71 },
        retentionRate: { today: 41, week: 40, month: 41 },
        largeChecks: { today: 18, week: 126, month: 302 },
        categoryShare: {
          today: { ceremony: 19, cup: 39, food: 13, shop: 29 },
          week: { ceremony: 18, cup: 40, food: 12, shop: 30 },
          month: { ceremony: 19, cup: 39, food: 13, shop: 29 },
        },
      },
      {
        id: "cosmonauts",
        name: "Космонавтов",
        coverageLabel: "Только касса",
        revenue: { today: 126780, week: 842160, month: 3412940 },
        checks: { today: 118, week: 792, month: 3184 },
        newGuests: { today: 26, week: 166, month: 642 },
        returnRate: { today: 70, week: 69, month: 70 },
        retentionRate: { today: 39, week: 39, month: 39 },
        largeChecks: { today: 15, week: 108, month: 268 },
        categoryShare: {
          today: { ceremony: 22, cup: 22, food: 9, shop: 47 },
          week: { ceremony: 21, cup: 24, food: 9, shop: 46 },
          month: { ceremony: 22, cup: 22, food: 9, shop: 47 },
        },
      },
      {
        id: "komarova",
        name: "Комарова",
        coverageLabel: "Только касса",
        revenue: { today: 109440, week: 768320, month: 3098760 },
        checks: { today: 104, week: 724, month: 2868 },
        newGuests: { today: 22, week: 148, month: 586 },
        returnRate: { today: 68, week: 68, month: 69 },
        retentionRate: { today: 37, week: 38, month: 38 },
        largeChecks: { today: 12, week: 94, month: 246 },
        categoryShare: {
          today: { ceremony: 18, cup: 41, food: 9, shop: 32 },
          week: { ceremony: 18, cup: 40, food: 10, shop: 32 },
          month: { ceremony: 18, cup: 41, food: 9, shop: 32 },
        },
      },
    ],
    categories: [
      {
        id: "cup",
        label: "Стакан",
        revenue: { today: 62440, week: 404662, month: 1629160 },
        share: { today: 42, week: 42, month: 42 },
      },
      {
        id: "ceremony",
        label: "Церемония",
        revenue: { today: 24320, week: 158974, month: 639760 },
        share: { today: 16, week: 17, month: 17 },
      },
      {
        id: "food",
        label: "Еда",
        revenue: { today: 12680, week: 80562, month: 329180 },
        share: { today: 9, week: 8, month: 8 },
      },
      {
        id: "shop",
        label: "Магазин",
        revenue: { today: 48880, week: 319282, month: 1276160 },
        share: { today: 33, week: 33, month: 33 },
      },
    ],
    categoryTrend: [
      { label: "дек", revenue: 2840000, share: { ceremony: 18, cup: 36, food: 10, shop: 36 } },
      { label: "янв", revenue: 2720000, share: { ceremony: 17, cup: 38, food: 9, shop: 36 } },
      { label: "фев", revenue: 2630000, share: { ceremony: 19, cup: 37, food: 8, shop: 36 } },
      { label: "мар", revenue: 2960000, share: { ceremony: 20, cup: 39, food: 9, shop: 32 } },
      { label: "апр", revenue: 3040000, share: { ceremony: 18, cup: 40, food: 9, shop: 33 } },
      { label: "май", revenue: 2980000, share: { ceremony: 19, cup: 39, food: 8, shop: 34 } },
      { label: "июн", revenue: 2920000, share: { ceremony: 18, cup: 38, food: 9, shop: 35 } },
      { label: "июл", revenue: 2680000, share: { ceremony: 17, cup: 37, food: 10, shop: 36 } },
      { label: "авг", revenue: 3020000, share: { ceremony: 18, cup: 39, food: 9, shop: 34 } },
      { label: "сен", revenue: 3380000, share: { ceremony: 17, cup: 41, food: 8, shop: 34 } },
      { label: "окт", revenue: 3460000, share: { ceremony: 18, cup: 42, food: 8, shop: 32 } },
      { label: "ноя", revenue: 3573930, share: { ceremony: 17, cup: 41, food: 8, shop: 34 } },
    ],
    employees: [
      {
        id: "employee-3",
        label: "Сотрудник №3",
        attributionLabel: "Кассовая сессия",
        revenue: { today: 58240, week: 371860, month: 1486240 },
        checks: { today: 49, week: 336, month: 1328 },
        itemsPerCheck: { today: 2.6, week: 2.5, month: 2.5 },
        receiptOfferRate: { today: 86, week: 84, month: 82 },
        averageServiceTime: { today: "3:18", week: "3:26", month: "3:31" },
        issueCount: { today: 1, week: 5, month: 18 },
      },
      {
        id: "employee-2",
        label: "Сотрудник №2",
        attributionLabel: "Кассовая сессия",
        revenue: { today: 47280, week: 319440, month: 1294820 },
        checks: { today: 43, week: 298, month: 1194 },
        itemsPerCheck: { today: 2.3, week: 2.3, month: 2.2 },
        receiptOfferRate: { today: 71, week: 74, month: 76 },
        averageServiceTime: { today: "4:06", week: "3:58", month: "3:52" },
        issueCount: { today: 3, week: 14, month: 42 },
      },
      {
        id: "employee-1",
        label: "Сотрудник №1",
        attributionLabel: "Кассовая сессия",
        revenue: { today: 42800, week: 272180, month: 1093200 },
        checks: { today: 40, week: 250, month: 1006 },
        itemsPerCheck: { today: 2.2, week: 2.1, month: 2.1 },
        receiptOfferRate: { today: 68, week: 70, month: 72 },
        averageServiceTime: { today: "4:24", week: "4:12", month: "4:08" },
        issueCount: { today: 4, week: 18, month: 58 },
      },
    ],
  },
  liveLoad: {
    occupancy: 6,
    lastHour: 23,
    loadPercent: 62,
    statusLabel: "Умеренная",
  },
  recentEvents: [
    {
      id: "event-check-missed",
      timeLabel: "18:42",
      title: "Чек не предложен",
      detail: "Диалог 01:34",
      severity: "critical",
      sourceLabel: "Звук + 1С",
    },
    {
      id: "event-service-long",
      timeLabel: "18:31",
      title: "Обслуживание дольше нормы",
      detail: "6:12 · превышение на 2:12",
      severity: "warning",
      sourceLabel: "Камера D5",
    },
    {
      id: "event-service-ok",
      timeLabel: "18:24",
      title: "Стандарт обслуживания выполнен",
      detail: "Чек предложен · обслуживание 3:06",
      severity: "info",
      sourceLabel: "Звук + камера",
    },
    {
      id: "event-break-finished",
      timeLabel: "18:12",
      title: "Сотрудник вернулся после перерыва",
      detail: "Перерыв 27 мин · в пределах нормы",
      severity: "info",
      sourceLabel: "Камера D5",
    },
  ],
  sources: [
    { id: "camera", label: "Камера D5", statusLabel: "Онлайн", state: "online" },
    { id: "audio", label: "Звук", statusLabel: "Онлайн", state: "online" },
    { id: "sales", label: "1С", statusLabel: "В реальном времени", state: "online" },
  ],
};

const vedenixAdmins: AccessCenterSnapshot["internalAdmins"] = [
  {
    id: "vedenix-owner",
    organizationId: "vedenix",
    displayName: "Владелец продукта",
    contextLabel: "Команда VEDENIX",
    roleId: "superadmin",
    roleLabel: "Суперадминистратор VEDENIX",
    status: "active",
    statusLabel: "Активен",
    organizationLabel: "Все заведения",
    locationLabels: ["Все точки"],
    allLocations: true,
    lastSeenLabel: "Сейчас",
    updatedLabel: "Доступ создан владельцем продукта",
    permissions: accessPermissions("superadmin"),
  },
  {
    id: "vedenix-partner",
    organizationId: "vedenix",
    displayName: "Партнёр VEDENIX",
    contextLabel: "Технический владелец",
    roleId: "superadmin",
    roleLabel: "Суперадминистратор VEDENIX",
    status: "active",
    statusLabel: "Активен",
    organizationLabel: "Все заведения",
    locationLabels: ["Все точки"],
    allLocations: true,
    lastSeenLabel: "Сегодня, 16:48",
    updatedLabel: "Изменено владельцем продукта · 8 ноября",
    permissions: accessPermissions("superadmin"),
  },
];

const accessCenterSnapshot: AccessCenterSnapshot = {
  scope: snapshot.scope,
  freshness: snapshot.freshness,
  freshnessLabel: snapshot.freshnessLabel,
  currentUserId: "vedenix-owner",
  canManageAccess: true,
  roleOptions: accessRoleOptions,
  organizations: [
    {
      id: "tea-history",
      label: "Чайная история",
      statusLabel: "Подключено",
      locationLabels: ["Северный · Комарова", "Космонавтов", "Комарова"],
    },
  ],
  internalAdmins: vedenixAdmins,
  users: [
    {
      id: "tea-owner",
      organizationId: "tea-history",
      displayName: "Владелец «Чайной истории»",
      contextLabel: "Клиент · вся сеть",
      roleId: "owner",
      roleLabel: "Владелец клиента",
      status: "active",
      statusLabel: "Активен",
      organizationLabel: "Чайная история",
      locationLabels: ["Северный · Комарова", "Космонавтов", "Комарова"],
      allLocations: true,
      lastSeenLabel: "Сегодня, 12:24",
      updatedLabel: "Изменено партнёром VEDENIX · 10 ноября",
      permissions: accessPermissions("owner", { transcripts: true }),
    },
    {
      id: "tea-manager",
      organizationId: "tea-history",
      displayName: "Управляющий Северный",
      contextLabel: "Клиент · одна точка",
      roleId: "manager",
      roleLabel: "Управляющий",
      status: "active",
      statusLabel: "Активен",
      organizationLabel: "Чайная история",
      locationLabels: ["Северный · Комарова"],
      allLocations: false,
      lastSeenLabel: "Вчера, 20:16",
      updatedLabel: "Изменено партнёром VEDENIX · 10 ноября",
      permissions: accessPermissions("manager", { sales: true, financials: true }),
    },
    {
      id: "tea-observer",
      organizationId: "tea-history",
      displayName: "Наблюдатель",
      contextLabel: "Ограниченный просмотр",
      roleId: "observer",
      roleLabel: "Наблюдатель",
      status: "paused",
      statusLabel: "Приостановлен",
      organizationLabel: "Чайная история",
      locationLabels: ["Северный · Комарова"],
      allLocations: false,
      lastSeenLabel: "7 ноября, 18:40",
      updatedLabel: "Приостановлено владельцем продукта · 8 ноября",
      permissions: accessPermissions("observer"),
    },
  ],
};

function buildEventJournal(): EventJournalEvent[] {
  const overviewEvents: EventJournalEvent[] = snapshot.recentEvents.map((event) => {
    const category = journalCategory(event.title);
    const hasAudio = event.sourceLabel.includes("Звук");
    return {
      id: event.id,
      category: category.id,
      categoryLabel: category.label,
      employeeId: "employee-3",
      employeeLabel: "Сотрудник №3",
      locationId: snapshot.scope.locationId,
      locationLabel: snapshot.scope.locationName,
      tone: event.severity === "info" ? "positive" : "attention",
      statusLabel: event.severity === "info" ? "Подтверждено" : "Требует внимания",
      dateLabel: "Сегодня",
      timeLabel: event.timeLabel,
      title: event.title,
      detail: event.detail,
      evidenceLabel: hasAudio ? "Обезличенный фрагмент" : "Подтверждение события",
      evidence: hasAudio ? "«Фрагмент диалога доступен в подтверждении.»" : "Событие подтверждено данными наблюдения.",
      explanation: event.severity === "info" ? "Система подтвердила выполнение ожидаемого сценария." : "Зафиксировано отклонение от действующего операционного стандарта.",
      sourceLabel: event.sourceLabel,
      visitLabel: `Событие ${event.timeLabel} · камера D5`,
      receiptLabel: event.sourceLabel.includes("1С") ? "Связанный кассовый документ" : "Кассовая связь не требуется",
      proofs: [
        ...(hasAudio ? [{ id: `${event.id}-audio`, kind: "audio" as const, label: "Аудиофрагмент", meta: "00:24 · обезличено", content: `Фрагмент, на котором основано событие «${event.title}».` }] : []),
        { id: `${event.id}-data`, kind: "data" as const, label: "Данные события", meta: event.sourceLabel, content: `${event.title} · ${event.detail}.` },
      ],
    };
  });

  const employeeEvents: EventJournalEvent[] = snapshot.teamShifts.employees.flatMap((employee) => employee.events.map((event) => {
    const category = journalCategory(event.title);
    return {
      ...event,
      category: category.id,
      categoryLabel: category.label,
      employeeId: employee.id,
      employeeLabel: employee.label,
      locationId: snapshot.scope.locationId,
      locationLabel: snapshot.scope.locationName,
    };
  }));

  const shiftEvents: EventJournalEvent[] = snapshot.teamShifts.events.map((event) => {
    const category = journalCategory(event.title);
    return {
      id: event.id,
      category: category.id,
      categoryLabel: category.label,
      employeeId: "employee-3",
      employeeLabel: "Сотрудник №3",
      locationId: snapshot.scope.locationId,
      locationLabel: snapshot.scope.locationName,
      tone: event.tone === "hot" ? "attention" : event.tone === "cold" ? "positive" : "neutral",
      statusLabel: event.tone === "hot" ? "Требует внимания" : "Событие смены",
      dateLabel: "Сегодня",
      timeLabel: event.timeLabel,
      title: event.title,
      detail: event.detail,
      evidenceLabel: "Подтверждение присутствия",
      evidence: "Событие подтверждено камерой и временной шкалой смены.",
      explanation: "Событие сформировано по сопоставлению присутствия сотрудника с планом смены.",
      sourceLabel: "Камера D5 + расписание",
      visitLabel: "Камера D5 · зона кассы",
      receiptLabel: "Кассовая сессия сотрудника",
      proofs: [
        { id: `${event.id}-frame`, kind: "image", label: "Кадр камеры", meta: `${event.timeLabel} · камера D5`, content: "Присутствие сотрудника подтверждено в рабочей зоне." },
        { id: `${event.id}-data`, kind: "data", label: "Данные смены", meta: "Камера + расписание", content: `${event.title} · ${event.detail}.` },
      ],
    };
  });

  return [...overviewEvents, ...employeeEvents, ...shiftEvents];
}

export const mockDataSource: DashboardDataSource = {
  async getShell(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
    }, options);
  },
  async getOverview(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      attention: snapshot.attention,
      pulse: snapshot.pulse,
      service: snapshot.service,
      serviceQuality: snapshot.serviceQuality,
      shift: snapshot.shift,
      liveLoad: snapshot.liveLoad,
      recentEvents: snapshot.recentEvents,
      sources: snapshot.sources,
    }, options);
  },
  async getGuestService(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      service: snapshot.service,
      serviceQuality: snapshot.serviceQuality,
      guestFlow: snapshot.guestFlow,
      serviceCoverage: snapshot.serviceCoverage,
    }, options);
  },
  async getTeam(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      teamShifts: snapshot.teamShifts,
    }, options);
  },
  async getCameras(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      cameras: snapshot.cameras,
    }, options);
  },
  async getSales(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      sales: snapshot.sales,
    }, options);
  },
  async getEventJournal(_query, options) {
    return resolveMock({
      scope: snapshot.scope,
      freshness: snapshot.freshness,
      freshnessLabel: snapshot.freshnessLabel,
      events: buildEventJournal(),
    }, options);
  },
  async getAccessCenter(_query, options) {
    return resolveMock(accessCenterSnapshot, options);
  },
};
