# Waste-Not Cook — Phase 0 Payload-First Security Specification (`security_spec.md`)

## 1. Data Invariants & Relationship Mapping

1. **Master Source of Truth (`/users/{userId}`)**:
   - Every subcollection document (`pantryItems`, `savedRecipes`, `shoppingItems`, `rescueLogs`) belongs strictly to `/users/{userId}`.
   - A subcollection document cannot be read, listed, created, updated, or deleted unless `/users/{userId}` exists and its `ownerId` equals `request.auth.uid`.
2. **Verified Identity & Zero-PII Invariant**:
   - All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
   - No PII (`email`, `phone`, `address`) is stored in `/users/{userId}` or any subcollection, and access is further restricted strictly to the verified owner (`request.auth.uid == userId`).
3. **Strict Key & Volumetric Bounds**:
   - Every `create` enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)` matching `firebase-blueprint.json`.
   - Every `update` wraps the entire block in `isValid[Entity](incoming())`, preserves immutable fields (`ownerId`, `createdAt`), enforces `updatedAt == request.time`, and restricts modified keys via named action `affectedKeys().hasOnly(...)`.
   - All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces `.size()` bounds, and every array enforces bounded `.size()` and index-0 element type/size checks.
4. **Atomic Meal-Rescue Ledger Invariant**:
   - Creating a `RescueLog` at `/users/{userId}/rescueLogs/{logId}` requires an atomic batch update on `/users/{userId}` incrementing `mealsCookedCount` by `1` with `updatedAt == request.time` (`existsAfter` + `getAfter`), and `RescueLog` documents are immutable once written (`allow update, delete: if false`).

---

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST fail with `PERMISSION_DENIED`:

1. **Unverified Email Spoof (`users/uid_alice`)**: Authenticated as `uid_alice` with `email_verified: false` attempting to create `/users/uid_alice`.
2. **Cross-Tenant Profile Read (`users/uid_bob`)**: Authenticated verified user `uid_alice` attempting `get` on `/users/uid_bob`.
3. **Identity Spoofing in Pantry Create (`users/uid_alice/pantryItems/item_1`)**: `uid_alice` creating a pantry item where `ownerId: "uid_bob"`.
4. **Shadow / Ghost Field Injection (`users/uid_alice`)**: `uid_alice` updating `/users/uid_alice` with `affectedKeys` containing unlisted ghost key `{ isAdmin: true }`.
5. **Orphaned Subcollection Write (`users/uid_no_profile/pantryItems/item_1`)**: Writing a pantry item when parent `/users/uid_no_profile` does not exist.
6. **ID Poisoning Attack (`users/uid_alice/pantryItems/bad$id!with spaces`)**: Creating a document whose ID violates `^[a-zA-Z0-9_\-]+$`.
7. **Denial-of-Wallet String Overflow (`users/uid_alice/pantryItems/item_2`)**: Creating a pantry item with a 5,000-character `name` exceeding `maxLength: 80`.
8. **Value Poisoning on Allowed Update Key (`users/uid_alice/shoppingItems/shop_1`)**: Updating whitelisted key `checked` with string `"yes"` instead of `bool`.
9. **Unbounded Array Bomb (`users/uid_alice/savedRecipes/rec_1`)**: Creating a saved recipe with 60 items in `ingredientsList` (exceeding max 25).
10. **Client Timestamp Forgery (`users/uid_alice/pantryItems/item_3`)**: Creating a pantry item with a backdated `createdAt` timestamp not equal to `request.time`.
11. **Unscoped List Scraping (`users/uid_bob/pantryItems`)**: `uid_alice` executing a `list` query against `users/uid_bob/pantryItems` or without `ownerId == request.auth.uid`.
12. **Non-Atomic Rescue Log Injection (`users/uid_alice/rescueLogs/log_1`)**: Creating a `rescueLogs` entry without atomically incrementing `mealsCookedCount` on `/users/uid_alice` in the same batch, or attempting to mutate an existing `RescueLog`.
