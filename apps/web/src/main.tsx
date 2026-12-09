
import { useEffect, useState } from "preact/hooks";
import { render } from "preact";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "./lib/supabase";
import { C360_BRAND } from "./brand";
import { ManagerWorkspace } from "./manager-workspace";

type Mode = "signin" | "signup" | "forgot" | "reset";
type LayoutPreference = "auto" | "desktop" | "mobile";
type Country = { code: string; name: string };

const LAYOUT_STORAGE_KEY = "c360-layout-preference";

const styles = `
@import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@500;600;700;800&family=Inter:wght@400;500;600;700&display=swap');

:root {
  font-family: ${C360_BRAND.fonts.interface};
  color: ${C360_BRAND.colors.tacticalCharcoal};
  background: ${C360_BRAND.colors.chalkWhite};
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
}

button, input, select { font: inherit; }
button { cursor: pointer; }

.auth-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: ${C360_BRAND.colors.chalkWhite};
  color: ${C360_BRAND.colors.tacticalCharcoal};
}

.auth-topbar {
  min-height: 88px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 6%;
  border-bottom: 1px solid #dedfd6;
  background: #fff;
}

.auth-brand {
  display: flex;
  align-items: center;
  min-width: 0;
  text-decoration: none;
}

.auth-logo {
  display: block;
  width: clamp(190px, 28vw, 285px);
  max-width: 100%;
  height: auto;
  object-fit: contain;
  object-position: left center;
}

.auth-top-note {
  color: #777b70;
  font-size: 11px;
  text-align: right;
}

.auth-main {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 440px;
  max-width: 1320px;
  width: 100%;
  margin: 0 auto;
  padding: 64px 6%;
  gap: 8%;
  align-items: center;
}

.auth-intro { max-width: 590px; }

.auth-eyebrow {
  color: ${C360_BRAND.colors.fieldOlive};
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 2px;
  margin-bottom: 22px;
}

.auth-intro h1 {
  font-family: ${C360_BRAND.fonts.display};
  font-size: clamp(38px, 5vw, 62px);
  line-height: 1.08;
  letter-spacing: -1.8px;
  margin: 0 0 22px;
  font-weight: 800;
}

.auth-intro h1 span { color: ${C360_BRAND.colors.fieldOlive}; }

.auth-intro-copy {
  color: #777b70;
  font-size: 14px;
  line-height: 1.9;
  max-width: 450px;
  margin: 0;
}

.auth-principles {
  display: flex;
  gap: 28px;
  flex-wrap: wrap;
  margin-top: 43px;
}

.auth-principle {
  border-left: 2px solid ${C360_BRAND.colors.fieldOlive};
  padding-left: 12px;
}

.auth-principle strong {
  display: block;
  font-family: ${C360_BRAND.fonts.display};
  font-size: 13px;
  margin-bottom: 4px;
}

.auth-principle span { color: #85887e; font-size: 10px; }

.auth-card {
  width: 100%;
  background: #fff;
  border: 1px solid #dedfd6;
  border-top: 3px solid ${C360_BRAND.colors.fieldOlive};
  border-radius: 5px;
  padding: 32px;
}

.auth-card-heading {
  font-family: ${C360_BRAND.fonts.display};
  font-size: 25px;
  font-weight: 800;
  letter-spacing: -.5px;
  margin: 0 0 8px;
}

.auth-card-copy {
  color: #85887e;
  font-size: 12px;
  line-height: 1.7;
  margin: 0 0 24px;
}

.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: #f1f1e9;
  padding: 4px;
  border-radius: 4px;
  margin-bottom: 23px;
}

.auth-tab {
  border: 0;
  background: transparent;
  border-radius: 3px;
  padding: 11px 8px;
  color: #777b70;
  font-size: 11px;
  font-weight: 700;
}

.auth-tab.active {
  background: #fff;
  color: ${C360_BRAND.colors.tacticalCharcoal};
  box-shadow: 0 1px 4px rgba(0,0,0,.08);
}

.auth-field { margin-bottom: 17px; }

.auth-field label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  margin-bottom: 8px;
}

.auth-field input,
.auth-field select {
  width: 100%;
  height: 46px;
  border: 1px solid #d9dbd1;
  border-radius: 4px;
  padding: 0 12px;
  background: #fff;
  color: ${C360_BRAND.colors.tacticalCharcoal};
  outline: none;
  font-size: 12px;
}

.auth-field input:focus,
.auth-field select:focus {
  border-color: ${C360_BRAND.colors.fieldOlive};
  box-shadow: 0 0 0 3px rgba(104,123,80,.12);
}

.auth-field input::placeholder { color: #a9aaa1; }

.auth-field select:disabled {
  color: #92958b;
  cursor: wait;
}

.auth-field-hint {
  display: block;
  color: #92958b;
  font-size: 10px;
  line-height: 1.6;
  margin-top: 6px;
}

.auth-form-options {
  display: flex;
  justify-content: flex-end;
  margin: -2px 0 19px;
}

.auth-text-button, .auth-back-link {
  border: 0;
  background: none;
  color: ${C360_BRAND.colors.fieldOlive};
  padding: 0;
  font-size: 11px;
  font-weight: 700;
}

.auth-back-link { display: inline-block; margin-bottom: 20px; }

.auth-primary-button {
  width: 100%;
  min-height: 48px;
  border: 0;
  border-radius: 4px;
  background: ${C360_BRAND.colors.touchlineOrange};
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  transition: background .15s ease;
}

.auth-primary-button:hover { background: #c96127; }
.auth-primary-button:disabled { opacity: .6; cursor: wait; }

.auth-message {
  padding: 12px;
  border-radius: 4px;
  margin: 0 0 16px;
  font-size: 11px;
  line-height: 1.7;
}

.auth-message.error { background: #fff0ed; color: #a13d2d; }
.auth-message.success { background: #eff4e8; color: #4e6035; }

.auth-card-footer {
  color: #92958b;
  text-align: center;
  font-size: 10px;
  line-height: 1.7;
  margin-top: 19px;
}

.auth-footer {
  padding: 20px 6%;
  border-top: 1px solid #dedfd6;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  color: #92958b;
  font-size: 10px;
  background: #fff;
}

.auth-footer strong { color: #777b70; }

.auth-layout-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.auth-layout-switch-label {
  color: #777b70;
  font-weight: 700;
  margin-right: 3px;
}

.auth-layout-button {
  padding: 7px 10px;
  border: 1px solid #d9dbd1;
  border-radius: 4px;
  background: #fff;
  color: #62675d;
  font-size: 10px;
  font-weight: 700;
}

.auth-layout-button.active {
  background: ${C360_BRAND.colors.fieldOlive};
  border-color: ${C360_BRAND.colors.fieldOlive};
  color: #fff;
}

@media (max-width: 900px) {
  .auth-main {
    grid-template-columns: 1fr;
    max-width: 560px;
    padding: 42px 6% 50px;
    gap: 32px;
  }
  .auth-intro h1 { font-size: 43px; letter-spacing: -1px; }
  .auth-intro-copy { font-size: 13px; }
  .auth-principles { margin-top: 24px; gap: 20px; }
}

@media (max-width: 560px) {
  .auth-topbar {
    min-height: 72px;
    padding: 12px 18px;
    gap: 12px;
  }
  .auth-logo { width: min(220px, 55vw); }
  .auth-top-note { font-size: 9px; max-width: 125px; }
  .auth-main { padding: 32px 18px 42px; }
  .auth-intro h1 { font-size: 37px; }
  .auth-card { padding: 25px 20px; }
  .auth-footer { padding: 18px; flex-direction: column; align-items: flex-start; }
}

/* Forced desktop layout, including on a phone. */
.auth-page.layout-desktop { min-width: 980px; }
.auth-page.layout-desktop .auth-main {
  grid-template-columns: minmax(0, 1fr) 440px;
  max-width: 1320px;
  padding: 64px 6%;
  gap: 8%;
}
.auth-page.layout-desktop .auth-intro h1 {
  font-size: clamp(38px, 5vw, 62px);
}
.auth-page.layout-desktop .auth-logo {
  display: block;
  width: 285px;
}
.auth-page.layout-desktop .auth-footer {
  flex-direction: row;
  align-items: center;
}

/* Forced mobile layout, including on a computer. */
.auth-page.layout-mobile .auth-main {
  grid-template-columns: 1fr;
  max-width: 560px;
  padding: 35px 20px 45px;
  gap: 30px;
}
.auth-page.layout-mobile .auth-intro h1 { font-size: 38px; }
.auth-page.layout-mobile .auth-logo { width: min(220px, 55vw); }
.auth-page.layout-mobile .auth-footer {
  flex-direction: column;
  align-items: flex-start;
}
`;

