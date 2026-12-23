# Amin Sharif - aminsharif.com

Static, self-hosted public website for **Amin Sharif**, built for GitHub Pages
on the custom domain `https://aminsharif.com`.

The repository contains the finished HTML, CSS, fonts, images and vanilla
JavaScript. There is no framework runtime, build step, server or database
required to serve it.

## Structure

- Clean directory routes: `about/index.html`, `services/<slug>/index.html`,
  `case-studies/<slug>/index.html`, `blog/<slug>/index.html`, `pricing/index.html`,
  `contact/index.html`, `request-proposal/index.html`,
  `book-consultation/index.html`, `book-consultation/confirmed/index.html`,
  `thank-you/index.html`, and related pages.
- Legacy root `.html` files and `/portfolio/...` routes are small redirect pages
  to the new clean URLs, preserving query strings and fragments.
- `css/base.css`, `css/site.css`, `css/cv.css` - layout and page styles.
- `js/config.js` - public site settings (contact email, FormSubmit endpoint and
  confirmation paths).
- `js/main.js` - header and mobile drawer, reveal animations, video facade,
  inquiry forms, pricing calculator, booking widget and confirmation-page
  enhancements.
- `fonts/` and `images/` - self-hosted fonts, Font Awesome webfonts and site
  images. No external font, icon or script CDN is used.
- `favicon.ico`, `logo.png`, `og.png`, `manifest.webmanifest`, `robots.txt`,
  `sitemap.xml` and `blog/feed.xml` - site metadata and discovery files.

## Static behaviour

- **Contact and proposal forms** validate in the browser using the same rules
  and messages as the public platform, then submit by AJAX to FormSubmit
  (`info@aminsharif.com`). On success they redirect to `/thank-you` with
  `kind=contact|proposal` and a generated `INQ-YYYY-NNNNN` reference.
- **Booking requests** calculate available slots in the browser for the chosen
  consultation type, date and IANA time zone. There is no booking API call:
  requests are sent through FormSubmit and redirect to
  `/book-consultation/confirmed` with a generated `APT-YYYY-NNNNN` reference.
  Appointments remain requests until confirmed by email.
- **Pricing calculator** reads the catalogue embedded in `pricing/index.html`
  (`#pricing-data`) and shows the same indicative planning ranges as the
  platform. Prices are estimates, not quotes.
- **Confirmation pages** read `kind`/`ref` query parameters to show the right
  notice and dispatch the conversion events (`aminsharif:conversion` and
  `window.dataLayer`).

FormSubmit requires a one-time activation for a new recipient address. If a
submission fails, the page shows an error and the visitor can email
`info@aminsharif.com` directly.

## Local preview

From the repository root:

```powershell
python -m http.server 8123 --bind 127.0.0.1
```

Open <http://127.0.0.1:8123/>. Directory routes such as `/services` resolve
through `services/index.html`; the legacy `.html` pages redirect to them.

## Deploying

Commit the static files and push to `main`; GitHub Pages is configured for
Actions, so `.github/workflows/pages.yml` publishes the repository root at
`https://aminsharif.github.io/` (no `CNAME` file is used). Keep the canonical
host as `https://aminsharif.com` in page metadata, `sitemap.xml` and
`robots.txt`.

Never place API keys, SMTP passwords, database credentials or `.env` files in
this repository. `js/config.js` contains only public endpoints and contact
details.
