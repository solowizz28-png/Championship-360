
# Championship 360 — Player Development Specification

**Specification version:** 0.2  
**Status:** Approved initial implementation and test baseline  
**System:** Player Development Engine  
**Package:** `packages/development`  
**Primary implementation:** `packages/development/src/engine.ts`

---

## 1. Purpose

The C360 Player Development system models the progression, physical condition and training-related risks of professional footballers over time.

Player development must be influenced by:

- Age and developmental stage
- Professionalism
- Current fitness
- Accumulated fatigue
- Training workload
- Training drill selection
- Natural fitness
- Injury proneness
- Individual development potential
- Individual blooming profile

The system must reward sensible long-term development decisions while making excessive workloads progressively less productive and more physically risky.

The numerical model in this document is the initial approved baseline. Changes to its equations or numerical values must be treated as deliberate balancing changes, not undocumented implementation adjustments.

## 2. Core principles

1. Development is gradual and cumulative.
2. Training workload has a finite productive capacity.
3. Excessive training creates diminishing returns.
4. Training and match participation affect fitness and fatigue.
5. Player attributes cannot exceed their defined skill maximum.
6. Player skill-index development cannot exceed the player's potential skill index.
7. Unused fractional development XP carries forward.
8. Extraordinary development is possible through the blooming mechanic.
9. Goalkeepers use an automatic training programme.
10. The engine must produce deterministic results when supplied with a controlled random source.

## 3. Player attributes and skill structure

The development engine uses the canonical skill definitions from:

`packages/rules/src/data.ts`

- Outfield players have 25 skills.
- Goalkeepers have 12 skills.
- The maximum value of an individual skill is 10.
- Individual skill values must be integers from 1 to 10.

The engine uses the existing rules package for skill-index calculations and skill importance weights.

It must not introduce a competing definition of player skills.

## 4. Training workload

### 4.1 Standard workload

Each standard outfield training assignment consumes:

**25 workload units.**

A player may receive up to six assignments in a week.

| Assignments | Workload |
|---:|---:|
| 1 | 25 |
| 2 | 50 |
| 3 | 75 |
| 4 | 100 |
| 5 | 125 |
| 6 | 150 |

Normal productive capacity is 100 workload units per week.

Workload above 100 remains possible, but is subject to diminishing returns and increased physical risk.

### 4.2 Outfield drill catalogue

Each drill distributes its allocated training XP across its target skills according to the percentages below.

| Drill | Skill allocation |
|---|---|
| Finishing | Finishing 45%, Off the Ball 20%, Composure 20%, First Touch 15% |
| Long Shooting | Long Shots 45%, Composure 20%, Finishing 20%, Decisions 15% |
| Passing | Passing 45%, Vision 25%, Decisions 20%, Teamwork 10% |
| Ball Control | First Touch 40%, Dribbling 30%, Balance 15%, Agility 15% |
| Crossing | Crossing 45%, Dribbling 20%, Pace 15%, Vision 20% |
| Defending | Tackling 35%, Marking 30%, Positioning 20%, Anticipation 15% |
| Heading | Heading 45%, Jumping 25%, Strength 15%, Positioning 15% |
| Set Pieces | Set Pieces 50%, Composure 20%, Passing 15%, Vision 15% |
| Speed | Pace 45%, Acceleration 35%, Agility 10%, Stamina 10% |
| Strength | Strength 45%, Balance 20%, Jumping 20%, Stamina 15% |
| Endurance | Stamina 45%, Work Rate 30%, Teamwork 15%, Strength 10% |
| Agility | Agility 45%, Balance 35%, Acceleration 10%, First Touch 10% |
| Decision Making | Decisions 40%, Anticipation 30%, Positioning 20%, Composure 10% |
| Positioning | Positioning 45%, Anticipation 25%, Off the Ball 20%, Teamwork 10% |
| Vision | Vision 45%, Passing 25%, Decisions 20%, Teamwork 10% |
| Composure | Composure 45%, Decisions 20%, First Touch 15%, Finishing 10%, Set Pieces 10% |
| Team Play | Teamwork 40%, Work Rate 25%, Passing 20%, Decisions 15% |

