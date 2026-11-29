import { type FormEvent, useId, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Button } from "./components/ui";

type AuthScreenProps = {
  onAuthenticated: () => void;
};

type AuthView = "login" | "recovery";

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const emailId = useId();
  const passwordId = useId();
  const [view, setView] = useState<AuthView>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [recoverySent, setRecoverySent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function post(path: string, body: Record<string, string>) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Vedenix-Request": "1" },
      body: JSON.stringify(body),
    });
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError("Введите логин и пароль.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await post("/api/v1/auth/login", { login: email.trim(), password });
      if (response.ok) {
        onAuthenticated();
        return;
      }
      setError(response.status === 429 ? "Слишком много попыток. Подождите минуту и попробуйте снова." :
        response.status === 401 ? "Неверный логин или пароль." : "Сервер не принял вход. Попробуйте ещё раз.");
    } catch {
      setError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  async function submitRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!email.trim()) {
      setError("Введите логин или рабочую почту.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await post("/api/v1/auth/recovery", { login: email.trim() });
      setRecoverySent(true);
    } catch {
      setError("Нет связи с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  function changeView(next: AuthView) {
    setView(next);
    setError("");
    setRecoverySent(false);
  }

  return (
    <main className="auth-screen">
      <section className="auth-brand" aria-label="О сервисе VEDENIX">
        <img className="auth-brand__logo" src="/brand/vedenix-white.svg" alt="VEDENIX" />
        <div className="auth-brand__content">
          <p>Камеры, звук, касса и&nbsp;события команды<br />собраны в&nbsp;единую картину.</p>
          <h1>Видеть больше.<br />Управлять <em>точнее.</em></h1>
        </div>
      </section>

      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-panel__inner">
          <Button className="auth-site-back" variant="ghost" size="small" onClick={() => window.location.assign("https://vedenix.app")}>
            <ArrowLeft size={16} aria-hidden="true" /> На сайт
          </Button>

          {view === "login" ? (
            <>
              <header className="auth-heading">
                <h2 id="auth-title">Вход в систему</h2>
                <p>Если у&nbsp;вас ещё нет аккаунта,<br className="auth-heading__mobile-break" /> обратитесь к&nbsp;менеджеру VEDENIX.</p>
              </header>

              <form className="auth-form" onSubmit={submitLogin} noValidate>
                <label className="auth-field" htmlFor={emailId}>
                  <span className="auth-field__control">
                    <UserRound size={18} aria-hidden="true" />
                    <input
                      id={emailId}
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete="username"
                      aria-label="Логин"
                      placeholder="Логин"
                      value={email}
                      onChange={(event) => { setEmail(event.target.value); setError(""); }}
                      autoFocus
                    />
                  </span>
                </label>

                <label className="auth-field" htmlFor={passwordId}>
                  <span className="auth-field__control">
                    <LockKeyhole size={18} aria-hidden="true" />
                    <input
                      id={passwordId}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      aria-label="Пароль"
                      placeholder="Введите пароль"
                      value={password}
                      onChange={(event) => { setPassword(event.target.value); setError(""); }}
                    />
                    <button
                      className="auth-field__visibility"
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                </label>

                {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

                <button className="auth-submit" type="submit" disabled={busy} aria-busy={busy}>
                  {busy ? "Входим…" : "Войти"} <ArrowRight size={18} aria-hidden="true" />
                </button>

                <button className="auth-forgot" type="button" onClick={() => changeView("recovery")}>Забыли пароль?</button>
              </form>

            </>
          ) : (
            <>
              <button className="auth-back" type="button" onClick={() => changeView("login")}>
                <ArrowLeft size={18} aria-hidden="true" /> Вернуться ко входу
              </button>
              <header className="auth-heading">
                <span>Восстановление доступа</span>
                <h2 id="auth-title">Сбросить пароль</h2>
                <p>Передадим запрос администратору VEDENIX — он выдаст новый пароль.</p>
              </header>

              {recoverySent ? (
                <div className="auth-success" role="status">
                  <span><Mail size={20} aria-hidden="true" /></span>
                  <h3>Запрос отправлен</h3>
                  <p>Если логин <strong>{email}</strong> есть в&nbsp;системе, администратор свяжется с&nbsp;вами и&nbsp;выдаст новый пароль.</p>
                  <button type="button" onClick={() => changeView("login")}>Вернуться ко входу</button>
                </div>
              ) : (
                <form className="auth-form" onSubmit={submitRecovery} noValidate>
                  <label className="auth-field" htmlFor={emailId}>
                    <span className="auth-field__control">
                      <UserRound size={18} aria-hidden="true" />
                      <input
                        id={emailId}
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        autoComplete="username"
                        aria-label="Логин или рабочая почта"
                        placeholder="Логин или почта"
                        value={email}
                        onChange={(event) => { setEmail(event.target.value); setError(""); }}
                      />
                    </span>
                  </label>
                  {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
                  <button className="auth-submit" type="submit" disabled={busy} aria-busy={busy}>
                    {busy ? "Отправляем…" : "Отправить запрос"} <ArrowRight size={18} aria-hidden="true" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        <footer className="auth-footer">
          <span>© 2026 VEDENIX</span>
        </footer>
      </section>
    </main>
  );
}