function App() {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [countries, setCountries] = useState<Country[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [selectedCountryCode, setSelectedCountryCode] = useState("NG");

  const [layoutPreference, setLayoutPreference] =
    useState<LayoutPreference>("auto");
  const [isNarrow, setIsNarrow] = useState(false);

  const [supabase] = useState(() => {
    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!supabase) {
      setCountriesLoading(false);
      return;
    }

    const client = supabase as NonNullable<typeof supabase>;
    let active = true;

    async function loadCountries() {
      const { data, error: countryError } = await client
        .from("countries")
        .select("code, name")
        .order("name", { ascending: true });

      if (!active) return;

      if (countryError) {
        setError(
          "We couldn't load the available C360 countries. Please refresh and try again."
        );
        setCountries([]);
      } else {
        const available = (data ?? []) as Country[];
        setCountries(available);

        setSelectedCountryCode(current =>
          available.some(country => country.code === current)
            ? current
            : available.find(country => country.code === "NG")?.code ??
              available[0]?.code ??
              ""
        );
      }

      setCountriesLoading(false);
    }

    void loadCountries();

    return () => {
      active = false;
    };
  }, [supabase]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved === "desktop" || saved === "mobile" || saved === "auto") {
        setLayoutPreference(saved);
      }
    } catch {
      // Layout selection remains available for the current session.
    }

    const media = window.matchMedia("(max-width: 850px)");
    const updateWidth = () => setIsNarrow(media.matches);
    updateWidth();
    media.addEventListener?.("change", updateWidth);

    return () => media.removeEventListener?.("change", updateWidth);
  }, []);

  useEffect(() => {
    if (!supabase) return;

    let active = true;

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (active && !sessionError) setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
      }
    );

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=recovery")
    ) {
      setMode("reset");
    }
  }, []);

  function changeLayout(next: LayoutPreference) {
    setLayoutPreference(next);

    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    } catch {
      // Keep the selection active for this session.
    }
  }

  function changeMode(nextMode: Mode) {
    setMode(nextMode);
    setMessage("");
    setError("");
    setPassword("");
  }

  async function handleSubmit(event: Event) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!supabase) {
      setError(
        "C360 account access needs its public Supabase URL and anon key configured before it can connect."
      );
      return;
    }

    if (mode === "signup" && username.trim().length < 2) {
      setError("Your manager username must contain at least 2 characters.");
      return;
    }

    if (mode === "signup" && username.trim().length > 30) {
      setError("Your manager username cannot exceed 30 characters.");
      return;
    }

    if (mode === "signup" && countries.length === 0) {
      setError(
        "No C360 football worlds are currently available for registration. Please refresh and try again."
      );
      return;
    }

    if (
      mode === "signup" &&
      !countries.some(country => country.code === selectedCountryCode)
    ) {
      setError("Please select an available country for your football world.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username: username.trim(),
              selected_country_code: selectedCountryCode
            },
            emailRedirectTo: window.location.origin
          }
        });

        if (authError) throw authError;

        if (data.session) {
          setMessage("Your manager account has been created.");
        } else {
          setMessage(
            "Your registration has been received. Check your email for the confirmation link before signing in."
          );
        }
      }

      if (mode === "signin") {
        const { error: authError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password
          });

        if (authError) throw authError;
        setMessage("You're signed in. Welcome back to C360.");
      }

      if (mode === "forgot") {
        const { error: authError } =
          await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: window.location.origin
          });

        if (authError) throw authError;

        setMessage(
          "If an account exists for that email, a password recovery link will be sent."
        );
      }

      if (mode === "reset") {
        const { error: authError } =
          await supabase.auth.updateUser({ password });

        if (authError) throw authError;

        setMessage("Your password has been updated. You can now continue.");
        setPassword("");
        setMode("signin");
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
    } catch (caught) {
      const authError = caught as Error;
      setError(authError.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;

    const { error: authError } = await supabase.auth.signOut();

    if (authError) {
      setError(authError.message);
      return;
    }

    setSession(null);
    setMessage("");
    setError("");
    setMode("signin");
  }

  const effectiveLayout =
    layoutPreference === "auto"
      ? isNarrow
        ? "mobile"
        : "desktop"
      : layoutPreference;

  const title =
    mode === "signup"
      ? "Create your account"
      : mode === "forgot"
        ? "Recover your account"
        : mode === "reset"
          ? "Choose a new password"
          : "Welcome back";

  const description =
    mode === "signup"
      ? "Start your journey as a football club manager."
      : mode === "forgot"
        ? "Enter your account email and we'll send recovery instructions."
        : mode === "reset"
          ? "Choose a new password for your C360 manager account."
          : "Sign in to continue building your football institution.";

  if (session && mode !== "reset") {
    return (
      <ManagerWorkspace
        email={session.user.email ?? ""}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div class={`auth-page layout-${effectiveLayout}`}>
      <style>{styles}</style>

      <header class="auth-topbar">
        <a class="auth-brand" href="/" aria-label="Championship 360 home">
          <img
            class="auth-logo"
            src={C360_BRAND.logo.horizontal}
            alt="Championship 360 — The Football Institution"
          />
        </a>
        <div class="auth-top-note">
          A different kind of football management
        </div>
      </header>

      <main class="auth-main">
        <section class="auth-intro">
          <div class="auth-eyebrow">
            YOUR CLUB. YOUR DECISIONS. YOUR LEGACY.
          </div>

          <h1>
            Football is more than a team.
            <br />
            <span>Build the institution.</span>
          </h1>

          <p class="auth-intro-copy">
            Create your identity, take control of a football club and shape
            everything that happens on and off the pitch. Your journey starts
            here.
          </p>

          <div class="auth-principles">
            <div class="auth-principle">
              <strong>Build</strong>
              <span>Shape your club</span>
            </div>
            <div class="auth-principle">
              <strong>Compete</strong>
              <span>Make your mark</span>
            </div>
            <div class="auth-principle">
              <strong>Belong</strong>
              <span>Create a legacy</span>
            </div>
          </div>
        </section>

        <section class="auth-card">
          {mode === "forgot" || mode === "reset" ? (
            <button
              class="auth-back-link"
              type="button"
              onClick={() => changeMode("signin")}
            >
              ← Back to sign in
            </button>
          ) : null}

          <h2 class="auth-card-heading">{title}</h2>
          <p class="auth-card-copy">{description}</p>

          {mode === "signin" || mode === "signup" ? (
            <div class="auth-tabs">
              <button
                type="button"
                class={`auth-tab ${mode === "signin" ? "active" : ""}`}
                onClick={() => changeMode("signin")}
              >
                Sign in
              </button>
              <button
                type="button"
                class={`auth-tab ${mode === "signup" ? "active" : ""}`}
                onClick={() => changeMode("signup")}
              >
                Create account
              </button>
            </div>
          ) : null}

          {error && <div class="auth-message error">{error}</div>}
          {message && <div class="auth-message success">{message}</div>}

          <form onSubmit={handleSubmit}>
            {mode === "signup" && (
              <>
                <div class="auth-field">
                  <label for="username">Manager username</label>
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onInput={event =>
                      setUsername(
                        (event.currentTarget as HTMLInputElement).value
                      )
                    }
                    placeholder="Choose your manager name"
                    minLength={2}
                    maxLength={30}
                    autoComplete="username"
                    required
                  />
                  <span class="auth-field-hint">
                    2–30 characters. This is your public manager identity.
                  </span>
                </div>

                <div class="auth-field">
                  <label for="country">Football world</label>
                  <select
                    id="country"
                    value={selectedCountryCode}
                    onChange={event =>
                      setSelectedCountryCode(
                        (event.currentTarget as HTMLSelectElement).value
                      )
                    }
                    disabled={countriesLoading || countries.length === 0}
                    required
                  >
                    {countriesLoading ? (
                      <option value="">Loading available countries...</option>
                    ) : countries.length === 0 ? (
                      <option value="">No countries currently available</option>
                    ) : (
                      countries.map(country => (
                        <option value={country.code} key={country.code}>
                          {country.name}
                        </option>
                      ))
                    )}
                  </select>
                  <span class="auth-field-hint">
                    Choose the country where your club will compete. Only
                    configured C360 football worlds are listed.
                  </span>
                </div>
              </>
            )}

            {mode !== "reset" && (
              <div class="auth-field">
                <label for="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onInput={event =>
                    setEmail((event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            )}

            {mode !== "forgot" && (
              <div class="auth-field">
                <label for="password">
                  {mode === "reset" ? "New password" : "Password"}
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onInput={event =>
                    setPassword(
                      (event.currentTarget as HTMLInputElement).value
                    )
                  }
                  placeholder={
                    mode === "reset"
                      ? "Enter your new password"
                      : "Enter your password"
                  }
                  minLength={6}
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  required
                />
              </div>
            )}

            {mode === "signin" && (
              <div class="auth-form-options">
                <button
                  class="auth-text-button"
                  type="button"
                  onClick={() => changeMode("forgot")}
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              class="auth-primary-button"
              type="submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : mode === "signup"
                  ? "Create manager account"
                  : mode === "forgot"
                    ? "Send recovery link"
                    : mode === "reset"
                      ? "Update password"
                      : "Sign in to C360"}
            </button>
          </form>

          <div class="auth-card-footer">
            By continuing, you agree to use Championship 360 responsibly.
            <br />
            Your club journey begins after account access.
          </div>
        </section>
      </main>

      <footer class="auth-footer">
        <span>
          <strong>{C360_BRAND.name.toUpperCase()}</strong>
          {" · "}
          {C360_BRAND.descriptor}
        </span>

        <div class="auth-layout-switch" aria-label="Website layout preference">
          <span class="auth-layout-switch-label">SITE LAYOUT</span>

          <button
            type="button"
            class={`auth-layout-button ${
              layoutPreference === "auto" ? "active" : ""
            }`}
            aria-pressed={layoutPreference === "auto"}
            onClick={() => changeLayout("auto")}
          >
            Automatic
          </button>

          <button
            type="button"
            class={`auth-layout-button ${
              layoutPreference === "desktop" ? "active" : ""
            }`}
            aria-pressed={layoutPreference === "desktop"}
            onClick={() => changeLayout("desktop")}
          >
            Desktop Site
          </button>

          <button
            type="button"
            class={`auth-layout-button ${
              layoutPreference === "mobile" ? "active" : ""
            }`}
            aria-pressed={layoutPreference === "mobile"}
            onClick={() => changeLayout("mobile")}
          >
            Mobile Site
          </button>
        </div>
      </footer>
    </div>
  );
}

const root = document.getElementById("app");

if (root) {
  render(<App />, root);
}