Every drill's allocation must total exactly 100%.

### 4.3 Goalkeeper training

Goalkeepers do not receive manual outfield drill assignments.

They automatically receive a 100-unit weekly training programme.

The programme consists of:

- 70% balanced development
- 30% targeted development

The balanced portion distributes XP equally across four programme areas.

The targeted portion focuses on the three weakest relevant skills, taking skill importance into account.

#### Goalkeeper programme areas

**Shot Stopping**
- Reflexes
- Handling
- One-on-Ones
- Positioning

**Command of Area**
- Aerial Command
- Positioning
- Jumping
- Anticipation

**Distribution**
- Distribution
- Decisions
- Composure
- Positioning

**Conditioning**
- Agility
- Strength
- Jumping
- Anticipation

## 5. Weekly development XP

The weekly XP pool is calculated using:

\[
XP = 8 \times W \times A \times P \times C \times F \times O
\]

Where:

| Variable | Meaning |
|---|---|
| W | Workload multiplier |
| A | Age multiplier |
| P | Professionalism multiplier |
| C | Fitness condition multiplier |
| F | Fatigue multiplier |
| O | Overload multiplier |

### 5.1 Workload multiplier

\[
W = \frac{\min(workload,100)}{100}
\]

Workload above 100 does not increase the productive workload multiplier.

### 5.2 Age multiplier

| Age | Multiplier |
|---|---:|
| 15–17 | 1.20 |
| 18–20 | 1.15 |
| 21–23 | 1.05 |
| 24–26 | 0.90 |
| 27–29 | 0.72 |
| 30–32 | 0.50 |
| 33+ | 0.30 |

### 5.3 Professionalism multiplier

Professionalism is rated from 1 to 10.

\[
P = 0.90 + 0.02 \times professionalism
\]

### 5.4 Fitness multiplier

Fitness is rated from 0 to 100.

\[
C = 0.55 + 0.45 \times \frac{fitness}{100}
\]

### 5.5 Fatigue multiplier

Fatigue is rated from 0 to 100.

\[
F = \max(0.55,\ 1-\frac{fatigue}{200})
\]

### 5.6 Overload multiplier

\[
O = \max(0.40,\ 1-0.012 \times \max(0,workload-100))
\]

Overload reduces productive XP and cannot reduce the multiplier below 0.40.

### 5.7 XP distribution

The weekly XP pool is allocated according to each assigned drill's share of total workload.

Each drill then distributes its share across its defined target skills.

For goalkeepers, the automatic programme determines the distribution.

### 5.8 Skill progression

**100 XP = one skill point.**

Fractional XP is retained and carried into future development weeks.

Skill values cannot exceed 10.

When a skill increase would cause the player's calculated skill index to exceed their `potential_si`, the XP remains banked rather than being discarded.

The player's potential skill index is a development ceiling, not a direct target that every player must reach.

## 6. Physical condition

Training and match participation affect two separate physical-condition values:

- Fitness
- Fatigue

Both values are clamped between 0 and 100.

### 6.1 Daily fatigue calculation

\[
Fatigue_{new} =
Fatigue_{old}
+ 0.18T
+ 0.18M
- (3+0.25NF)
\]

Where:

- T = daily training units
- M = match minutes multiplied by match-intensity factor
- NF = natural fitness trait, rated 1–10

### 6.2 Daily fitness calculation

\[
Fitness_{new} =
Fitness_{old}
- 0.018T
- 0.025M
+ (0.30+0.04NF)
\]

Where:

- T = daily training units
- M = match minutes multiplied by match-intensity factor
- NF = natural fitness trait, rated 1–10

### 6.3 Recovery

The daily recovery component is included in both equations.

Natural fitness influences how efficiently a player recovers.

Future balancing work may introduce additional recovery influences, but must preserve the distinction between fitness and fatigue.

## 7. Injury probability

The daily injury probability is calculated using:

\[
p =
(0.00002
+ \max(0,fatigue-70)\times0.00004
+ \max(0,workload-100)\times0.000012)
\times(0.8+0.04IP)
\]

