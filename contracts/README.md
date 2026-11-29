# VEDENIX backend contract

Исполняемый контракт frontend находится в:

- `src/data/contracts.ts` — UI-модели, `AnalyticsQuery`, `DashboardDataSource`;
- `src/data/dto.ts` — transport envelope и DTO общего контекста;
- `src/data/backend.ts` — endpoint map, сериализация query, ошибки и DTO → UI mapping;
- `src/data/mock.ts` — референсный источник данных с тем же интерфейсом.

## Режимы

По умолчанию приложение работает без backend:

```env
VITE_DATA_SOURCE=mock
```

Для интеграции:

```env
VITE_DATA_SOURCE=backend
VITE_API_BASE_URL=https://api.example.com
```

Frontend отправляет cookie с `credentials: include`. Секреты и service-токены нельзя помещать в `VITE_*`. Если хост использует короткоживущий пользовательский bearer-token, его нужно передать через `getAccessToken` при создании backend data source.

## Общий query

Каждый endpoint получает `organization_id`, `location_ids` (CSV или `all`), `date_from`, `date_to`, `timezone` и необязательные `cursor`, `limit`.

Пример: `?organization_id=tea-story&location_ids=north-komarova&date_from=2026-11-09&date_to=2026-11-09&timezone=Europe%2FMoscow`.

## Ответ

Успешный ответ всегда имеет `{ data, meta }`. `data.scope` использует snake_case, остальной payload соответствует типу конкретного snapshot из `contracts.ts`. `meta.request_id`, `generated_at`, `freshness` и `freshness_label` обязательны.

Ошибки имеют `{ error: { code, message, request_id?, details? } }`. Для неподключённого источника backend возвращает `404` и `code: SOURCE_NOT_CONFIGURED`; frontend отличает его от отсутствующей сущности.

Серверная реализация в публичный репозиторий не входит; здесь находятся только frontend-контракт и примеры transport-ответов.
