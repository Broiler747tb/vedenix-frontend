interface TelegramWebApp {
  ready(): void;
  expand(): void;
  colorScheme?: "light" | "dark";
  themeParams?: Record<string, string>;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function initializeTelegramShell() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return { isTelegram: false as const, colorScheme: undefined };

  webApp.ready();
  webApp.expand();

  return {
    isTelegram: true as const,
    colorScheme: webApp.colorScheme,
  };
}
