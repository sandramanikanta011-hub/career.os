# CareerOS — Personal AI Career Companion

CareerOS is an AI-powered career companion built with React, TypeScript, Express, Tailwind CSS, and the Google Gemini API (`@google/genai`). It guides students step-by-step from Class 10 stream selection through roadmaps, skill-gap tracking, project blueprints, search-grounded opportunities, and interview readiness—without requiring a login wall.

## Core Capabilities

1. **Discover Your Career (Block 1)**: AI-powered interest, subject, and aptitude assessment tailored for Class 10 graduates (MPC, BiPC, MEC, Polytechnic Diploma) through Final-Year B.Tech students, complete with 14-day starter experiments and one-click roadmap adoption.
2. **Roadmap & Upskilling (Blocks 2 & 3)**: Multi-horizon milestone roadmaps (Short-Term, Medium-Term, Long-Term, Alternative Pathways) paired with an interactive skill-gap matrix and curated learning resources.
3. **Build, Showcase & Opportunities (Blocks 4 & 5)**: Stage-calibrated project blueprint generator with GitHub README starters, plus live hackathon, scholarship, and internship discovery backed by Gemini Google Search grounding.
4. **Professional Identity & Readiness (Blocks 6 & 7)**: Honest LinkedIn headline, bio, and project bullet generator alongside an interactive mock interview & stream-counseling coach.
5. **Personal AI Career Agent (Block 8)**: Context-aware companion using Gemini Function Calling to propose new weekly tasks, roadmap milestones, and starter projects for one-click student approval.

## Repository Structure

```text
.
├── index.html
├── metadata.json
├── package.json
├── server.ts
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── .gitignore
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── assets/images/
    ├── components/
    │   ├── CareerAgentDrawer.tsx
    │   ├── DiscoverView.tsx
    │   ├── OverviewView.tsx
    │   ├── ProjectsOpportunitiesView.tsx
    │   ├── ReadinessView.tsx
    │   ├── RoadmapSkillsView.tsx
    │   ├── StudentContextStrip.tsx
    │   └── TopBar.tsx
    ├── data/
    │   └── studentPresets.ts
    ├── lib/
    │   └── api.ts
    └── types/
        └── career.ts
```

## Local Setup & Deployment

### Prerequisites
- Node.js 22+
- A Gemini API key (`GEMINI_API_KEY`)

### Run Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set your key (never commit `.env` to GitHub):
   ```bash
   cp .env.example .env
   ```
3. Start the development server on port `3000`:
   ```bash
   npm run dev
   ```

### Build & Production Start (Render, Railway, Cloud Run, etc.)
1. Build the client bundle:
   ```bash
   npm run build
   ```
2. Start the production server with `NODE_ENV=production` and `GEMINI_API_KEY` set in your host's environment variables:
   ```bash
   NODE_ENV=production npm start
   ```
