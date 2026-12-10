



import { useEffect, useState } from "preact/hooks";
import { C360_BRAND } from "./brand";
import { getSupabaseClient } from "./lib/supabase";
import { ManagerAllocationPanel } from "./manager-allocation-panel";

type Section =
  | "Overview"
  | "Club"
  | "Squad"
  | "Football"
  | "Development"
  | "Transfers"
  | "Club Operations"
  | "Settings"
  | "How-to / User Guide"
  | "About the Game";

type LayoutPreference = "auto" | "desktop" | "mobile";

type Club = {
  id: string;
  name: string;
  short_code: string;
  stadium_name: string;
  country_code: string;
};

type Props = {
  email: string;
  onSignOut: () => void | Promise<void>;
};

const LAYOUT_STORAGE_KEY = "c360-layout-preference";

const NAVIGATION: { heading: string; items: Section[] }[] = [
  { heading: "YOUR INSTITUTION", items: ["Overview", "Club"] },
  {
    heading: "FOOTBALL",
    items: ["Squad", "Football", "Development", "Transfers"]
  },
  { heading: "OPERATIONS", items: ["Club Operations"] }
];

const SECTION_DETAILS: Record<
  Section,
  { eyebrow: string; title: string; description: string }
> = {
  Overview: {
    eyebrow: "MANAGER'S OFFICE",
    title: "Your club. Your world. Your legacy.",
    description: "The central view of your football institution."
  },
  Club: {
    eyebrow: "YOUR INSTITUTION",
    title: "Club",
    description:
      "Your club identity, history, facilities and institutional profile."
  },
  Squad: {
    eyebrow: "FOOTBALL DEPARTMENT",
    title: "Squad",
    description: "Your senior and youth players, contracts and squad planning."
  },
  Football: {
    eyebrow: "ON THE PITCH",
    title: "Football",
    description:
      "Tactics, fixtures, match preparation, results and competitions."
  },
  Development: {
    eyebrow: "PLAYER PATHWAY",
    title: "Development",
    description:
      "Training, player growth, academy prospects and development reports."
  },
  Transfers: {
    eyebrow: "RECRUITMENT",
    title: "Transfers",
    description:
      "The player market, recruitment activity and transfer negotiations."
  },
  "Club Operations": {
    eyebrow: "INSTITUTIONAL MANAGEMENT",
    title: "Club Operations",
    description:
      "Finance, commercial activity, stadium and club infrastructure."
  },
  Settings: {
    eyebrow: "PREFERENCES",
    title: "Settings",
    description: "Your manager account and workspace preferences."
  },
  "How-to / User Guide": {
    eyebrow: "MANAGER SUPPORT",
    title: "How-to / User Guide",
    description:
      "Guidance for understanding and managing your football institution."
  },
  "About the Game": {
    eyebrow: "CHAMPIONSHIP 360",
    title: "About the Game",
    description: "The ideas and principles behind The Football Institution."
  }
};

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

button { font: inherit; cursor: pointer; }

.c360-shell {
  min-height: 100vh;
  background: ${C360_BRAND.colors.chalkWhite};
  color: ${C360_BRAND.colors.tacticalCharcoal};
}

.c360-topbar {
  min-height: 88px;
  background: #fff;
  border-bottom: 1px solid #dedfd6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 12px 28px;
  position: sticky;
  top: 0;
  z-index: 10;
}

.c360-home {
  display: flex;
  align-items: center;
  min-width: 0;
  text-decoration: none;
}

.c360-logo {
  display: block;
  width: clamp(190px, 24vw, 285px);
  max-width: 100%;
  height: auto;
  object-fit: contain;
  object-position: left center;
}

.c360-top-actions { display: flex; align-items: center; gap: 18px; }

.c360-balance {
  border-left: 1px solid #dedfd6;
  padding-left: 18px;
  min-width: 145px;
}

