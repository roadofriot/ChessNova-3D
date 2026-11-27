# Security Specification — ChessNova 3D Online Multiplayer & Rankings

## 1. Data Invariants
1. **Strict PII Isolation**: Private fields (`email`) live exclusively in `/users/{uid}/private/account` and are strictly readable/writable only by `request.auth.uid == uid`. Public leaderboard records in `/players/{uid}` contain zero PII.
2. **Identity Integrity**: Every write mandates `request.auth != null && request.auth.token.email_verified == true`. Players may only create or modify their own `/players/{uid}` document (`request.auth.uid == uid`) and may only create `/matches/{matchId}` with `creatorUid == request.auth.uid`.
3. **Bounded Rating & Record Integrity**: New player profiles must initialize at `rating == 1200`, `peakRating == 1200`, `wins == 0`, `losses == 0`, `draws == 0`, `gamesPlayed == 0`. Rating updates are bounded per settled game (`gamesPlayed == existing.gamesPlayed + 1`, `abs(rating - existing.rating) <= 64`, `wins + losses + draws == gamesPlayed`).
4. **Turn Enforcement & Terminal State Locking**: Moves in `/matches/{matchId}` are only allowed while `status == 'active'` by the player whose turn matches `existing.turn` (`whiteUid` for `'w'`, `blackUid` for `'b'`), incrementing `moveCount` by 1. Once `status == 'finished'` or `'aborted'`, board state (`fen`, `pgn`, `winner`, `resultCode`, `whiteEloDelta`, `blackEloDelta`) is permanently immutable; only each player's own settlement flag (`whiteSettled` / `blackSettled`) may transition `false -> true`.
5. **Strict Server Timestamps & Schema Bounds**: Every document enforces `createdAt == request.time` on creation (immutable thereafter), `updatedAt == request.time` on create/update, strict key allowlists (`hasAll`/`hasOnly`), and `.size()` caps on every string field.
6. **Secure List Queries**: No blanket `allow list: if isSignedIn();`. Listing `/players` requires `resource.data.isPublic == true`. Listing `/matches` requires `resource.data.lobbyState == 'open_public' || resource.data.whiteUid == request.auth.uid || resource.data.blackUid == request.auth.uid`. Listing `/dailyPuzzleSolves` requires `resource.data.isPublic == true`.
7. **Once-Per-Day Daily Puzzle Immutability**: Each `/dailyPuzzleSolves/{solveId}` document enforces `solveId == dateKey + '_' + request.auth.uid`, `uid == request.auth.uid`, `solveTimeMs` integer in `[200, 3600000]`, `mistakes` integer in `[0, 100]`, `solvedAt == request.time`, and `exists(/players/{uid})`. Updates and deletes are permanently denied (`allow update, delete: if false;`), preventing replay/time-farming overwrites.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read `/players/u1`, `/matches/room_ABC123`, or `/dailyPuzzleSolves/2026-11-27_u1` with `auth == null`.
2. **Unverified Email Write**: Create `/players/u1` or `/dailyPuzzleSolves/2026-11-27_u1` with `email_verified: false`.
3. **Identity Spoofing on Profile/Solve Create**: Signed in as `u1`, create `/players/u2` or `/dailyPuzzleSolves/2026-11-27_u2` with `uid: "u2"`.
4. **Initial Elo Inflation**: Create `/players/u1` with `rating: 2900, wins: 50`.
5. **Shadow / Ghost Field Injection**: Create `/dailyPuzzleSolves/2026-11-27_u1` or update `/players/u1` adding `isAdmin: true` or `isVerified: true`.
6. **Cross-User PII Leak**: Signed in as `u2`, `get` `/users/u1/private/account`.
7. **Rating Tampering Beyond Bounds**: Update `/players/u1` jumping `rating` by `+500` in a single update.
8. **Out-of-Turn Move Hijack**: Signed in as `blackUid` while `existing.turn == 'w'`, attempt to update `fen` and `turn`.
9. **Third-Party Match Sabotage**: Signed in as `u3` (neither White nor Black), attempt to resign or move in an `'active'` match.
10. **Terminal State / Daily Solve Overwrite**: After `status == 'finished'`, attempt to alter `winner`; or attempt to `update` `/dailyPuzzleSolves/2026-11-27_u1` to fake a faster `solveTimeMs: 200`.
11. **Client Timestamp Forgery**: Create `/matches/room_XYZ789` or `/dailyPuzzleSolves/2026-11-27_u1` with a client-supplied timestamp instead of `request.time`.
12. **Resource / ID Poisoning & Negative Time**: Attempt to write `/dailyPuzzleSolves/fake_id` (mismatched `dateKey_uid`), `solveTimeMs: 0`, or a 10KB `pgn` string exceeding `maxLength: 4000`.
