# GhostNote

A client-side encrypted, burn-after-reading note-sharing web app. Write a password, API key, or private note, encrypt it in the browser with AES-GCM (256-bit), and share a one-time link whose decryption key stays in the URL `#fragment`.

## Features

- **Client-side encryption:** Uses the browser's built-in Web Crypto API (`crypto.subtle`) with AES-GCM 256-bit encryption and a random 12-byte IV per note—no third-party crypto dependencies.
- **Fragment-based key sharing:** The exported raw key is URL-safe Base64-encoded and appended after `#` (`/s/:id#<key>`), so standard browsers keep it out of HTTP requests sent to the backend.
- **Click-to-reveal gate:** Opening `/s/:id#<key>` displays a confirmation screen (`RevealView`) before fetching the note, preventing link-preview bots or React StrictMode double-renders from burning the secret prematurely.
- **Burn-after-reading & TTL expiration:** Notes are deleted from Cloudflare KV on read and auto-expire based on a user-selected TTL between **60 seconds** and **24 hours** (`86400` seconds), with `sec`, `min`, and `hrs` units.
- **Formatting preservation:** Uses `<textarea>` input and `whitespace-pre-wrap` / `wrap-break-word` display so line breaks, indentation, spaces, and UTF-8 characters remain intact.
- **One-click clipboard copy:** Copy buttons on both the share-link view and decrypted-note view use `navigator.clipboard.writeText()` with temporary confirmation state.

## How It Works

### Creating a Note (`/`)
1. User enters a secret message and chooses an expiration time (`60s`–`24h`).
2. `encryptMsg()` generates a fresh 256-bit AES-GCM key and a random 12-byte IV, encrypts the UTF-8 encoded message, and encodes `ciphertext`, `iv` (Base64), and `key` (URL-safe Base64).
3. The frontend sends `POST /api/secrets` with `{ ciphertext, iv, ttl }`—without the plaintext or key.
4. The Cloudflare Worker validates the payload, stores `{ ciphertext, iv }` in KV with the requested TTL, and returns `201 { id }`.
5. `ReadyView` builds and displays `<origin>/s/<id>#<key>` alongside the formatted expiration duration (`formatTtl`).

### Reading a Note (`/s/:id#<key>`)
1. If either the ID or `#key` is missing, the app renders `DestroyedView` immediately without calling the API (avoiding burning a secret the user cannot decrypt).
2. Otherwise, `RevealView` waits for the user to click **Reveal & Destroy Secret**.
3. On click, the frontend calls `GET /api/secrets/:id`, receives `{ ciphertext, iv }`, and the Worker deletes the stored entry.
4. `decryptMsg()` imports the `#key` from the URL fragment and decrypts the ciphertext locally.
5. On success, `OpenedView` displays the decrypted message; on `404` or decryption/request failure, the app switches to `DestroyedView`.

## Security Model

| Data | Browser (Client) | Backend (`ghostnote-api` / KV) |
| --- | --- | --- |
| Plaintext message | Encrypted on create, decrypted on reveal | Not sent |
| Decryption key (`#fragment`) | Generated locally, stored in the URL hash | Not sent in HTTP requests |
| Ciphertext & IV | Encoded/decoded as Base64 | Stored temporarily until read or TTL expiry |
| TTL (seconds) | Validated as integer `60`–`86400` | Passed to KV expiration |

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Axios, Web Crypto API (`crypto.subtle`)
- **Backend:** Cloudflare Workers (`ghostnote-api`), Cloudflare KV (`MY_KV` binding), CORS middleware, Zod schema validation

## Frontend Structure

```text
public/
  image.png        # App icon used in the header
src/
  App.tsx          # Routing logic and Create, Ready, Reveal, Opened, and Destroyed views
  utils.ts         # encryptMsg, decryptMsg, and formatTtl helpers
```

The backend API is deployed separately as a Cloudflare Worker at:
```text
[https://ghostnote-api.soumyadipar12.workers.dev](https://ghostnote-api.soumyadipar12.workers.dev)
```

## API Reference

### Create a Secret
`POST /api/secrets`

Request body:
```json
{
  "ciphertext": "<base64-encoded AES-GCM ciphertext>",
  "iv": "<base64-encoded 12-byte IV>",
  "ttl": 3600
}
```

Response (`201 Created`):
```json
{
  "id": "9b1deb4d3b7d"
}
```

### Retrieve & Destroy a Secret
`GET /api/secrets/:id`

Response (`200 OK`):
```json
{
  "ciphertext": "<base64-encoded AES-GCM ciphertext>",
  "iv": "<base64-encoded 12-byte IV>"
}
```

Subsequent requests, expired notes, or invalid IDs return `404 Not Found`.

## Local Development

### Prerequisites
- Node.js (LTS recommended) and `npm`
- A modern browser running in a secure context (`http://localhost` or `https://`), required for `crypto.subtle` and the Clipboard API

### Run the Frontend
```bash
npm install
npm run dev
```

Vite typically serves the app at `http://localhost:5173`. Note that `src/App.tsx` currently points directly to the deployed Worker URL (`https://ghostnote-api.soumyadipar12.workers.dev`). To point it at a local Worker (typically `http://localhost:8787`), replace the hardcoded URL with a single constant or an environment variable:

```env
VITE_API_URL=http://localhost:8787
```

Then reference `${import.meta.env.VITE_API_URL}` in `CreateView` and `RevealView` and restart `npm run dev`.

### Backend Notes (`ghostnote-api`)
When running or redeploying the Cloudflare Worker:
- Ensure the KV namespace is bound to `MY_KV`.
- Configure the CORS middleware to allow your frontend origin (`http://localhost:5173` for local dev, plus your production domain).

## Deployment

### Frontend (Static Host / Vercel)
Because `/s/:id` routes are handled client-side, configure a fallback rewrite so direct visits to note links serve `index.html` instead of a host `404`.

For Vercel, add `vercel.json` at the frontend root:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

After deploying the frontend, add the deployed origin to the Worker's CORS allowlist and redeploy `ghostnote-api`.

## Known Limitations & Potential Improvements

- **Base64 payload expansion vs. 20,000-character counter:** Base64 encoding adds ~33% size overhead on top of the 16-byte AES-GCM authentication tag. Plaintexts approaching 20,000 characters (or fewer with multi-byte UTF-8 characters/emojis) expand past ~26,700 Base64 characters and can fail a backend `.max(20000)` validation check with a `400` error. Raise the backend limit (e.g., `30000`+) or cap the frontend `<textarea>` lower (around ~14,000 ASCII characters).
- **Cloudflare KV eventual consistency:** KV deletes propagate asynchronously across edge locations, so nearly simultaneous `GET` requests from different regions could theoretically read the same note before deletion propagates. For strict single-read guarantees under concurrent load, swap KV for a Durable Object.
- **Error feedback:** Invalid TTL inputs and failed `POST` requests currently log to `console.error` rather than displaying an inline UI error message. Similarly, `RevealView` maps all failed requests (including temporary network failures) to `DestroyedView`.
- **API URL centralization:** Moving the Worker URL into a single `API_URL` constant backed by `VITE_API_URL` avoids duplicating it in both `CreateView` and `RevealView`.
- **Browser compatibility / secure context:** Opening the app over a plain `http://` LAN IP disables `crypto.subtle` and `navigator.clipboard`; use `localhost` locally or `https://` in production.