
import { useEffect, useState } from "preact/hooks";
import { render } from "preact";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "./lib/supabase";

type Mode = "signin" | "signup" | "forgot" | "reset";

const styles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');

:root {
  font-family: 'DM Sans', sans-serif;
  color: #292d25;
  background: #f5f5ef;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
}

button, input { font: inherit; }

button { cursor: pointer; }

.page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topbar {
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6%;
  border-bottom: 1px solid #e5e5dc;
  background: #fbfbf7;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #292d25;
}

.brand-mark {
  width: 43px;
  height: 43px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: #69734a;
  color: white;
  font-family: 'Manrope', sans-serif;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -1px;
}

.brand-name {
  font-family: 'Manrope', sans-serif;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.6px;
}

.brand-sub {
  display: block;
  color: #85877d;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 2px;
  margin-top: 2px;
}

.top-note {
  color: #777a70;
  font-size: 12px;
}

.main {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 480px;
  max-width: 1320px;
  width: 100%;
  margin: 0 auto;
  padding: 64px 6%;
  gap: 8%;
  align-items: center;
}

.intro {
  padding: 20px 0;
  max-width: 570px;
}

.eyebrow {
  color: #69734a;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2.2px;
  text-transform: uppercase;
  margin-bottom: 22px;
}

.intro h1 {
  font-family: 'Manrope', sans-serif;
  font-size: clamp(38px, 5vw, 62px);
  line-height: 1.08;
  letter-spacing: -2.8px;
  margin: 0 0 22px;
  font-weight: 800;
}

.intro h1 span { color: #69734a; }

.intro-copy {
  color: #777a70;
  font-size: 16px;
  line-height: 1.8;
  max-width: 440px;
  margin: 0;
}

.principles {
  display: flex;
  gap: 30px;
  flex-wrap: wrap;
  margin-top: 48px;
}

.principle {
  border-left: 2px solid #d9ddca;
  padding-left: 12px;
}

.principle strong {
  display: block;
  font-family: 'Manrope', sans-serif;
  font-size: 13px;
  margin-bottom: 4px;
}

.principle span {
  color: #85877d;
  font-size: 11px;
}

.auth-card {
  width: 100%;
  background: #fff;
  border: 1px solid #e9e9e1;
  border-radius: 18px;
  padding: 34px;
  box-shadow: 0 14px 45px rgba(38, 43, 30, 0.055);
}

.card-heading {
  font-family: 'Manrope', sans-serif;
  font-size: 25px;
  font-weight: 800;
  letter-spacing: -0.8px;
  margin: 0 0 8px;
}

.card-copy {
  color: #85877d;
  font-size: 13px;
  line-height: 1.6;
  margin: 0 0 25px;
}

.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: #f3f4ee;
  padding: 4px;
  border-radius: 9px;
  margin-bottom: 25px;
}

.tab {
  border: 0;
  background: transparent;
  border-radius: 7px;
  padding: 11px 8px;
  color: #777a70;
  font-size: 12px;
  font-weight: 700;
}

.tab.active {
  background: #fff;
  color: #34392d;
  box-shadow: 0 1px 4px rgba(0,0,0,.08);
}

.field { margin-bottom: 17px; }

.field label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 8px;
}

.field input {
  width: 100%;
  height: 47px;
  border: 1px solid #dedfd6;
  border-radius: 8px;
  padding: 0 13px;
  background: #fff;
  color: #292d25;
  outline: none;
  font-size: 13px;
}

.field input:focus {
  border-color: #879365;
  box-shadow: 0 0 0 3px rgba(105,115,74,.11);
}

