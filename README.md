<div align="center">

<img src="docs/banner.svg" alt="Forehead Capital: Guess the startup before the runway runs out" width="100%">

<img src="https://img.shields.io/badge/Node.js-14100e?style=for-the-badge&labelColor=14100e&color=fb923c" alt="Node.js"> <img src="https://img.shields.io/badge/JavaScript-14100e?style=for-the-badge&labelColor=14100e&color=fb923c" alt="JavaScript"> <img src="https://img.shields.io/badge/Canvas-14100e?style=for-the-badge&labelColor=14100e&color=fb923c" alt="Canvas"> <img src="https://img.shields.io/badge/HTML5-14100e?style=for-the-badge&labelColor=14100e&color=fb923c" alt="HTML5"> <img src="https://img.shields.io/badge/CSS3-14100e?style=for-the-badge&labelColor=14100e&color=fb923c" alt="CSS3">

</div>

![Forehead Capital screenshot](docs/screenshot.png)

---

**Guess the startup before the runway runs out.**  
A phone-on-your-forehead party game and daily startup trivia challenge built with zero-dependency Node.js, HTML, CSS, and Canvas.

## Features

- **Party Mode (10 Curated Decks · 443 Cards)**: Founders, Consumer Apps, AI, Dev Tools, Design & Productivity, Fintech, Indian Startups, D2C Brands, Bangalore Cafes, and Public Indian Companies.
- **Mobile Forehead Gameplay**: Landscape forehead mode, touch swipe up/down gestures, optional calibrated tilt controls (`DeviceOrientationEvent`), Screen Wake Lock, and haptic feedback.
- **Shareable Term Sheet**: Dynamically generates a `1080×1350` JPEG Term Sheet card with Fund Tier verdict and Cap Table breakdown.
- **Daily Deal Mode**: 10 deterministic daily cards (one per deck) with progressive scoring (`10 / 8 / 5 / 0`), hints, letter-masking, autocomplete suggestions, streaks, and a daily leaderboard.
- **Authentication**: Google OAuth 2.0 (`HttpOnly` signed session cookies) plus local Founder Account sign-up.

## Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/ishann-create/Forehead-Capital.git
   cd Forehead-Capital
   ```
2. Copy `.env.example` to `.env` and add your Google OAuth credentials (optional—email founder sign-up works out of the box without Google keys):
   ```env
   PORT=3000
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
   ```
3. Start the server (requires Node.js 18+, no `npm install` needed):
   ```bash
   npm start
   ```
4. Open `http://localhost:3000` in your browser.
