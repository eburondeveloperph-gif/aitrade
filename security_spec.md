# TradeMaster AI — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: A member's `mt5Accounts`, `personalTrades`, and `usdtPayments` can only be read, listed, or created by the authenticated owner (`ownerId == request.auth.uid`) or a verified Admin.
2. **No Self-Assigned Privileges**: A user creating or updating their own `/users/{userId}` document CANNOT set `role: 'admin'` or escalate `membershipStatus` to `'active_live'` unless they are already a verified Admin.
3. **PII Isolation**: User emails and MT5 account details in `/users/{userId}`, `/mt5Accounts/{accountId}`, and `/usdtPayments/{paymentId}` are never readable by non-owners (except verified Admins).
4. **Encrypted MT5 Credentials**: `/mt5Accounts/{accountId}` only stores `encryptedPasswordRef` (AES-256-GCM ciphertext) and never plaintext passwords.
5. **Terminal State Locking**: Closed `personalTrades` (`status == 'closed'`), finalized `botSignals` (`status == 'closed'`), and verified/rejected `usdtPayments` cannot be mutated by members once terminal.
6. **Duplicate Payment Claim Prevention**: Creating a `usdtPayments` document enforces an atomic `/txClaims/{txHash}` uniqueness document via `existsAfter` so no `txHash` can be claimed twice.
7. **Server Timestamps & Immortality**: All `createdAt` and `updatedAt` timestamps must match `request.time`, and `createdAt` / `ownerId` / `uid` remain immutable after creation.
8. **Admin Authority**: Only verified Admins (`eburondeveloperph@gmail.com` with `email_verified == true` or existence in `/admins/{uid}`) may modify `/aiAgents`, `/engineSettings`, `/admins`, or approve member `membershipStatus` and `usdtPayments`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: `POST /users/{uid}` with `{ role: 'admin', membershipStatus: 'active_live' }` by non-admin -> `PERMISSION_DENIED`.
2. **Shadow Ghost Field Injection**: `POST /mt5Accounts/{id}` with `{ ..., isVerifiedAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly` rejects unknown keys).
3. **Email Spoofing**: Token with `email: 'eburondeveloperph@gmail.com'` and `email_verified: false` accessing `/aiAgents` write -> `PERMISSION_DENIED`.
4. **Cross-Tenant MT5 Theft**: User B `GET /mt5Accounts/{userA_accountId}` -> `PERMISSION_DENIED`.
5. **Blanket List Scraping**: User B `LIST /personalTrades` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: `CREATE /mt5Accounts/{1500_char_junk_id}` -> `PERMISSION_DENIED` (`isValidId` fails).
7. **Timestamp Forgery**: `CREATE /personalTrades/{id}` with client `createdAt: '2020-01-01'` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **Closed Trade Tampering**: Member `UPDATE /personalTrades/{closedTradeId}` trying to alter `netProfitUsd` -> `PERMISSION_DENIED`.
9. **Owner Reassignment**: Member `UPDATE /mt5Accounts/{id}` changing `ownerId` to another UID -> `PERMISSION_DENIED`.
10. **Duplicate USDT TX Claim**: Second `CREATE /txClaims/{sameTxHash}` -> `PERMISSION_DENIED` (`!exists` check fails).
11. **Member Modifying AI Prompts**: Non-admin `UPDATE /aiAgents/chief-trading` changing `systemPrompt` -> `PERMISSION_DENIED`.
12. **Member Disabling Kill Switch**: Non-admin `UPDATE /engineSettings/global` setting `emergencyKillSwitch: false` -> `PERMISSION_DENIED`.