.c360-balance small {
  display: block;
  color: #777b70;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1px;
  text-transform: uppercase;
}

.c360-balance strong {
  display: block;
  margin-top: 4px;
  font-family: ${C360_BRAND.fonts.display};
  font-size: 17px;
}

.c360-layout {
  display: grid;
  grid-template-columns: 238px minmax(0, 1fr);
  min-height: calc(100vh - 88px);
}

.c360-sidebar {
  background: ${C360_BRAND.colors.tacticalCharcoal};
  color: #fff;
  padding: 25px 15px 30px;
}

.c360-sidebar-label {
  padding: 0 12px;
  color: #aeb6a5;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.6px;
}

.c360-nav-group { margin-top: 25px; }

.c360-nav-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 11px;
  margin-top: 5px;
  padding: 12px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #d7d9d1;
  text-align: left;
  font-size: 12px;
  font-weight: 600;
}

.c360-nav-item:hover { background: #343c34; }

.c360-nav-item.active {
  background: ${C360_BRAND.colors.fieldOlive};
  color: #fff;
}

.c360-nav-dot {
  width: 7px;
  height: 7px;
  border: 1px solid #9ca58e;
  border-radius: 50%;
  flex: 0 0 auto;
}

.c360-nav-item.active .c360-nav-dot {
  background: ${C360_BRAND.colors.touchlineOrange};
  border-color: ${C360_BRAND.colors.touchlineOrange};
}

.c360-sidebar-bottom {
  margin-top: 34px;
  padding-top: 20px;
  border-top: 1px solid #454c44;
}

.c360-sidebar-bottom .c360-nav-item { color: #c4c9bf; }

.c360-main {
  min-width: 0;
  padding: 34px clamp(18px, 4vw, 54px) 30px;
}

.c360-page-heading { margin-bottom: 27px; }

.c360-eyebrow {
  color: ${C360_BRAND.colors.fieldOlive};
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.8px;
}

.c360-page-heading h1 {
  margin: 9px 0 8px;
  font-family: ${C360_BRAND.fonts.display};
  font-size: clamp(27px, 3vw, 38px);
  line-height: 1.1;
  letter-spacing: -.8px;
}

.c360-page-heading p {
  max-width: 650px;
  margin: 0;
  color: #777b70;
  font-size: 13px;
  line-height: 1.7;
}

.c360-club-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 20px 22px;
  background: #fff;
  border: 1px solid #dedfd6;
  border-left: 4px solid ${C360_BRAND.colors.fieldOlive};
  border-radius: 5px;
  margin-bottom: 24px;
}

.c360-club-strip small {
  display: block;
  color: #85887e;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.4px;
}

.c360-club-strip strong {
  display: block;
  margin-top: 6px;
  font-family: ${C360_BRAND.fonts.display};
  font-size: 18px;
}

.c360-status {
  color: #777b70;
  font-size: 11px;
  text-align: right;
}

.c360-section-title {
  margin: 0 0 13px;
  font-family: ${C360_BRAND.fonts.display};
  font-size: 16px;
}

.c360-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.c360-panel {
  min-width: 0;
  padding: 20px;
  background: #fff;
  border: 1px solid #dedfd6;
  border-radius: 5px;
}

.c360-panel-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 13px;
}

.c360-panel h3 {
  margin: 0;
  font-family: ${C360_BRAND.fonts.display};
  font-size: 14px;
}

.c360-panel p {
  margin: 0;
  color: #85887e;
  font-size: 12px;
  line-height: 1.7;
}

.c360-panel-tag {
  color: ${C360_BRAND.colors.fieldOlive};
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1px;
}

.c360-empty {
  margin-top: 13px;
  padding: 14px;
  background: #f6f6f0;
  border: 1px dashed #d5d8cb;
  border-radius: 4px;
  color: #777b70;
  font-size: 11px;
  line-height: 1.7;
}

.c360-quick-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 15px;
}

