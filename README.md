# Brilliant Hunt — Stockfish 19 Lite Search Lab

A browser chess search tool designed to use the supplied Stockfish 19 Lite WASM build.

## Run

Open the GitHub Pages site (or serve this folder over HTTP). On the page, choose both supplied files:

- `stockfish-19-lite.js`
- `stockfish-19-lite.wasm`

The engine runs locally in a Web Worker. The selected files stay in browser memory and are not uploaded to a server. The WASM URL is passed to the worker through its URL fragment so the supplied Emscripten wrapper can locate it.

The app uses chess.js 0.10.3 from cdnjs for legal move generation and board state. Internet access is required for that script.

## Game replay and notation export

- Each candidate line has a **Watch game** link that opens `viewer.html` and lets you step through the line.
- **PGN** (Portable Game Notation) exports the moves in readable chess notation.
- **FEN** (Forsyth–Edwards Notation) exports the complete board state, including side to move, castling rights, en-passant square, and move counters. The FEN export includes the starting position and every position after a move.
- The combined export copies PGN plus the full FEN position history.

## Search design

- Stockfish MultiPV generates candidate continuations.
- A bounded breadth-first expansion explores positions to the selected ply limit.
- Candidate count, depth, tree plies, and total node budget are configurable.
- Material-sacrifice candidates are highlighted when their engine evaluation remains close to the top candidate.

“Brilliant-like” is a heuristic description, not an exact Chess.com Brilliant classification. That label is proprietary and cannot be inferred reliably from engine evaluation alone. The search is bounded by the configured budget; it does not enumerate billions of complete games. Stockfish itself already performs deep internal tree search, so generating billions of separate full games would waste substantial computation.

## License

The supplied Stockfish.js build identifies itself as GPLv3. Keep its license notice and comply with GPLv3 when redistributing it. chess.js is MIT-licensed.
