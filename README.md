# Kinlight

A two-keeper creature adventure that runs in the browser. A storm has put out the old lighthouse
over Saltmere, and the kin who lived along the coast have scattered. Grandma Wren hands you your first
kin. Then you set out to win back the four Lens Prisms from the island's Wardens and light the lamp again.

Everything is original: the creatures, story, pixel art (drawn by code), music and sound.

## Playing

Open the site, pick a journey slot, choose a name and a look, and press Z to talk to Grandma Wren.

| Key | Does |
| --- | --- |
| Arrow keys or WASD | walk (tap to turn, hold to walk) |
| Shift | run |
| Z, Space | talk, choose, confirm |
| X, Esc | back, cancel |
| Enter | open the menu |

Each journey is saved in your own browser (three slots). The game saves when you change area, and you
can save from the menu at any time.

## Playing together

1. One player opens the menu, chooses **Link** and then **Make a room**. The invite link is copied.
2. They send the link to the other player, who opens it in their own browser (or chooses
   **Link** and then **Join a room** and types the 6-letter code).
3. Each player sees the other walking around the island. Walk up to your friend and press Z to:
   - **Battle**: a friendly battle between your teams. Nobody's kin get hurt afterwards.
   - **Trade**: each player puts up a kin and both confirm.
   - **Squall**: fight a storm-swollen kin together, side by side, for a shared prize.
   - **Wave**: say hi.

The room is remembered, so the next time you load your journey you rejoin it automatically.

## Development

Needs Node 22 or newer.

```sh
npm install
npm run dev          # http://localhost:5173 (add ?mute=1 to silence it)
npm test             # battle engine and game data tests
npm run typecheck    # the game and the server
npm run net-check    # two fake players against the running dev server
npm run art          # writes art previews to art-preview/
```

- `src/`: the game in the browser (engine, art, maps, scenes, menus)
- `shared/`: the game rules used by both the browser and the server (kin, moves, the battle engine,
  the room protocol)
- `server/worker.ts`: a Cloudflare Worker with one Durable Object per room. It relays positions, runs
  battles between players with the shared engine, and swaps kin in trades.

## Deploying

The site runs on Cloudflare Workers.

```sh
npx cf auth login    # once
npm run deploy
```

## Rights

Copyright © 2026 Anugrah. All rights reserved. See [LICENSE](LICENSE).
