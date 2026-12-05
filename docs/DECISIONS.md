# Decision Log

Source of truth together with Master Brief v0.1.
C = confirmed by owner, A = approved recommendation, P = proposal pending simulation.

## Rules and control
- D-001 [C] One person, one account, one club; multiple devices allowed.
- D-002 [C] A club human-managed at any point in a season cannot go to another human until the next season.
- D-003 [C] Caretaker AI: lineup, formation, basic tactics, substitutions only. No transfers, contracts, loans, facilities, sponsorship or discretionary finance.
- D-004 [C] Academy hard floor: ages 15-18, current ability >= 1.5 stars, potential >= 3.0 stars.
- D-005 [C] Server-authoritative results and money; the client only renders.
- D-006 [A] Active managers keep club, squad, cash and facilities across seasons.
- D-007 [A] Clubs returned to the pool are standardised to their tier's template; surplus players go to the free-agent pool; the cash difference is a ledger entry.
- D-008 [A] 1 real day = 1 game day. Season = 91 match days + 14-day intermission. Age +1 at transition. Birth season stored. Scheduling in Africa/Lagos, stored in UTC. Age step is config.
- D-009 [A] Market v1: free agents + manager-to-manager fixed-price listings; 7-day listings; price band around valuation; 14-day relist lock; academy graduates not listable for one full season; termination fees go to the system; each transfer is one atomic ledger transaction.
- D-010 [C] NO squad caps, senior or youth. Matchday: 11 starters, 7 named subs, 5 changes, and enough players for a legal lineup. Youth players draw a small weekly stipend paid to the system (P, start 10k). Alert on unusually large rosters; never block.
- D-011 [A] Inactivity: reminders at 2 and 4 days; caretaker after 2 missed lineup locks or 5 days offline; same human may resume in-season; return to pool at transition after 21+ days inactive.
- D-012 [A] Star prospect: (current >= 2.5 and potential >= 4.5) or (current >= 3.0 and potential >= 4.0).
- D-013 [A] Tie-breaks: points, goal difference, goals scored, head-to-head points, seeded draw. 3 up / 3 down between tiers, no playoffs. Cup deferred.
- D-014 [A] Injuries and fatigue arrive in Phase 2. Academy Level 1 is a starter asset.
- D-015 [C] Match engine: event-level server simulation (seeded, versioned) with a 2D replay renderer on the client. Events carry pitch coordinates from day one.
- D-016 [C] Caretaker clubs never taken over by a human are dissolved at season end and replaced. Bankruptcy of such clubs within a season is acceptable.
- D-017 [C] Useful players from dissolved clubs go to the agent market or general transfer market.
- D-018 [C] Academy pulls are manual, every Sunday, active human managers only, never automatic. A pull yields prospect offers; a player exists only when accepted.
- D-019 [C] The economy must be designed against inflation: double-entry ledger with world treasury and burn accounts, weekly Economy Governor, parameter changes only at season start. Retune the brief's ~21% baseline margin to ~5% before Phase 2.
- D-020 [C] Skills are integers 1-10. Total Skill Points = sum of a player's skills. Skill Index (SI) = 1000 x sum(w x skill) / (10 x sum(w)). Stars are a band of SI.
- D-021 [C] Max two positions per player; the secondary must be adjacent to the primary.

## World and identity
- D-022 [C] Team name = locality + element (nature, astrology or culture).
- D-023 [C] Player name = cultural/tribal names + popular urban names.
- D-024 [C] Player appearance varies across faces, skin tone, hairstyles, facial hair and gear.
- D-025 [C] Divisions, top to bottom: Premier, Championship, Professional, Amateur.
- D-026 [C] Theme: grassroots football and tactical acumen.
- D-027 [C] Mobile and desktop versions; light on data.
- D-028 [A] Four tiers of 20 clubs at launch, 3 up / 3 down. Tier templates scale; Amateur = brief baseline (20m cash, 5,000 seats).
- D-029 [A] New managers start in Amateur, overflow to Professional, never directly into the top two. When fewer than 25% of Amateur clubs are free, open a regional Amateur division.
- D-030 [A] Club identity: "{Locality} {Element}" (about 20% with a suffix: United, Rovers, Athletic). Localities from the official LGA list. Element colour pairs drive kits. Procedural badges. Stadiums "{Locality} {Playground/Pitch/Field/Park/Ground}". Derbies from shared state or zone. Light history: founding year and origin line, no invented trophies.
- D-031 [A] Player names: four patterns (cultural+cultural, urban+cultural, cultural+urban middle+cultural, optional street nickname). Pools per ethnic group weighted by locality. Every list reviewed for cultural accuracy. Block list for real famous players.
- D-032 [A] Appearance: about 16 stored number codes per player, drawn in the browser from SVG parts. Skills, potential and traits are generated independently of name group, locality and appearance (tested).
- D-033 [A] Look: chalk-on-pitch tactics-board style, flat vector only, one icon sprite, one small display font. One responsive codebase: mobile bottom nav, desktop multi-panel.
- D-034 [A] Data budget, checked in the build: app shell ~150 KB compressed, page data ~20 KB, replay ~5 KB fetched on tap, Data Saver mode. Framework chosen after a size test.

## Accepted assumptions
- A-01 Only never-human clubs are dissolved. Clubs with any human history are standardised and kept. Promotion and relegation run first; the replacement takes the vacated division slot.
- A-02 No caretaker stabiliser. Human clubs with no sponsor offers get a guaranteed minimum offer (sized in Phase 2 simulation).
- A-03 AI clubs get one generated youth intake at creation; no weekly draws.
- A-04 A released player is useful if SI >= tier threshold, or age <= 21 and potential SI >= threshold. Others are archived with the career record kept.
- A-05 Dissolved-club cash is burned; new clubs get the 20m grant; both are system ledger entries.
- A-06 AI contracts run to at least season end; retirement happens only at transition.

## Process rules
- The Master Brief and this log are the source of truth. Confirmed decisions change only by explicit agreement.
- No gameplay code until the reference data, calculators and migrations pass tests.
- First milestone: register, get a club, set a legal lineup, see a simulated result, watch the table update. A full season runs in minutes with no duplicate results.