Where:

- Fatigue is the relevant fatigue value.
- Workload is the relevant weekly workload.
- IP is injury proneness, rated 1–10.

An injury event applies an immediate fitness penalty of eight points.

The engine uses a supplied random source to determine whether an injury event occurs.

### Injury system limitations

This initial specification establishes injury probability and the immediate fitness penalty.

It does not yet define the complete injury system, including:

- Injury categories and severity
- Injury duration
- Medical treatment
- Rehabilitation
- Match availability restrictions
- Return-to-training restrictions

Those mechanics require a separate specification and must be integrated with the match and weekly-cycle systems.

## 8. Extraordinary development — blooming

Some players have individual development windows.

The engine reuses the player's existing world-generation bloom profile.

### 8.1 Bloom windows

| Bloom profile | Eligible age |
|---|---|
| Early | 15–21 |
| Mid | 20–25 |
| Late | 23–27 |

### 8.2 Eligibility conditions

A player must:

- Be inside their individual bloom window.
- Complete at least 50 workload units in the week.
- Not be injured.

### 8.3 Bloom probability

The weekly probability is:

**0.25% per eligible week.**

### 8.4 Bloom bonus

When a bloom event occurs:

- One eligible skill is selected.
- The player receives an additional 20–35 XP in that skill.
- The normal skill maximum and potential skill-index ceiling still apply.
- Any XP that cannot immediately be converted into skill progression remains banked.

Blooming is an extraordinary development event, not a guaranteed progression path.

## 9. Validation and integrity requirements

The engine must reject invalid player data, including:

- Age below 15 or above 100.
- Fitness or fatigue outside 0–100.
- Professionalism, natural fitness or injury proneness outside 1–10.
- Potential skill index outside the supported range of 100–1000.
- Skill values below 1 or above 10.
- Non-integer skill values.
- Goalkeeper/outfield role mismatches.
- Negative XP bank values.
- Invalid training drill identifiers.
- More than six outfield drill assignments in a week.

The engine must use the canonical rules package for skill definitions and skill-index calculations.

## 10. Deterministic simulation

The development engine must accept a controlled random source.

This allows tests to reproduce:

- Injury events
- Non-injury outcomes
- Blooming events
- Skill selection
- Bloom bonus amounts

Production integration must provide a properly managed random source so that weekly development outcomes can be reproduced and audited where required.

## 11. Approved implementation baseline

The initial implementation is located at:

`packages/development/src/engine.ts`

Automated tests are located at:

`packages/development/test/engine.test.ts`

The root test command includes:

- `packages/rules/test/*.test.ts`
- `packages/worldgen/test/*.test.ts`
- `packages/competition/test/*.test.ts`
- `packages/development/test/*.test.ts`

The initial development implementation must be tested alongside the existing rules, world-generation, competition and database/authentication test suites.

## 12. Future integration requirements

The development engine is a calculation engine. It is not, by itself, the complete player training feature.

Future integration must address:

1. Persisting weekly training assignments.
2. Applying development results to the authoritative player records.
3. Scheduling daily physical-condition processing.
4. Processing weekly development reports.
5. Integrating match minutes and match intensity.
6. Integrating injury availability and recovery.
7. Providing player-specific training history.
8. Providing manager-facing training reports.
9. Integrating assistant-manager intervention at the weekly deadline.
10. Ensuring weekly processing cannot be duplicated or applied out of sequence.

The authoritative weekly processing boundary must be designed before adding database persistence.

The client must not be trusted to calculate or submit authoritative player progression.

## 13. Change control

Version 0.2 is the approved initial numerical test baseline.

Any future change to:

- XP equations
- Age multipliers
- Workload capacity
- Drill distributions
- Fatigue and fitness equations
- Injury probability
- Bloom probability
- Bloom bonus
- Potential skill-index restrictions

must include:

1. A documented reason for the change.
2. Updated automated tests.
3. Updated specification version.
4. Calibration evidence where numerical balance is affected.

**End of specification.**
