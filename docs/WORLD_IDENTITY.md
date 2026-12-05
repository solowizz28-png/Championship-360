# World and Identity

Working codename: Grassroots. Repo: Championship 360. Title ideas: Pitch & Plan, Chalkline, Gaffer's Ground.
Taglines: "Built on grass. Won on brains." / "From the dust pitch to the podium."
Theme: grassroots football and tactical acumen.

## 1. Divisions
- Premier Division, Championship Division, Professional Division, Amateur Division (top to bottom).
- 20 clubs each at launch, one division per tier (80 clubs, all AI-filled at start).
- 3 up and 3 down between neighbouring tiers. No playoffs.
- New managers start in Amateur. If Amateur is full, they overflow to Professional. Never directly into the top two.
- When fewer than 25% of Amateur clubs are free, a new regional Amateur division opens.
- Each tier has a starting template (cash, stadium, wage curve). Amateur = brief baseline (20m cash, 5,000 seats). Higher tiers scale up; the numbers come from simulation.

## 2. Club names
- Pattern: "{Locality} {Element}", for example Surulere Eclipse, Mushin Highlife, Ikorodu Baobab. About 20% get a suffix: United, Rovers or Athletic.
- Localities: the official list of Nigeria's 774 local governments, loaded from a verified source. Never typed from memory. The table also holds localities for other countries, for later.
- No two clubs in the same division share a locality.
- Elements (starting seeds, data-driven):
  - Nature: Harmattan, Baobab, Savanna, Mangrove, Rapids, Hornbill, Laterite, Lagoon.
  - Astrology: Eclipse, Zenith, Orion, Pleiades, Equinox, Comet, Sirius, Solstice.
  - Culture: Drummers, Adire, Durbar, Calabash, Ankara, Highlife, Juju.
- No sacred, religious or political references. A moderation list enforces this.
- Each element has a colour pair. Kits come from it. Away kits are chosen to contrast.
- Short code: 3 letters from the locality, unique within the division.
- Badges: a shape (6), two colours, a border pattern, and a glyph (locality initial or an element symbol). Drawn in the browser from small codes.
- Stadiums: "{Locality} {Playground / Pitch / Field / Park / Ground}".
- Derbies: clubs that share a state or zone.
- History: a founding year and a one-line origin. No invented trophies. Season 1 is the first real season.

## 3. Player names
- Four patterns: cultural given + cultural surname; urban given + cultural surname (most common in cities); cultural given + urban middle name + cultural surname; optional street nickname on the card, for example Tunde "Skillz" Bello.
- Name pools are stored per ethnic group and weighted by the club's locality. Cross-group mixing is a setting.
- Starter pools: Yoruba, Igbo, Hausa, Fulani, Ijaw, Ibibio, Efik, Tiv, Edo, Kanuri, Nupe, Igala, Idoma, Urhobo. More are added as data.
- Every list must be reviewed for cultural accuracy by someone who knows that culture. Unreviewed lists stay off in production.
- A block list stops generated names matching real famous players.
- Launch nationality: Nigeria only. The data model already supports others.

## 4. Appearance
About 16 stored number codes per player, drawn in the browser from SVG parts. No image downloads.
- Skin tones: 16. Face shapes: 8. Eye shapes: 10. Eyebrows: 8. Noses: 9. Mouths: 8. Ears: 5.
- Hairstyles: about 40 (fades, afros, twists, braids, cornrows, locs, high-tops, bald and more). Hair colours: 8.
- Facial hair: 16 styles. Limited options under 18.
- Gear: boot designs and colours, goalkeeper gloves, headband or sweatband, undershirt and sleeves, sock style, captain's armband.
- Part lists live in data. Adding parts never needs a rebuild. Stored codes never change meaning.
- Independence rule: skills, potential and traits are generated independently of name group, locality and appearance. A statistical test enforces this.

## 5. Look and feel
- Chalk-on-pitch tactics board: dark pitch-green and ink, chalk-white lines, one ochre accent. A light "daylight" variant.
- Flat vector shapes only. No photos, video, gradients or shadows.
- One icon sprite. System fonts plus one small display font.
- The tactics board uses X and O markers and run arrows as the visual signature.
- Copy tone: plain, street-pitch vocabulary.

## 6. Mobile and desktop
- One codebase, mobile-first.
- Mobile: bottom bar (Club, Squad, Tactics, Matches, Table), stacked cards, tap-to-place on the tactics board.
- Desktop: side menu, multi-panel screens, drag-and-drop on the board.
- Every screen is checked at phone and desktop widths.

## 7. Data budget (checked in the build)
- App shell under about 150 KB compressed. A typical page under about 20 KB of data.
- A match replay is about 5 KB, fetched only when tapped.
- Offline-capable shell. Data Saver mode trims the replay to key moments.
- A build over budget fails.
- The framework (Next.js or a lighter setup) is chosen after a size test.
