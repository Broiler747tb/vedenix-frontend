# VEDENIX frontend

Рабочий frontend новой админки. Он собирается отдельно от существующего NORYX-интерфейса и по умолчанию использует безопасные mock-данные.

## Запуск

```bash
npm install
npm run dev
```

Проверка production-сборки:

```bash
npm run build
```

## Граница интеграции

- UI-компоненты получают данные только через `src/data/index.ts`.
- Контракты находятся в `src/data/contracts.ts`.
- Mock-режим использует `src/data/mock.ts`; HTTP-режим уже реализован в `src/data/backend.ts`.
- Источник выбирается через `VITE_DATA_SOURCE=mock|backend`, адрес API — через `VITE_API_BASE_URL`.
- Каждый page-level запрос получает организацию, точки, период, timezone и сигнал отмены.
- Компоненты не должны обращаться к API напрямую.
- Авторизация Telegram должна проверять `initData` на backend; `initDataUnsafe` нельзя использовать как доказательство личности.

Контракты и примеры ответов находятся в `contracts/`. Серверная реализация, внутренняя инфраструктура и секреты не входят в этот репозиторий.

## Что уже есть

- React + TypeScript + Vite.
- Desktop shell со сворачиваемым левым меню.
- Mobile navigation drawer.
- Тёмная и светлая темы.
- Medeo Sans и Medeo Pixel Circle.
- Первый problem-first экран обзора.
- Browser mock mode и безопасная инициализация Telegram WebApp.

Это первый исполняемый каркас, а не финальный дизайн всех модулей.
