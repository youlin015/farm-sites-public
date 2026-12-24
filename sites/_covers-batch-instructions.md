# Cover batch for one site

Inputs: SITE (given in the prompt), articles in `content/<SITE>/*.md`, rules in `docs/cover-images.md`
(hard rules + the `<SITE>` style section — follow them strictly).

For EVERY article in `content/<SITE>/` (read its front matter `slug`, `title`, `summary` and skim the body):
1. Skip it if `sites/<SITE>/covers/<slug>.webp` already exists.
2. Decide one simple, concrete scene that illustrates the article's topic and obeys every rule
   (no text/digits anywhere, no identifiable people, no logos/emblems, natural colours).
3. Generate ONE 16:9 image with the built-in image generation tool and save it as
   `sites/<SITE>/covers/<slug>.webp`, 1200×675, WebP quality 82, < 200 KB (resize/convert with Python Pillow).
4. Add an entry to `sites/<SITE>/covers/covers.json` (create the file if missing; keep existing entries):
   `"<slug>": "<one Traditional Chinese sentence describing what the picture shows, ending with 插畫>"`.

Do not modify any other files. At the end, list every slug with a one-line scene description.