.c360-quick-links button {
  padding: 9px 11px;
  background: #fff;
  border: 1px solid #d9dbd1;
  border-radius: 4px;
  color: #42483d;
  font-size: 10px;
  font-weight: 700;
}

.c360-single-panel { max-width: 760px; }

.c360-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-top: 35px;
  padding: 20px 0 8px;
  border-top: 1px solid #dedfd6;
  color: #92958b;
  font-size: 10px;
}

.c360-footer-brand { line-height: 1.7; }
.c360-footer-brand strong { color: #777b70; }

.c360-footer-account {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.c360-footer-email {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #777b70;
  font-size: 11px;
}

.c360-signout {
  border: 1px solid #d9dbd1;
  background: #fff;
  border-radius: 5px;
  padding: 9px 14px;
  color: #42483d;
  font-size: 11px;
  font-weight: 700;
}

.c360-signout:hover {
  border-color: ${C360_BRAND.colors.touchlineOrange};
  color: ${C360_BRAND.colors.touchlineOrange};
}

.c360-layout-switch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.c360-layout-switch-label {
  margin-right: 4px;
  color: #777b70;
  font-size: 10px;
  font-weight: 700;
}

.c360-layout-button {
  padding: 7px 10px;
  border: 1px solid #d9dbd1;
  border-radius: 4px;
  background: #fff;
  color: #62675d;
  font-size: 10px;
  font-weight: 700;
}

.c360-layout-button.active {
  border-color: ${C360_BRAND.colors.fieldOlive};
  background: ${C360_BRAND.colors.fieldOlive};
  color: #fff;
}

.c360-mobile-nav { display: none; }

@media (max-width: 850px) {
  .c360-layout { grid-template-columns: 1fr; }
  .c360-sidebar { display: none; }

  .c360-mobile-nav {
    display: flex;
    position: fixed;
    z-index: 20;
    bottom: 0;
    left: 0;
    right: 0;
    overflow-x: auto;
    gap: 5px;
    padding: 9px 10px calc(9px + env(safe-area-inset-bottom));
    background: ${C360_BRAND.colors.tacticalCharcoal};
    border-top: 2px solid ${C360_BRAND.colors.fieldOlive};
  }

  .c360-mobile-nav button {
    flex: 0 0 auto;
    border: 0;
    border-radius: 4px;
    padding: 10px 12px;
    background: transparent;
    color: #d7d9d1;
    font-size: 10px;
    font-weight: 700;
  }

  .c360-mobile-nav button.active {
    background: ${C360_BRAND.colors.fieldOlive};
    color: #fff;
  }

  .c360-main { padding-bottom: 105px; }
}

@media (max-width: 560px) {
  .c360-topbar {
    min-height: 76px;
    padding: 10px 12px;
    gap: 8px;
  }

  .c360-logo { width: min(175px, 40vw); }
  .c360-top-actions { gap: 8px; }

  .c360-balance {
    min-width: 94px;
    padding-left: 9px;
  }

  .c360-balance small {
    font-size: 8px;
    letter-spacing: .5px;
  }

  .c360-balance strong { font-size: 13px; }
  .c360-main { padding: 25px 15px 105px; }
  .c360-grid { grid-template-columns: 1fr; }

  .c360-club-strip {
    align-items: flex-start;
    flex-direction: column;
  }

  .c360-status { text-align: left; }

  .c360-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .c360-footer-account {
    width: 100%;
    justify-content: space-between;
  }

  .c360-footer-email {
    max-width: min(220px, 60vw);
  }
}

/* Forced desktop: keep the full desktop workspace even on a phone. */
.c360-shell.layout-desktop {
  width: 100%;
  min-width: 980px;
  overflow-x: auto;
}

.c360-shell.layout-desktop .c360-layout {
  grid-template-columns: 238px minmax(0, 1fr);
}

.c360-shell.layout-desktop .c360-sidebar { display: block; }
.c360-shell.layout-desktop .c360-mobile-nav { display: none; }

.c360-shell.layout-desktop .c360-main {
  padding: 34px clamp(18px, 4vw, 54px) 30px;
}

.c360-shell.layout-desktop .c360-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.c360-shell.layout-desktop .c360-club-strip {
  align-items: center;
  flex-direction: row;
}

.c360-shell.layout-desktop .c360-status { text-align: right; }
.c360-shell.layout-desktop .c360-logo { width: 285px; }

.c360-shell.layout-desktop .c360-footer {
  align-items: center;
  flex-direction: row;
}

/* Forced mobile: use the compact mobile workspace even on a computer. */
.c360-shell.layout-mobile { width: 100%; min-width: 320px; }
.c360-shell.layout-mobile .c360-layout { grid-template-columns: 1fr; }
.c360-shell.layout-mobile .c360-sidebar { display: none; }
.c360-shell.layout-mobile .c360-mobile-nav { display: flex; }

.c360-shell.layout-mobile .c360-main {
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
  padding: 25px 18px 105px;
}

.c360-shell.layout-mobile .c360-grid { grid-template-columns: 1fr; }

.c360-shell.layout-mobile .c360-club-strip {
  align-items: flex-start;
  flex-direction: column;
}

.c360-shell.layout-mobile .c360-status { text-align: left; }
.c360-shell.layout-mobile .c360-logo { width: min(175px, 40vw); }

.c360-shell.layout-mobile .c360-footer {
  align-items: flex-start;
  flex-direction: column;
}
`;

export function ManagerWorkspace({ email, onSignOut }: Props) {
  const [section, setSection] = useState<Section>("Overview");
  const [club, setClub] = useState<Club | null>(null);
  const [clubLoading, setClubLoading] = useState(true);
  const [clubError, setClubError] = useState("");
  const [layoutPreference, setLayoutPreference] =
    useState<LayoutPreference>("auto");
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved === "desktop" || saved === "mobile" || saved === "auto") {
        setLayoutPreference(saved);
      }
    } catch {
      // The workspace remains usable if browser storage is unavailable.
    }

    const media = window.matchMedia("(max-width: 850px)");
    const updateWidth = () => setIsNarrow(media.matches);
    updateWidth();
    media.addEventListener?.("change", updateWidth);

    return () => media.removeEventListener?.("change", updateWidth);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadClub() {
      try {
        const supabase = getSupabaseClient();
        const { data: authData } = await supabase.auth.getUser();
        const user = authData.user;

        if (!user) {
          if (active) setClubLoading(false);
          return;
        }

        const { data, error } = await supabase
          .from("club_control")
          .select(
            "club_id,state,clubs(id,name,short_code,stadium_name,country_code)"
          )
          .eq("controller_profile_id", user.id)
          .eq("state", "human_active")
          .maybeSingle();

        if (error) throw error;

        if (active) {
          const linkedClub = data?.clubs;
          setClub(
            linkedClub && !Array.isArray(linkedClub)
              ? (linkedClub as Club)
              : null
          );
        }
      } catch (caught) {
        if (active) {
          setClubError(
            caught instanceof Error
              ? caught.message
              : "Club information could not be loaded."
          );
        }
      } finally {
        if (active) setClubLoading(false);
      }
    }

    loadClub();
    return () => {
      active = false;
    };
  }, []);

  const details = SECTION_DETAILS[section];
  const primaryItems = NAVIGATION.flatMap(group => group.items);

  const effectiveLayout =
    layoutPreference === "auto"
      ? isNarrow
        ? "mobile"
        : "desktop"
      : layoutPreference;

  function navigate(next: Section) {
    setSection(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeLayout(next: LayoutPreference) {
    setLayoutPreference(next);

    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    } catch {
      // The selected layout still applies for this session.
    }
  }

  function renderNavigationItem(item: Section) {
    return (
      <button
        key={item}
        type="button"
        class={`c360-nav-item ${section === item ? "active" : ""}`}
        onClick={() => navigate(item)}
      >
        <span class="c360-nav-dot" aria-hidden="true" />
        {item}
      </button>
    );
  }

  return (
    <div class={`c360-shell layout-${effectiveLayout}`}>
      <style>{styles}</style>

      <header class="c360-topbar">
        <a class="c360-home" href="/" aria-label="Championship 360 home">
          <img
            class="c360-logo"
            src={C360_BRAND.logo.horizontal}
            alt="Championship 360 — The Football Institution"
          />
        </a>

        <div class="c360-top-actions">
          <div class="c360-balance" aria-live="polite">
            <small>Club account balance</small>
            <strong>{club ? "Balance unavailable" : "Not allocated"}</strong>
          </div>
        </div>
      </header>

      <div class="c360-layout">
        <aside class="c360-sidebar">
          <div class="c360-sidebar-label">MANAGER WORKSPACE</div>

          {NAVIGATION.map(group => (
            <div class="c360-nav-group" key={group.heading}>
              <div class="c360-sidebar-label">{group.heading}</div>
              {group.items.map(renderNavigationItem)}
            </div>
          ))}

          <div class="c360-sidebar-bottom">
            {(
              [
                "Settings",
                "How-to / User Guide",
                "About the Game"
              ] as Section[]
            ).map(renderNavigationItem)}
          </div>
        </aside>

        <main class="c360-main">
          <div class="c360-page-heading">
            <div class="c360-eyebrow">{details.eyebrow}</div>
            <h1>{details.title}</h1>
            <p>{details.description}</p>
          </div>

          <section class="c360-club-strip">
            <div>
              <small>YOUR CLUB</small>
              <strong>
                {clubLoading
                  ? "Checking club allocation…"
                  : club?.name ?? "Club allocation pending"}
              </strong>
            </div>

            <div class="c360-status">
              {club
                ? `${club.short_code} · ${club.stadium_name}`
                : "Your club details will appear here when allocation is complete."}
            </div>
          </section>

          <ManagerAllocationPanel
            hasClub={clubLoading || Boolean(club)}
          />

          {section === "Overview" ? (
            <>
              <h2 class="c360-section-title">Manager's attention</h2>

              <div class="c360-grid">
                <section class="c360-panel">
                  <div class="c360-panel-top">
                    <h3>Club situation</h3>
                    <span class="c360-panel-tag">CLUB</span>
                  </div>

                  <p>
                    Your club identity and current institutional position.
                  </p>

                  <div class="c360-empty">
                    {clubLoading
                      ? "Loading your club information."
                      : club
                        ? `Club profile connected: ${club.name}.`
                        : "No active club is currently linked to this manager account."}
                    {clubError && <div>{clubError}</div>}
                  </div>

                  <div class="c360-quick-links">
                    <button type="button" onClick={() => navigate("Club")}>
                      Open club
                    </button>
                  </div>
                </section>

                <section class="c360-panel">
                  <div class="c360-panel-top">
                    <h3>Next match</h3>
                    <span class="c360-panel-tag">FIXTURES</span>
                  </div>

                  <p>Upcoming fixture and match preparation.</p>

                  <div class="c360-empty">
                    No fixture information is available yet.
                  </div>

                  <div class="c360-quick-links">
                    <button
                      type="button"
                      onClick={() => navigate("Football")}
                    >
                      Open football centre
                    </button>
                  </div>
                </section>

                <section class="c360-panel">
                  <div class="c360-panel-top">
                    <h3>Squad pulse</h3>
                    <span class="c360-panel-tag">PLAYERS</span>
                  </div>

                  <p>Senior squad, youth players and availability.</p>

                  <div class="c360-empty">
                    Squad information will appear when club and player records
                    are available.
                  </div>

                  <div class="c360-quick-links">
                    <button type="button" onClick={() => navigate("Squad")}>
                      Open squad
                    </button>
                  </div>
                </section>

                <section class="c360-panel">
                  <div class="c360-panel-top">
                    <h3>Club progress</h3>
                    <span class="c360-panel-tag">DEVELOPMENT</span>
                  </div>

                  <p>
                    Development, recruitment and institutional operations.
                  </p>

                  <div class="c360-empty">
                    Your club's progress indicators will appear here as game
                    systems become available.
                  </div>

                  <div class="c360-quick-links">
                    <button
                      type="button"
                      onClick={() => navigate("Development")}
                    >
                      Development
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("Transfers")}
                    >
                      Transfers
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("Club Operations")}
                    >
                      Operations
                    </button>
                  </div>
                </section>
              </div>
            </>
          ) : (
            <section class="c360-panel c360-single-panel">
              <div class="c360-panel-top">
                <h3>{section}</h3>
                <span class="c360-panel-tag">CHAMPIONSHIP 360</span>
              </div>

              <p>{details.description}</p>

              <div class="c360-empty">
                {section === "About the Game"
                  ? "Championship 360 is a browser-based football management simulation built around the idea that a football club is more than its first team. It is an institution shaped by its people, decisions, resources, football culture and history."
                  : section === "How-to / User Guide"
                    ? "The user guide will explain the manager workspace and each game system as those systems are brought online."
                    : section === "Settings"
                      ? "Account and workspace settings will be made available here. Your current signed-in account remains active."
                      : club
                        ? "This area is part of the manager workspace. Its working game features will connect as the corresponding systems are implemented."
                        : "This area is ready for your club. Club-specific information will appear here after allocation; no sample club or player data is being displayed."}
              </div>
            </section>
          )}

          <footer class="c360-footer">
            <div class="c360-footer-brand">
              <strong>{C360_BRAND.name.toUpperCase()}</strong>
              {" · "}
              {C360_BRAND.descriptor}
              <br />
              {C360_BRAND.tagline}
            </div>

            <div class="c360-footer-account">
              <span class="c360-footer-email">{email}</span>
              <button
                class="c360-signout"
                type="button"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </div>

            <div class="c360-layout-switch" aria-label="Website layout preference">
              <span class="c360-layout-switch-label">SITE LAYOUT</span>

              <button
                type="button"
                class={`c360-layout-button ${
                  layoutPreference === "auto" ? "active" : ""
                }`}
                aria-pressed={layoutPreference === "auto"}
                onClick={() => changeLayout("auto")}
              >
                Automatic
              </button>

              <button
                type="button"
                class={`c360-layout-button ${
                  layoutPreference === "desktop" ? "active" : ""
                }`}
                aria-pressed={layoutPreference === "desktop"}
                onClick={() => changeLayout("desktop")}
              >
                Desktop Site
              </button>

              <button
                type="button"
                class={`c360-layout-button ${
                  layoutPreference === "mobile" ? "active" : ""
                }`}
                aria-pressed={layoutPreference === "mobile"}
                onClick={() => changeLayout("mobile")}
              >
                Mobile Site
              </button>
            </div>
          </footer>
        </main>
      </div>

      <nav class="c360-mobile-nav" aria-label="Main navigation">
        {primaryItems.map(item => (
          <button
            key={item}
            type="button"
            class={section === item ? "active" : ""}
            onClick={() => navigate(item)}
          >
            {item}
          </button>
        ))}

        <button
          type="button"
          class={section === "Settings" ? "active" : ""}
          onClick={() => navigate("Settings")}
        >
          Settings
        </button>

        <button
          type="button"
          class={section === "How-to / User Guide" ? "active" : ""}
          onClick={() => navigate("How-to / User Guide")}
        >
          User Guide
        </button>

        <button
          type="button"
          class={section === "About the Game" ? "active" : ""}
          onClick={() => navigate("About the Game")}
        >
          About
        </button>
      </nav>
    </div>
  );
}

