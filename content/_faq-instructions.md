# Task: write FAQ items for every article

For each site folder `content/daily-health/`, `content/sportkinghd/`, `content/financekinghd/`, read every `*.md` article
(YAML front matter + markdown body) and write ONE file `content/<siteId>/faq.json`:

```json
{
  "<slug from front matter>": [
    { "q": "問題？", "a": "答案。" }
  ]
}
```

Rules (strict):
1. 2–3 questions per article, every article in the folder must appear (use the `slug` field, not the file name).
2. Questions: natural Traditional Chinese (Taiwan) questions a reader would actually type into Google or ChatGPT, ending with `？`. Do not repeat the article title verbatim; cover a different angle per question.
3. Answers: 40–90 Chinese characters, plain text (no markdown), self-contained (understandable without the article), direct answer in the first sentence.
4. Use ONLY facts already stated in that article. Do not add new numbers, dates, names, studies or claims. If unsure, leave it out.
5. Do not use any word listed in `sites/<siteId>/site.json` → `ymyl.bannedTerms.block` or `.warn` (substring match). Health: no diagnosis or treatment promises — suggest consulting a professional where relevant. Finance: no investment advice, no recommending products, no predicting prices.
6. Do not modify any other file. Write valid UTF-8 JSON (2-space indent).
At the end, report the number of slugs and questions per site.
