# Secret Ballot

Live app: https://peterkuo.github.io/secret-ballot/

More apps: https://peterkuo.github.io/webApps/

**Secret Ballot** is a zero-server, pass-and-vote anonymous voting web app for phones, tablets, and desktops.

## Features

- **Pass & Vote on one device**: Create a topic, pass the device around, and cast votes behind an automatic privacy handoff shield.
- **Blind tally until reveal**: Live counts and percentages are never shown while voting is in progress, preventing bandwagon bias.
- **True local anonymity**: Only aggregate option totals are stored on the device—never voter order, timestamps, accounts, or individual ballots. Nothing is uploaded.
- **Three ballot modes**: Single choice, Multiple choice (unlimited or capped), and one-tap Yes / No / Abstain.
- **Clean result card**: Reveal the final tally all at once and share or save a ballot-paper PNG result card or copy a plain-text summary.
- **18 languages & offline-ready**: Works offline as an installed web app or as a standalone HTML file (`Ctrl+S` / `⌘S`).

## Install to Home Screen

- **iPhone / iPad (Safari)**: Open the live URL, tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome)**: Open the live URL, tap **⋮** → **Install** or **Add to Home screen**, then confirm.

## Privacy & Updates

- Ballot topics, counts, and preferences stay strictly in local browser storage.
- Public GitHub Pages visits send one anonymous page-view ping to GoatCounter without URL parameters, fragments, or user input. Offline and local usage sends nothing.
- Browser tabs check for updates automatically; installed Home Screen apps update manually from **?** → **Check for updates and install**; downloaded offline HTML files stay fixed at their version.

## Development

```sh
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## License

MIT License — © 2026 TaiOne.

*I write under the pen name TaiOne, which sounds like Taiwan.*
