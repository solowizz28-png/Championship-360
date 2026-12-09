Nigeria World Data — Production Review Standard

Status: Draft — production data not yet approved
Country: Nigeria (NG)
Initial name groups: Yoruba, Igbo and Hausa
Purpose: Establish the quality requirements for Nigerian world-generation data before any live clubs or players are created.

1. Production data principles

1. Production data must be traceable to credible sources.
2. Sample and test data must never be treated as production-approved data.
3. A name must not be marked reviewed merely because it appears in an online name list.
4. Regional and cultural representation must not be inferred from stereotypes or unsupported demographic assumptions.
5. The initial three name groups are a starting scope, not a claim that they represent all Nigerian communities.
6. Additional Nigerian language and cultural groups must be supportable without redesigning the world-generation system.

2. Local government areas

The production locality register must use the recognised Nigerian administrative structure:

* 36 states and the Federal Capital Territory.
* 774 Local Government Areas.
* Correct LGA spelling and state assignment.
* No duplicate LGA records.
* No invented or unofficial locality names.

The initial production release may use a reviewed subset of LGAs, but the underlying data structure must support the full national register.

Reference dataset:
Nigeria Subnational Administrative Boundaries — Humanitarian Data Exchange (HDX), contributed by OCHA Nigeria and published through OCHA Field Information Services.

https://data.humdata.org/dataset/cod-ab-nga

The source dataset must be checked before importing locality records. Any changes to official spellings or administrative classifications must be documented.

3. Initial cultural name groups

The first launch dataset will contain:

* Yoruba
* Igbo
* Hausa

Each group must have its own independently reviewed given-name and surname collections.

Review requirements

Every proposed name must be checked for:

* Correct spelling and conventional written form.
* Whether it is genuinely used within the relevant community.
* Whether it is suitable for a fictional male footballer where applicable.
* Whether its use as a given name or surname is correct.
* Whether its inclusion could create an offensive, misleading or culturally inappropriate result.
* Whether any regional, dialect or religious qualification needs to be recorded.

Names with uncertain classification must remain outside the production pool until reviewed.

Cultural review

Each group requires review by someone with relevant cultural and linguistic knowledge. A general internet search is not a substitute for that review.

Useful background reading:

* University of Michigan, Global Feminisms Project — Nigerian naming conventions: https://sites.lsa.umich.edu/globalfeminisms/
* Kayode, The Cultural Context of Naming Systems Amongst the Yoruba of South West Nigeria (2022): https://doi.org/10.54272/sach.2022.v36n2a2
* Maduagwu, Ìgbò Personal Names: A Morpho-Semantic Study (2010): https://doi.org/10.1080/10228190903191017
* Shift in Igbo Personal Naming Patterns (2024): https://doi.org/10.3390/languages9100312

These references provide cultural context. They do not automatically approve individual names for the game.

4. Name-generation rules

The generator must not assume that all Nigerian naming traditions follow the same structure.

In particular:

* A Yoruba given name must not automatically be paired with an Igbo or Hausa surname.
* An Igbo given name must not automatically be paired with a Yoruba or Hausa surname.
* A Hausa given name must not automatically be paired with a Yoruba or Igbo surname.
* Cross-group combinations must be disabled by default until a culturally reviewed rule explicitly permits them.
* Urban or internationally familiar names may be used only under a separately defined and reviewed naming rule.
* Generated names must be checked against the protected real-person name blocklist.

A name group must remain independently identifiable in generated player records.

5. Locality and name-group weighting

Locality records may only use name-group weights when there is a defensible basis for those weights.

Do not assign ethnic percentages to an LGA based on guesswork.

Where reliable locality-level evidence is unavailable, use a documented neutral fallback rather than inventing demographic precision.

The system must allow locality weights to be reviewed and updated independently of the name pools.

6. Production approval checklist

Before a dataset is marked production-ready:

* [ ]	Locality records have been checked against the selected administrative source.
* [ ]	No duplicate locality identifiers or records exist.
* [ ]	Every active name group has a named review record and approval date.
* [ ]	Every name in an active pool has passed its group’s review.
* [ ]	Cross-group naming behaviour has been checked and disabled unless explicitly approved.
* [ ]	Locality weights have documented evidence or use the approved neutral fallback.
* [ ]	The real-person name blocklist has been checked.
* [ ]	Automated tests confirm that unreviewed groups cannot enter production generation.
* [ ]	A complete test world has been generated successfully.
* [ ]	The generated names and locality distribution have passed a human review.

7. Separation of sample and production data

packages/worldgen/src/data/sample.ts remains development and test data only.

It must not be imported by a production world-seeding command.

The production dataset will be maintained separately under:

packages/worldgen/src/data/nigeria.ts

Production generation must not use allowUnreviewed: true.

8. Launch scope and future expansion

The first Nigerian world will launch with the reviewed Yoruba, Igbo and Hausa name groups.

The data architecture must allow additional Nigerian communities to be introduced progressively, without replacing existing player identities or disrupting an active season.

No live world should be seeded until the production dataset and its validation tests have passed.
