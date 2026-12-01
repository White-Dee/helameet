# HelaMeet

**Live GitHub Pages App:** [https://white-dee.github.io/helameet/](https://white-dee.github.io/helameet/)

**HelaMeet** is a real-time browser video conferencing and collaborative room workspace built with **Next.js 16**, **React 19**, **Tailwind CSS 4**, **WebRTC / PeerJS**, **Drizzle ORM**, and **PostgreSQL** (with embedded **PGlite** for local full-stack mode and serverless browser persistence + PeerJS P2P cloud signaling for GitHub Pages static mode).

## Highlights

- **Instant Guest Access + Full Accounts**: Join or create rooms immediately with just a display name, or create an account to unlock a permanent personal studio room (`hela-...`) and synced meeting history.
- **WebRTC Mesh Video, Audio & Screen Sharing**: Peer-to-peer WebRTC negotiation (`RTCPeerConnection`) paired with resilient Server-Sent Events (SSE) + cursor-based delta synchronization.
- **Studio Avatar Stream & Presentation Fallback**: Includes a live 24fps HTML5 Canvas Virtual Studio Camera and Live Presentation Deck stream so calls, Picture-in-Picture, and local WebM recordings work even on machines without a webcam or inside restricted preview iframes.
- **Real-Time Collaboration Suite**:
  - **Multi-User Whiteboard**: Pen, highlighter, shapes, sticky notes, text labels, live peer laser pointers, undo, and PNG export.
  - **Shared Meeting Pad & Action Items**: Co-edited Markdown notes, quick agenda templates, assignable action items, and 1-click `.md` Meeting Brief export.
  - **Live Polls & Audience Q&A**: Instant multi-option polls with live percentage bars and crowd-upvoted Q&A queues.
  - **Room Chat**: Persistent messages, code snippet formatting, and host-pinned banners.
  - **Host Moderation & Waiting Room**: Room lock, waiting room admission queue, mute-all, speaker hand-raise queue, live closed captions (`CC`), and `+ Demo Peer` simulation for solo layout testing.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Database Configuration

- **Zero-config local mode (default)**: When `DATABASE_URL` is unset, HelaMeet automatically initializes an embedded PostgreSQL instance via `@electric-sql/pglite` in `./.local/helameet-pgdata` and seeds starter collaboration rooms.
- **External PostgreSQL**: Set `DATABASE_URL` in `.env` (see `.env.example`) to connect via `node-postgres` (`pg`), and use `npm run db:push` to sync `src/db/schema.ts`.

## Scripts

- `npm run dev` — Start development server on `0.0.0.0:3000`
- `npm run build` — Build full-stack production bundle
- `npm run export:pages` — Export static GitHub Pages bundle (`/helameet` basePath + `.nojekyll`) to repository root
- `npm run typecheck` — Run strict TypeScript typechecking
- `npm run lint` — Run ESLint checks
