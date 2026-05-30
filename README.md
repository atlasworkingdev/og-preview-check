# og-preview-check

[![test](https://github.com/atlasworkingdev/og-preview-check/actions/workflows/test.yml/badge.svg)](https://github.com/atlasworkingdev/og-preview-check/actions/workflows/test.yml)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![dependencies](https://img.shields.io/badge/dependencies-0-blue)
[![license](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

You share your new site on X or WhatsApp and the preview is a grey box with the URL. Most of the time the cause is one of these: no Open Graph tags, a relative image URL, an image that is too small or too heavy, or a React / Vite app whose tags are only added by JavaScript, which link crawlers never run.

`og-preview-check` fetches your page the way those crawlers do and tells you exactly what the preview will be missing.

![og-preview-check output](docs/screenshot.png)

## What it checks

| ID | Severity | Problem |
| --- | --- | --- |
| `OG000` | high | The page does not answer 200 |
| `OG001` | high | The HTML is an empty app shell (`<div id="root"></div>`), so tags added at runtime are invisible to crawlers |
| `OG002` | medium / high | No `og:title` |
| `OG003` | medium / low | No description at all, or no `og:description` |
| `OG004` | high | No preview image |
| `OG005` | high | `og:image` is a relative URL |
| `OG006` | high | The image URL is broken or does not return an image |
| `OG007` | medium / low | The image is smaller than 600 x 315, or far from the 1.91:1 ratio |
| `OG008` | medium | The image is over 5 MB |
| `OG009` | low | The image is WebP, which some apps do not display |
| `OG010` | low | No `twitter:card`, so X shows a small card |
| `OG011` | low | No `og:url` or canonical link |
| `OG012` | low | No favicon declared |
| `OG013` | low | No `lang` on `<html>` |

The image is downloaded and its real size is read from the file (PNG, JPEG, GIF, WebP), not trusted from the tags.

## Installation

No install needed and no dependencies. You need Node.js 18 or newer.

```bash
npx github:atlasworkingdev/og-preview-check https://your-site.com
```

Or clone it and run it directly:

```bash
git clone https://github.com/atlasworkingdev/og-preview-check.git
node og-preview-check/bin/og-preview-check.js https://your-site.com
```

## Usage

```bash
npx github:atlasworkingdev/og-preview-check https://your-site.com
npx github:atlasworkingdev/og-preview-check https://your-site.com https://your-site.com/pricing
```

| Option | Description |
| --- | --- |
| `--timeout <seconds>` | Request timeout (default 10) |

Every command also accepts `--json` for machine-readable output and `--fail-on <high|medium|low|none>` to choose when the exit code is 1 (default: `high`). Exit code 2 means a usage error.

## The tags you need

```html
<title>Acme, invoices in one click</title>
<meta name="description" content="Send invoices in one click and get paid faster.">
<meta property="og:title" content="Acme, invoices in one click">
<meta property="og:description" content="Send invoices in one click and get paid faster.">
<meta property="og:image" content="https://acme.com/og.png">
<meta property="og:url" content="https://acme.com/">
<meta name="twitter:card" content="summary_large_image">
```

The image: 1200 x 630 px, JPEG or PNG, under 1 MB, absolute URL.

For a single-page app, put these in `index.html` itself. If each page needs its own preview, those pages need to be prerendered or server-rendered (Next.js, Astro, or a prerender step in your build).

Platforms cache previews. After a fix, refresh them with the LinkedIn Post Inspector or the Facebook Sharing Debugger, or share the URL with `?v=2` at the end.

## Limits

One request per URL, no JavaScript executed (on purpose: that is what crawlers see).

## Development

```bash
npm test
```

The tests use the built-in Node test runner, with a small local HTTP server instead of real websites.

## Contact

If it finds something and you'd rather have someone fix it, I'm on X: [@rivesandev](https://x.com/rivesandev).

## License

[MIT](LICENSE)
