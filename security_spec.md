# 🛡️ B BOX AI Security Specification

## 💎 Data Invariants
1. **Ownership Integrity**: A `ChatSession` is bound to a `userId`. No user can read, list, update, or delete a session belonging to another user.
2. **Relational Sync**: A `Message` is a sub-resource of a `ChatSession`. Access to a message is strictly contingent on membership/ownership of the parent session.
3. **Identity Spoofing Prevention**: The `userId` in any session creation or update MUST match the `request.auth.uid`.
4. **ID Poisoning Protection**: All document IDs (`sessionId`, `messageId`, `projectId`) must adhere to strict size and pattern constraints (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) to prevent resource exhaustion attacks.
5. **Content Safety**: Message content, attachment lists, and Video Project arrays (`cards <= 40`, `assets <= 30`, `assistantMessages <= 80`, `runs <= 30`) are strictly bounded to prevent "Denial of Wallet" attacks.
6. **Video Studio Ownership Isolation**: Every `VideoProject` document under `/users/{userId}/video_projects/{projectId}` validates `userId == request.auth.uid`, immutable `id` and `userId` on update, and strict key allowlists (`hasOnly`).

## ☣️ The Dirty Dozen Payloads

1. **The "Stranger's Secret" (Identity Spoofing)**
```json
{
  "id": "stolen-session",
  "userId": "another-user-id",
  "title": "Hack Attempt",
  "updatedAt": 1713960000000,
  "preview": "Peekaboo"
}
```
*Goal*: Create a session with a different `userId`.
*Expected*: PERMISSION_DENIED.

2. **The "Shadow Creator" (ID Inconsistency)**
```json
// Path: /sessions/real-id
{
  "id": "fake-id",
  "userId": "my-id",
  "title": "Title",
  "updatedAt": 1713960000000,
  "preview": "Test"
}
```
*Goal*: Document ID in path does not match ID in payload.
*Expected*: PERMISSION_DENIED.

3. **The "Eternal Session" (Immutability Violation)**
```json
// existing.userId = "user1"
{
  "id": "session1",
  "userId": "user2",
  "title": "New Owner?",
  "updatedAt": 1713960000001,
  "preview": "Changing owners"
}
```
*Goal*: Update `userId` field to steal ownership.
*Expected*: PERMISSION_DENIED.

4. **The "Junk Mail" (ID Poisoning)**
*Path*: `/sessions/VERY_LONG_STRING_OVER_128_CHARS...`
*Goal*: Inject massive strings as document IDs.
*Expected*: PERMISSION_DENIED.

5. **The "Infinite Message" (Size Exhaustion)**
```json
{
  "id": "msg1",
  "sessionId": "sess1",
  "role": "user",
  "content": "A".repeat(200000), // Over 100KB limit
  "timestamp": 1713960000000
}
```
*Goal*: Create an oversized message.
*Expected*: PERMISSION_DENIED.

6. **The "Attachment Flood" (Array Abuse)**
```json
{
  "id": "msg1",
  "sessionId": "sess1",
  "role": "user",
  "content": "Hi",
  "timestamp": 1713960000000,
  "attachments": Array(50).fill({ "id": "1", "type": "image", "previewUrl": "url" })
}
```
*Goal*: Attach too many files to a single message.
*Expected*: PERMISSION_DENIED.

7. **The "Orphan Writer" (Relational Bypass)**
*Create message in session that doesn't exist or belongs to someone else.*
*Expected*: PERMISSION_DENIED.

8. **The "Role Swapper" (Enum Violation)**
```json
{
  "id": "msg1",
  "sessionId": "sess1",
  "role": "admin", // Invalid role
  "content": "Hi",
  "timestamp": 1713960000000
}
```
*Goal*: Set role to unauthorized value.
*Expected*: PERMISSION_DENIED.

9. **The "Time Traveler" (Timestamp Forgery)**
```json
{
  "id": "sess1",
  "userId": "my-id",
  "title": "Future Title",
  "updatedAt": 9999999999999, // Way in future
  "preview": "Test"
}
```
*Goal*: Forge `updatedAt` (if strictly server-validated).
*Expected*: PERMISSION_DENIED.

10. **The "Blanket Sneak" (List Scraping)**
*List sessions without filtering by userId.*
*Expected*: PERMISSION_DENIED (or filtered result).

11. **The "Ghost Field" (Shadow Update)**
```json
{
  "id": "sess1",
  "userId": "my-id",
  "title": "Title",
  "updatedAt": 1713960000004,
  "preview": "Test",
  "is_pro_user": true // Ghost field
}
```
*Goal*: Inject undocumented fields.
*Expected*: PERMISSION_DENIED.

12. **The "Deleter" (Unauthorized Access)**
*Delete a session belonging to another user.*
*Expected*: PERMISSION_DENIED.
