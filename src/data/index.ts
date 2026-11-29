import type { DashboardDataSource } from "./contracts";
import { createBackendDataSource } from "./backend";
import { mockDataSource } from "./mock";

const sourceMode = import.meta.env.VITE_DATA_SOURCE ?? "mock";

function resolveDataSource(): DashboardDataSource {
  if (sourceMode === "mock") return mockDataSource;
  if (sourceMode !== "backend") {
    throw new Error(`Неизвестный VITE_DATA_SOURCE: ${sourceMode}`);
  }
  if (!import.meta.env.VITE_API_BASE_URL) {
    throw new Error("Для VITE_DATA_SOURCE=backend требуется VITE_API_BASE_URL");
  }
  return createBackendDataSource({ baseUrl: import.meta.env.VITE_API_BASE_URL });
}

// Единственная точка выбора источника. Экранные компоненты не импортируют API-клиент.
export const dataSource: DashboardDataSource = resolveDataSource();
