# Sahibinden Instagram Generator

Chrome extension that turns a sahibinden.com listing into an Instagram post (JPG) and story video (MP4). Everything renders locally in the browser: no server, nothing uploaded.

```
extension/   Chrome extension (MV3); renders with Canvas + WebCodecs
server/      Landing and privacy pages only (Next.js, hosted on Hostinger)
scripts/     pack-extension.sh builds extension.zip for the Web Store
```

## Features

- Post 1080×1350 (4:5) with 3 layouts: Tam fotoğraf, Çerçeveli, Kolaj
- Story 1080×1920, 30 fps, 3 s per photo + 2.5 s agent card, 3 layouts: Editoryal, Bilgi kartı, Bölünmüş
- 6 ready themes plus a custom agency color
- Live preview in the popup (the story preview plays); pick and order photos (up to 8)
- Reads price, title, location, property type, m², rooms, floor and listing number from the page
- Settings sync across the user's Chrome profile

## How it works

1. `popup.js` runs `scrape.js` in the listing tab and shows the preview with the `render/` modules.
2. On export, `background.js` queues the job and sends it to an offscreen document (`offscreen.js`), so it keeps running after the popup closes.
3. The offscreen document draws frames to an `OffscreenCanvas`, encodes H.264 with `VideoEncoder`, muxes with the vendored `mp4-muxer`, and the worker saves the file to `Downloads/Sahibinden/`.

Needs Chrome 116+.

## Development

- Load unpacked: `chrome://extensions` → Developer mode → Load unpacked → `extension/`.
- Without the extension: serve `extension/` over HTTP (e.g. `python3 -m http.server -d extension 8765`) and open
  - `dev/harness.html`: every layout with sample data (`?theme=gold`, `?theme=custom&color=%23F2E8CF`, `?long=1`, `?nologo=1`), plus a video render button
  - `dev/popup.html`: the real popup with stubbed `chrome.*` APIs
- Package: `scripts/pack-extension.sh` (leaves out `dev/`), then upload `extension.zip` to the Web Store.

## Server

```bash
cd server && npm install && npm run dev
```

Static landing page and privacy policy (`/privacy`). Deployed to Hostinger; see `server/.hostinger/site.json`.

## Third-party

- Archivo font (SIL OFL), `extension/fonts/`
- mp4-muxer 5.2.2 (MIT), `extension/vendor/`
