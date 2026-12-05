# State Machines

Every state change is a server-side command inside one database transaction. Jobs are idempotent: each is keyed so a retry never repeats it.

## 1. Club control
States: POOL, HUMAN_ACTIVE, CARETAKER_HELD, RELINQUISHED, DISSOLVED.
- POOL -> HUMAN_ACTIVE: on allocation. Guard: no human has controlled this club this season (unique club_id + season_id).
- HUMAN_ACTIVE -> CARETAKER_HELD: 2 missed lineup locks, or 5 days offline.
- CARETAKER_HELD -> HUMAN_ACTIVE: the same human returns, any time in the season.
- HUMAN_ACTIVE or CARETAKER_HELD -> RELINQUISHED: voluntary, admin action, or administration threshold crossed. The club stays unavailable to other humans for the rest of the season.
- At transition: RELINQUISHED, or inactive 21+ days -> standardised to the tier template -> POOL.
- At transition: POOL clubs that never had a human -> DISSOLVED, then a replacement club is created in the vacated division slot.

## 2. Contract
States: OFFERED, ACTIVE, EXPIRED, TERMINATED, RETIRED, TRANSFERRED.
- OFFERED -> ACTIVE: accepted and registered.
- ACTIVE -> EXPIRED at end date. ACTIVE -> TERMINATED when a fee is paid. ACTIVE -> RETIRED at transition. ACTIVE -> TRANSFERRED on a completed sale.
- The wage is fixed while ACTIVE. A renewal is a new contract.
- Expiry cancels any open listing for that player.

## 3. Transfer listing (market v1)
States: LISTED, SOLD, EXPIRED, WITHDRAWN.
- LISTED lasts 7 game days.
- LISTED -> SOLD is one atomic transaction: ledger entries, registration change, new contract.
- Listing guards: player aged 18+, not retired, not under the graduate lock (one full season) or the 14-day relist lock, price inside the valuation band.
- Purchase guards: buyer has the cash, buyer and seller are different humans.
- Suspicious account pairs go to admin review.

## 4. Loan (Phase 3)
States: PROPOSED, ACCEPTED, ACTIVE, RETURNED, RECALLED.
- One active loan per player.
- The contract must cover the loan end date.
- RECALLED only if recall was agreed in the terms.

## 5. Sponsorship (Phase 2)
States: NO_SPONSOR, OFFERED, ACTIVE, EXPIRED.
- Humans only. Caretakers never take part.
- Payment is made upfront at acceptance, as a ledger entry.
- One active sponsor at a time.
- Human clubs with no offers get a guaranteed minimum offer.

## 6. Match
States: SCHEDULED, LINEUP_LOCKED, SIMULATING, COMPLETED, POSTPONED, VOID.
- SCHEDULED -> LINEUP_LOCKED one hour before kickoff, using the last valid tactics. Caretakers get an autopicked lineup.
- LINEUP_LOCKED -> SIMULATING -> COMPLETED. COMPLETED writes events, result and standings in one transaction.
- POSTPONED returns to SCHEDULED. Admin can set VOID.
- One result per fixture. The engine version and ruleset version are stored on the match.

## 7. Season
States: SETUP, ACTIVE, TRANSITION, INTERMISSION.
TRANSITION runs these steps in order. Each step is PENDING, RUNNING or DONE, so a retry skips finished steps:
1. Finalise fixtures, standings and awards.
2. Promotion and relegation.
3. Age players and process retirements.
4. Review human clubs; inactive ones return to the pool.
5. Standardise returned clubs to their tier template.
6. Dissolve never-human clubs: list useful players on the agent or transfer market, archive the rest, burn the cash.
7. Create replacement clubs with a template squad and the starting grant.
8. Prepare the allocation pool.
9. Generate the new season's fixtures.

## 8. Academy pull (Phase 4)
- The window is Sunday 00:00-23:59 Africa/Lagos: CLOSED -> OPEN -> PULLED.
- One pull per academy per Sunday. The result is stored before it is shown.
- Prospect offers: PENDING -> ACCEPTED, DECLINED or EXPIRED.
- Accepting an offer creates the player on a youth contract.
- Releasing a player under 18 archives them. An 18-year-old goes to the free-agent pool if useful, otherwise archived.
- A youth contract ends at the transition in which the player turns 19.
