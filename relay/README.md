# Last Car Running — Multiplayer Relay Guide

`relay/` is a minimal, game-agnostic WebSocket room relay (4-char room codes, up to 4 peers: 1 host + 3 guests, opaque JSON forwarding). Once deployed, it never needs to be redeployed for future game builds (`Builds 91–200+`) — all game rules, physics, snapshots, and build-version handshakes live in `dist/`.

---

## 1. Local 3-Tab Testing (Mac / Dev)

Start the local WebSocket relay (`ws://127.0.0.1:4191`) and static file server (`http://127.0.0.1:4189`) in two terminals from the repository root:

```bash
node relay/dev-relay.cjs
```

```bash
python3 -m http.server 4189 --bind 127.0.0.1 --directory dist
```

Then test with 3 browser tabs:
1. Open `http://127.0.0.1:4189` in Tab 1, click **Friends** → **Create room**, and note the 4-character room code (or click **Copy Invite Link**).
2. Open `http://127.0.0.1:4189?room=XXXX` in Tab 2 and Tab 3, click **Join room**, mark **Ready**, and click **Start match** on Tab 1.

`dist/net.js` automatically connects to `ws://127.0.0.1:4191` whenever the page is loaded on `localhost` or `127.0.0.1`.

---

## 2. One-Time $0/Month Cloudflare Deploy

`relay/worker.js` and `relay/room.js` run on Cloudflare Workers + SQLite-backed Durable Objects (`RoomRelay`) using the WebSocket Hibernation API (`ctx.acceptWebSocket`), configured in `relay/wrangler.toml`.

Deploy once from `relay/`:

```bash
cd relay && npx wrangler login && npx wrangler deploy
```

Wrangler prints the deployed Worker URL, e.g.:

```text
https://lcr-relay.<your-subdomain>.workers.dev
```

---

## 3. Point `dist/net.js` at Your Deployed Relay (Once)

Done in Build 100: the relay runs at `lcr-relay.lastcar.workers.dev`. Repeat this only if that address changes.

Open `dist/net.js` and update `PROD_RELAY_URL` near the top to your `wss://` Worker URL:

```js
const PROD_RELAY_URL = 'wss://lcr-relay.<your-subdomain>.workers.dev';
```

Commit and publish `dist/` as usual. Because `relay/` only handles room codes and opaque packet forwarding, future game updates (`Builds 91–200+`) only touch `dist/` and never require redeploying `relay/`.

---

## 4. Cloudflare Free-Tier Headroom

- **Included free limits:** 100,000 Durable Object requests a day. Twenty messages into the relay count as one request, and messages out are free, so that is about 2,000,000 messages a day ([Cloudflare pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)).
- **Measured use:** about 38 messages a second with two players and 115 with four. That is roughly **14 hours a day** for two players or **nearly 5 hours** for four, shared by every room.
- **Zero surprise bills:** Cloudflare Workers Free enforces a hard daily cap rather than charging overages unless you explicitly upgrade to a paid Workers plan.
