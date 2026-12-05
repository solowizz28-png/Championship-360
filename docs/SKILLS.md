# Skills, Skill Index, Stars and Positions

Status: starting parameters (weights, thresholds, multipliers) live in config and are tuned by simulation. Structure and rules are fixed by decisions D-020 and D-021.

## 1. Definitions
- Skill: integer 1-10.
- Total Skill Points (TSP): sum of a player's skills. Outfield players have 25 skills (TSP 25-250). Goalkeepers have 12 (TSP 12-120).
- Skill Index (SI): SI = 1000 x sum(w_i x skill_i) / (10 x sum(w_i)), using the weights of the player's position profile. Range 100-1000.
- Potential Skill Index (PSI): the SI ceiling for the primary position. Development adds points to skills, steered by the position profile, until SI reaches PSI. Decline removes points skill by skill, physical skills first.
- Stars: a band of SI. Derived only. A cache column may exist but is never the source of truth.
- The match engine reads individual skills, never stars.

## 2. Outfield skills (25)
- Technical (10): Finishing, Long Shots, Heading, Passing, Crossing, Dribbling, First Touch, Tackling, Marking, Set Pieces.
- Mental (8): Vision, Decisions, Composure, Positioning, Off the Ball, Anticipation, Work Rate, Teamwork.
- Physical (7): Pace, Acceleration, Stamina, Strength, Agility, Jumping, Balance.

## 3. Goalkeeper skills (12)
- Goalkeeping (5): Reflexes, Handling, Aerial Command, One-on-Ones, Distribution.
- Mental (4): Positioning, Decisions, Composure, Anticipation.
- Physical (3): Agility, Jumping, Strength.

## 4. Traits (not part of TSP or SI)
Natural Fitness, Injury Proneness, Consistency, Professionalism, Ambition, Leadership, Temperament. Traits change development, fitness, morale and discipline only.

## 5. Position profiles
Weights: key = 3, supporting = 2, every other skill in the player's skill set = 1.
Set Pieces is weight 1 in every profile.

- GK key: Reflexes, Handling, Aerial Command, One-on-Ones, Positioning. Supporting: Distribution, Agility, Jumping, Anticipation, Decisions. Other: Composure, Strength.
- DC key: Tackling, Marking, Heading, Positioning, Strength, Jumping, Anticipation. Supporting: Composure, Decisions, Pace, Passing, Teamwork.
- DL / DR key: Tackling, Marking, Pace, Stamina, Positioning, Work Rate. Supporting: Crossing, Acceleration, Anticipation, Dribbling, Passing, Teamwork.
- DM key: Tackling, Positioning, Passing, Anticipation, Stamina, Teamwork. Supporting: Marking, Decisions, Composure, Work Rate, Strength, Vision.
- MC key: Passing, Vision, First Touch, Decisions, Stamina, Teamwork. Supporting: Composure, Dribbling, Work Rate, Long Shots, Tackling, Positioning.
- ML / MR key: Crossing, Dribbling, Pace, Stamina, Passing, Work Rate. Supporting: Acceleration, First Touch, Vision, Off the Ball, Agility, Teamwork.
- AMC key: Vision, Passing, First Touch, Dribbling, Decisions, Composure. Supporting: Off the Ball, Long Shots, Finishing, Agility, Balance, Teamwork.
- AML / AMR key: Dribbling, Pace, Acceleration, Crossing, Off the Ball. Supporting: First Touch, Finishing, Agility, Passing, Vision, Balance.
- ST key: Finishing, Off the Ball, Composure, Acceleration, Heading, First Touch. Supporting: Pace, Strength, Dribbling, Decisions, Jumping, Balance.

## 6. SI to stars (lower bound of each band)
0.5 stars: 0
1.0: 200
1.5: 280
2.0: 350
2.5: 420
3.0: 490
3.5: 560
4.0: 630
4.5: 710
5.0: 800

Academy floors in SI terms: current SI >= 280 (1.5 stars), PSI >= 490 (3.0 stars).
Star prospect (D-012): (SI >= 420 and PSI >= 710) or (SI >= 490 and PSI >= 630).

## 7. Positions
Twelve positions: GK, DL, DC, DR, DM, ML, MC, MR, AML, AMC, AMR, ST.
Wing-back and inverted fullback are roles, not positions.

Rules:
- A player has one primary position and at most one secondary.
- A goalkeeper has no secondary position. An outfield player never has GK.
- The secondary must be adjacent to the primary.

Adjacency (symmetric):
- DC: DL, DR, DM
- DL: DC, DR, ML
- DR: DC, DL, MR
- DM: DC, MC
- MC: DM, AMC, ML, MR
- ML: MR, MC, AML, DL
- MR: ML, MC, AMR, DR
- AMC: MC, AML, AMR, ST
- AML: AMR, AMC, ML, ST
- AMR: AML, AMC, MR, ST
- ST: AMC, AML, AMR

## 8. Positional effectiveness multiplier (starting parameters)
- Primary position: 1.00
- Secondary position: 0.90, rising to 1.00 with appearances
- Not registered, but adjacent: 0.65
- Not registered, not adjacent: 0.50
- Outfield player in goal: 0.20
Both the primary and secondary SI are shown on the player card.

## 9. Storage notes
- players.role_group is 'outfield' or 'gk' and never changes.
- player_skills is one wide row per player: 30 smallint columns with a CHECK of 1-10. The 25 outfield skills plus the 5 goalkeeping-only skills (Reflexes, Handling, Aerial Command, One-on-Ones, Distribution). Goalkeepers reuse the shared outfield columns for Positioning, Decisions, Composure, Anticipation, Agility, Jumping and Strength.
- A CHECK constraint ties which columns are filled to role_group.
- player_positions holds at most 2 rows per player (slot: primary or secondary). A trigger checks adjacency and the GK rules.
- Player condition (fitness, morale, injury) lives in a separate table.
