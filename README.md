# Stock screener (Finviz-style, free stack)

Static site + daily data job. No paid APIs, no server.

- `public/` – the website (screener, quote pages with charts, heat map, groups, Pro page)
- `scripts/build_data.py` – pulls free data (Nasdaq screener, Yahoo chart, SEC EDGAR) into `public/data/`
- `.github/workflows/deploy.yml` – runs every weekday after market close and deploys to GitHub Pages

## Settings
- Site name and AdSense ID: top of `public/assets/common.js`
- Pro payment link: `PAY_LINK` in `public/pricing.html`
- Repo variable `SEC_USER_AGENT`: "YourSite your@email.com" (SEC asks for a contact)

## Custom domain
Settings → Pages → Custom domain, then add the DNS records your registrar shows.

## Run locally
python scripts/build_data.py --limit 200 && python -m http.server -d public 8000
