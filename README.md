# Sahibinden Instagram Generator

Generate Instagram Posts and Stories from sahibinden.com listings automatically.

## Project Structure

```
sahibinden-instagram-generator/
├── server/          # Next.js + Remotion backend
└── extension/       # Chrome Extension
```

## Features

- **Instagram Post (Image)**: 1080x1080 JPEG
- **Instagram Story (Video)**: 1080x1920 MP4, 3s per image (up to 6) with fade transitions + 2s agent ending screen
- Automatic image scraping from listing pages
- Agent branding (logo, name, phone)
- Blur-fill background for landscape images
- Chrome extension for one-click generation

## Server Setup

Needs Node 20.9+.

```bash
cd server
npm install
node scripts/bundle-remotion.mjs   # also part of npm run build
npm run dev
```

Server runs at `http://localhost:3000`

### API Endpoints

| Endpoint | Method | Output |
|----------|--------|--------|
| `/api/generate` | POST | JPEG image (1080x1080), first image only |
| `/api/generate-video` | POST | MP4 video (1080x1920) |

Renders run one at a time behind a short queue; when the queue is full the API answers `503`.
Tune with `RENDER_CONCURRENCY` (default 1) and `RENDER_MAX_QUEUE` (default 4).

### Request Body

```json
{
  "baslik": "Listing title",
  "fiyat": "2.500.000 TL",
  "konum": "Istanbul, Kadikoy",
  "images": ["base64...", "base64..."],
  "agentName": "Agent Name",
  "agentPhone": "0532 123 45 67",
  "agentLogo": "base64..."
}
```

## Chrome Extension Setup

1. Open Chrome: `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `extension/` folder
5. Navigate to any sahibinden.com listing
6. Click extension icon and use!

## Tech Stack

- **Server**: Next.js 16, Remotion, Sharp, TypeScript
- **Extension**: Chrome Manifest V3, JavaScript

## Notes

- Video generation takes 30-90 seconds
- Server must be running for extension to work
- Not deployable to Vercel (use Remotion Lambda for production)
