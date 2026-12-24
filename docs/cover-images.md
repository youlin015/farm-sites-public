# Cover images

Article covers are AI-generated illustrations, produced by Codex (`image_generation` feature) and attached to articles as `coverImage`.

## Spec

- Size: 1200×675 (16:9), saved as WebP, quality ~82, target < 200 KB
- Path: `sites/<siteId>/covers/<slug>.webp`, served at `https://<site>/covers/<slug>.webp` (Hosting caches it as immutable — to replace an image, save it under a new name such as `<slug>-v2.webp`)
- `coverImage.credit`: `AI 生成示意圖`; `coverImage.sourceUrl`: the site's home URL
- `coverImage.alt`: one Traditional Chinese sentence describing what the picture shows (not the article title)

## Hard rules (all sites)

- No text, letters, numbers, or watermarks anywhere in the image (AI-rendered CJK text is usually wrong)
- No real, identifiable people; no brand logos, trademarks, team kits, or real company names
- No gore, injury, nudity, or frightening imagery
- Editorial illustration, not photorealistic news photos — nothing that could be mistaken for a real event photo

## Site styles

### financekinghd 財經小王

- Style: clean editorial illustration with soft grain texture, warm off-white background
- Colour: objects keep their natural, true-to-life colours (wood is brown, plants are green, sky is light blue, buildings in natural brick/stone tones). Warm, balanced palette. The brand blue (#1e40af) may appear only as one small accent (e.g. a cloth, a ribbon) — never as a colour wash, never tinting trees, buildings or shadows blue
- Mood: calm, educational, trustworthy
- Never: rising candlestick/stock charts, piles of cash, gold bars as wealth, arrows shooting up, ticker symbols, currency signs suggesting profit, luxury lifestyle, anything implying "get rich" or an investment recommendation
- Scam-awareness topics: show caution (a phone with a warning shield, a padlock), never show a scammer's face

### newskinghd 時事小王

- Style: calm, neutral editorial illustration with soft grain, light grey or warm off-white background; symbolic objects (ballot box without markings, a gavel, a stack of documents, a generic legislative chamber, a balance scale, a globe) rather than scenes of conflict
- Colour: natural, muted, true-to-life colours. Never let one political party colour dominate: avoid images that are mostly blue, green, white-and-teal or yellow; the brand slate (#475569) may appear as one small accent
- People: only generic, non-identifiable illustrated figures (seen from behind or side, simple faces); never depict a real politician, official, judge or public figure, and never caricature anyone
- Never: party logos or colours as the theme, national or party flags as the main subject, real government emblems or seals, real buildings that identify one side, protest violence, police clashes, weapons, burning objects, crying victims, anything that takes a side or mocks a group

### daily-health 日日健康

- Style: soft, friendly editorial illustration with gentle grain, warm off-white or light natural background; everyday Taiwanese daily-life settings (home, office, park, convenience store, night market food) where relevant
- Colour: natural, true-to-life colours, fresh and warm (greens, warm wood, soft daylight). Never a single-colour wash
- People: allowed only as generic, non-identifiable illustrated figures (simple faces or seen from behind/side); diverse ages
- Never: needles, blood, pills spilling out, surgery, X-rays, before/after body comparisons, scales showing weight loss, anything frightening, anything implying a cure or treatment result; for mental-health topics use calm, hopeful imagery (never a person in despair)

### sportkinghd 運動小王

- Style: lively editorial illustration with soft grain, dynamic composition; for history topics a warm vintage feel matching the era
- Colour: natural, true-to-life colours with energetic warm accents. Never a single-colour wash
- People: only generic, non-identifiable athletes (silhouettes, motion, seen from behind or side, no recognisable faces); never depict a real named athlete
- Never: team kits, national flags as the main subject, sponsor/brand logos, Olympic rings or any official emblems, trophies with readable engraving, scoreboards with numbers, injuries