.field input::placeholder { color: #b0b2a9; }

.field-hint {
  display: block;
  color: #92948b;
  font-size: 10px;
  margin-top: 6px;
}

.form-options {
  display: flex;
  justify-content: flex-end;
  margin: -3px 0 19px;
}

.text-button {
  border: 0;
  background: none;
  color: #69734a;
  padding: 0;
  font-size: 11px;
  font-weight: 700;
}

.primary-button {
  width: 100%;
  min-height: 49px;
  border: 0;
  border-radius: 8px;
  background: #69734a;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  transition: background .15s ease;
}

.primary-button:hover { background: #58613d; }

.primary-button:disabled {
  opacity: .6;
  cursor: wait;
}

.message {
  padding: 12px 13px;
  border-radius: 8px;
  margin: 0 0 17px;
  font-size: 12px;
  line-height: 1.6;
}

.message.error {
  background: #fff0ed;
  color: #a13d2d;
}

.message.success {
  background: #eff4e8;
  color: #4e6035;
}

.card-footer {
  color: #999b92;
  text-align: center;
  font-size: 10px;
  line-height: 1.6;
  margin-top: 20px;
}

.back-link {
  display: inline-block;
  margin-bottom: 22px;
  border: 0;
  padding: 0;
  background: transparent;
  color: #69734a;
  font-size: 12px;
  font-weight: 700;
}

.signed-in {
  text-align: center;
  padding: 15px 0;
}

.signed-in-mark {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  margin: 0 auto 20px;
  background: #eff4e8;
  color: #69734a;
  font-size: 23px;
}

.signed-in p {
  color: #777a70;
  font-size: 13px;
  line-height: 1.7;
  margin-bottom: 25px;
}

.footer {
  padding: 22px 6%;
  border-top: 1px solid #e5e5dc;
  display: flex;
  justify-content: space-between;
  gap: 15px;
  color: #999b92;
  font-size: 10px;
  background: #fbfbf7;
}

.footer strong { color: #777a70; }

@media (max-width: 900px) {
  .main {
    grid-template-columns: 1fr;
    max-width: 560px;
    padding: 45px 6% 55px;
    gap: 35px;
  }

  .intro { padding: 0; }

  .intro h1 {
    font-size: 43px;
    letter-spacing: -2px;
  }

  .intro-copy { font-size: 14px; }

  .principles {
    margin-top: 25px;
    gap: 20px;
  }
}

@media (max-width: 480px) {
  .topbar { height: 66px; padding: 0 20px; }
  .top-note { display: none; }
  .main { padding: 35px 20px 45px; }
  .intro h1 { font-size: 38px; }
  .auth-card { padding: 25px 21px; border-radius: 14px; }
  .footer { padding: 18px 20px; flex-direction: column; }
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

  const [supabase] = useState(() => {
    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => setSession(nextSession)
    );

    return () => data.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=recovery")
    ) {
      setMode("reset");
    }
  }, []);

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

    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { username: username.trim() },
            emailRedirectTo: window.location.origin
          }
        });

        if (authError) throw authError;

        if (data.session) {
          setMessage("Your manager account has been created and you're signed in.");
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

        setMessage("Your password has been updated. You can now sign in.");
        setMode("signin");
        setPassword("");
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
  }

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

  return (
    <div class="page">
      <style>{styles}</style>

      <header class="topbar">
        <div class="brand">
          <div class="brand-mark">360</div>
          <div>
            <div class="brand-name">CHAMPIONSHIP 360</div>
            <span class="brand-sub">THE FOOTBALL INSTITUTION</span>
          </div>
        </div>
        <div class="top-note">A different kind of football management</div>
      </header>

      <main class="main">
        <section class="intro">
          <div class="eyebrow">Your club. Your decisions. Your legacy.</div>
          <h1>
            Football is more than a team.
            <br />
            <span>Build the institution.</span>
          </h1>
          <p class="intro-copy">
            Create your identity, take control of a football club and shape
            everything that happens on and off the pitch. Your journey starts
            here.
          </p>

          <div class="principles">
            <div class="principle">
              <strong>Build</strong>
              <span>Shape your club</span>
            </div>
            <div class="principle">
              <strong>Compete</strong>
              <span>Make your mark</span>
            </div>
            <div class="principle">
              <strong>Belong</strong>
              <span>Create a legacy</span>
            </div>
          </div>
        </section>

        <section class="auth-card">
          {session && mode !== "reset" ? (
            <div class="signed-in">
              <div class="signed-in-mark">✓</div>
              <h2 class="card-heading">You're signed in</h2>
              <p>
                Your C360 manager session is active for{" "}
                <strong>{session.user.email}</strong>.
                <br />
                The club management experience is being built progressively.
              </p>
              {error && <div class="message error">{error}</div>}
              <button class="primary-button" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          ) : (
            <>
              {mode === "forgot" || mode === "reset" ? (
                <button
                  class="back-link"
                  type="button"
                  onClick={() => changeMode("signin")}
                >
                  ← Back to sign in
                </button>
              ) : null}

              <h2 class="card-heading">{title}</h2>
              <p class="card-copy">{description}</p>

              {mode === "signin" || mode === "signup" ? (
                <div class="tabs">
                  <button
                    type="button"
                    class={`tab ${mode === "signin" ? "active" : ""}`}
                    onClick={() => changeMode("signin")}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    class={`tab ${mode === "signup" ? "active" : ""}`}
                    onClick={() => changeMode("signup")}
                  >
                    Create account
                  </button>
                </div>
              ) : null}

              {error && <div class="message error">{error}</div>}
              {message && <div class="message success">{message}</div>}

              <form onSubmit={handleSubmit}>
                {mode === "signup" && (
                  <div class="field">
                    <label for="username">Manager username</label>
                    <input
                      id="username"
                      type="text"
                      value={username}
                      onInput={(event) =>
                        setUsername((event.currentTarget as HTMLInputElement).value)
                      }
                      placeholder="Choose your manager name"
                      minLength={2}
                      maxLength={30}
                      autoComplete="username"
                      required
                    />
                    <span class="field-hint">
                      2–30 characters. This is your public manager identity.
                    </span>
                  </div>
                )}

                {mode !== "reset" && (
                  <div class="field">
                    <label for="email">Email address</label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onInput={(event) =>
                        setEmail((event.currentTarget as HTMLInputElement).value)
                      }
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                  </div>
                )}

                {mode !== "forgot" && (
                  <div class="field">
                    <label for="password">
                      {mode === "reset" ? "New password" : "Password"}
                    </label>
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onInput={(event) =>
                        setPassword((event.currentTarget as HTMLInputElement).value)
                      }
                      placeholder={
                        mode === "reset"
                          ? "Enter your new password"
                          : "Enter your password"
                      }
                      minLength={6}
                      autoComplete={
                        mode === "signin"
                          ? "current-password"
                          : "new-password"
                      }
                      required
                    />
                  </div>
                )}

                {mode === "signin" && (
                  <div class="form-options">
                    <button
                      class="text-button"
                      type="button"
                      onClick={() => changeMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  class="primary-button"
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

              <div class="card-footer">
                By continuing, you agree to use Championship 360 responsibly.
                <br />
                Your club journey begins after account access.
              </div>
            </>
          )}
        </section>
      </main>

      <footer class="footer">
        <span><strong>CHAMPIONSHIP 360</strong> · The Football Institution</span>
        <span>Build your club. Shape your legacy.</span>
      </footer>
    </div>
  );
}

const root = document.getElementById("app");

if (root) {
  render(<App />, root);
}
