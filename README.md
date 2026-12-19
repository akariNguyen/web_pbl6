# PhishGuard AI frontend

A React + TypeScript research dashboard for AI-assisted phishing website detection. It connects to the U-PIG backend (the `BEPBL6` repository) running on your own machine or LAN and shows model readiness. It never generates demo predictions.

How the six repositories of the project fit together and in which order to start them: see "Toàn bộ hệ thống" at the top of the [BEPBL6 README](https://github.com/SongHao-afk/BEPBL6#toàn-bộ-hệ-thống).

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`. Keep `VITE_API_URL=/backend/upig`; Vite dev and preview proxy this path to `UPIG_API_URL`, the address where BEPBL6 listens (for example `http://192.168.2.156:8010`; use the LAN IP of the machine that runs it), so the browser needs no CORS setup. Set `UPIG_API_KEY` to the backend's `API_KEY`. Restart Vite after changing environment variables.

```bash
npm run build
npm run lint
```

## API integration

The client calls `/backend/upig`, which the Vite proxy forwards to `UPIG_API_URL` (BEPBL6). Only BEPBL6 is called: brand identification, the BKB, the explanation and the Drive copy all come through its routes.

| Endpoint | Purpose |
| --- | --- |
| GET /health | Model readiness (model_loaded) |
| GET /api/v1/model | U-PIG availability and architecture |
| POST /api/v1/predict | URL-only prediction |
| POST /api/v1/scans | Queue a crawl and prediction with { "url": "https://example.org/" } |
| GET /api/v1/scans/{scan_id} | Poll every second until completed or failed |

The scanner waits up to six minutes and displays backend job errors. A scan keeps running while you open other pages (the Website Scanner menu item shows a spinner) and its progress or result is shown again when you return. The scan job ID is kept in this browser tab's `sessionStorage`, so reloading the page resumes polling the same backend job instead of losing it; one scan runs at a time. The result shows the actual inference mode, validation threshold, HTML/screenshot capture statuses, final URL and any fallback warning. U-PIG returns one selected mode per scan; other modes remain unavailable. Captured PNG previews are held in backend memory for up to 30 minutes (30 images maximum, 6 MB each). The result includes screenshot_url; GET /api/v1/screenshots/{preview_id} returns the image. Expired or evicted previews return 404. Restarting the backend clears previews. Preview URLs are not stored in browser history.

With the Vite proxy the backend needs no CORS setting. Only a frontend that calls the backend directly needs its origin in the backend's `CORS_ORIGINS` (empty by default); restart the backend after changing it. The local proxy supplies the configured API key automatically. Website Scanner only requires a website URL. Do not put keys in VITE variables.

Configure CORS on FastAPI for the frontend origin. The backend must validate outbound URLs against SSRF and isolate any browser automation used for website crawling. For static production hosting, configure a reverse proxy for `/backend/upig` to the U-PIG backend (or configure backend CORS and HTTPS for a direct API URL). For public deployment keep shared credentials on an authenticated server-side proxy; `VITE_*` variables are visible to browsers and must never contain secrets.

## Local history

Successful results are saved in browser `localStorage` (up to 100). Query strings, fragments, URL credentials, and screenshots are excluded from saved history. The dashboard uses these records; detection rate only appears when saved results include ground-truth labels. Clearing history removes browser-local records only. This storage layer can later be replaced with a database-backed API.

## Opening a saved scan and scanning again

A row in History or on the Dashboard opens that scan in the scanner: the URL box shows that scan's URL and the saved result is shown without a new scan. **Scan Again** starts a new scan of the URL on screen (saved URLs have no query string). While another scan is running it only returns to that scan, because one scan runs at a time.

For another frontend origin without the Vite proxy, set `CORS_ORIGINS` in the backend `.env` and restart it. Extension scan history and web scan history are separate.

## Admin

Normal users see the dashboard, scanner, history and about pages. The admin opens `/admin` (no menu item links to it), signs in, and gets the **BKB Review** page (`/admin/bkb`) to approve or reject brands proposed for the BKB. The U-PIG backend checks the password against its stored hash and returns a token that expires after 8 hours; the token is kept in `sessionStorage` and sent as `X-Admin-Token`. The backend refuses the review routes without it, so hiding the page is not what protects them.

Local setup can set `UPIG_API_KEY` in ignored `.env.local`. Vite dev/preview adds it on the server for `/api/v1/` proxy requests. Restart Vite after changing it. The key is not included in frontend JavaScript.

## Brand identification display

Scans read `result.brand_analysis` from the U-PIG API (`app/brand_analysis.py` in BEPBL6, provider `brand_discovery`); the browser never calls a brand service itself. BEPBL6 matches the page with its Brand Knowledge Base (BKB) and, when `BRAND_DISCOVERY_URL` is set there, also asks the Brand_Discovery review server; see the BEPBL6 README.

The card shows the brand name, the scanned registered domain, the brand's official domains from the BKB, its BKB logo, the BKB entry (brand ID, matched by domain or by name) and a note with what the review server answered. Statuses: official domain match, suspected impersonation (one BKB brand matches by name but the domain is not one of its domains), brand identified, unknown, unavailable. Brand evidence never changes the U-PIG verdict.

Local history keeps the brand result without the logo image; for a brand that is in the BKB the logo is read again from `GET /api/v1/bkb/brands/{brand_id}/logos/0`.

## Model evidence

Scans are submitted with `"explain": true`, so completed results carry `result.xai` from the U-PIG API (`app/upig_model.py` in BEPBL6, `summarize_xai`; computed on the same URL, HTML and screenshot that were scored). The **Model evidence** panel shows:

- the URL + HTML score against its threshold, the final score with the screenshot, how many logits the screenshot moved it (within its cap) and whether it changed the decision, plus the screenshot model's own score (`xai.decision`, or the top-level `text_probability`, `text_threshold` and `screenshot_effect` when XAI is missing);
- the readable signs measured by Shapley over the signs found on the page (`xai.signs`, titles from the backend), the ones that count as reasons first, with the score without each sign and the page parts it names;
- exact Shapley values of each input (HOST, PATH, HTML, IMAGE) and of the links between them (`xai.nodes`, `xai.relations`);
- Integrated-Gradients attributions of the URL/HTML statistics and of the text spans (`xai.top_features`, `xai.top_text_regions`);
- the strongest Grad-CAM cells drawn over the captured screenshot (`xai.gradcam`).

Scores are phishing-logit units (above 0 toward phishing); Shapley values and Integrated Gradients are separate views and are never added. All fields are type-checked and length-bounded in `src/utils/xai.ts`; page text is untrusted and rendered as text only. `xai.status` other than `OK` shows a short "not available" note. Local history keeps the XAI (it holds no images).

The Vietnamese explanation with RAG sources (`result.explanation_url`) and `xai.retrieval_queries` are not used by the web app.
