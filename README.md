# Gorbagana Vesting / Locking Service

![Solana](https://img.shields.io/badge/Solana-Anchor-blue)
![Token Support](https://img.shields.io/badge/Tokens-SPL%20%7C%20Token--2022-purple)
![License](https://img.shields.io/badge/license-MIT-green)

Built by **Goraxis**
https://goraxis.xyz

A Solana **Anchor-based token locking service** supporting:

- **SPL Token (Tokenkeg)**
- **Token-2022 (Tokenz)**

This repository provides everything required for teams to **integrate token locking functionality into their applications**.

---

# Quick Start

Install the SDK:

```bash
npm install @gorbagana/vesting-sdk
```

Create a client:

```ts
import { Connection } from "@solana/web3.js";
import { createVestingClient } from "@gorbagana/vesting-sdk";

const connection = new Connection("https://rpc.gorbagana.wtf");
const client = createVestingClient(connection, wallet);
```

Create a lock:

```ts
await client.createLock({
  mint,
  beneficiary: wallet.publicKey,
  amount,
  lockId,
  startTs,
  cliffTs,
  endTs,
});
```

Claim tokens:

```ts
await client.claim({
  mint,
  lockId,
});
```

---

# Program Information

**Program ID**

```
3YJku1F49hR27iHmub1qgKRaYmzqVrsQBmAFhbALbCtV
```

**Network RPC**

```
https://rpc.gorbagana.wtf
```

---

# Supported Token Programs

| Token Standard | Program ID                                    |
| -------------- | --------------------------------------------- |
| SPL Token      | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` |
| Token-2022     | `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` |

The client **must pass the correct token program** matching the mint owner.

The SDK automatically detects the correct token program.

---

# Features

- Token locking with unlock schedule
- Claim tokens after unlock
- SPL Token support
- Token-2022 support
- Configurable fee system
- PDA-based vault authority
- Safe handling of Token-2022 transfer fees
- TypeScript SDK
- Node integration examples
- Minimal integration UI

---

# Vesting Behavior

The current implementation behaves as a **time lock**.

Tokens become claimable only when:

```
current_time >= end_ts
```

At that moment **100% of the tokens become claimable**.

Stored timestamps:

```
start_ts
cliff_ts
end_ts
```

Currently **only `end_ts` controls unlock behavior**.

---

# Architecture

```mermaid
flowchart LR

UserWallet[User Wallet]
UserATA[User Token ATA]

Program[Vesting Program]

VaultAuth[Vault Authority PDA]
VaultATA[Vault Token ATA]

Beneficiary[Beneficiary Wallet]
BeneficiaryATA[Beneficiary Token ATA]

AdminFee[Admin Fee ATA]
Treasury[Treasury]

UserWallet -->|create_lock| Program
UserATA -->|token transfer| Program

Program -->|token fee| AdminFee
Program -->|lock fee| Treasury
Program -->|net tokens| VaultATA

VaultATA -->|locked tokens| VaultAuth
VaultAuth -->|claim| BeneficiaryATA
```

---

# Lock Creation Flow

1. User calls `create_lock`
2. Program verifies token program
3. Lock creation fee is transferred to treasury
4. Token fee transferred to admin
5. Net tokens transferred to vault
6. Lock account created

---

# Claim Flow

1. Beneficiary calls `claim`
2. Unlock time checked
3. Claimable amount calculated
4. Vault PDA signs transfer
5. Tokens transferred to beneficiary ATA

---

# Security Model

The program enforces:

- Token program verification
- Token account validation
- PDA vault authority
- Safe handling of Token-2022 transfer fees
- Storage of actual credited vault amount

---

# Fees

Two fee types exist.

### Lock Creation Fee

```
lock_fee_lamports
```

Paid in lamports to treasury.

### Token Fee

```
token_fee_bps
```

Example:

```
50 = 0.5%
```

Transferred to the admin fee account.

---

# Token-2022 Behavior

Token-2022 mints may include extensions such as:

- TransferFee
- Metadata
- DefaultAccountState

When transfer fees are active:

```
requested_transfer != received_amount
```

The program stores:

```
lock.total_amount = actual credited vault amount
```

Reference
https://solana.com/docs/tokens/extensions

---

# Program Derived Addresses

### Config PDA

```
["config"]
```

Stores:

```
admin
treasury
lock_fee_lamports
token_fee_bps
```

---

### Vault Authority PDA

```
["vault_auth"]
```

Used as authority for vault token accounts.

---

### Lock PDA

```
["lock", beneficiary, mint, lock_id_le_bytes]
```

Each lock is uniquely identified by:

```
beneficiary + mint + lock_id
```

---

# Vault Token Account

Vault ATA derivation:

```
getAssociatedTokenAddress(
  mint,
  vaultAuthority,
  true,
  tokenProgram
)
```

Frontends must ensure the vault ATA exists before `create_lock`.

---

# Lock Account Structure

```
creator
beneficiary
mint
lock_id

total_amount
claimed_amount

start_ts
cliff_ts
end_ts

vault_authority_bump
lock_bump
```

---

# Fetching Locks

Example:

```ts
const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
  filters: [
    { dataSize: 154 },
    {
      memcmp: {
        offset: 40,
        bytes: beneficiary.toBase58(),
      },
    },
  ],
});
```

The SDK provides:

```
client.fetchLocksByBeneficiary()
```

---

# IDL

The Anchor IDL is included:

```
idl/vesting_service.json
```

Example usage:

```ts
import idl from "./idl/vesting_service.json";
const program = new Program(idl, PROGRAM_ID, provider);
```

---

# Repository Structure

```
gorbagana-locking-service
│
├─ idl/
│   └─ vesting_service.json
│
├─ sdk/
│
├─ examples/
│   ├─ node/
│   └─ minimal-ui/
│
├─ tests/
│
└─ README.md
```

---

# Installation

Clone the repository.

```bash
git clone https://github.com/Goraxis/gorbagana-locking-service.git
cd gorbagana-locking-service
```

Install dependencies.

```bash
npm install
```

Build SDK and examples.

```bash
npm run build
```

---

# Node Examples

Create lock:

```bash
set MINT=TOKEN_MINT
set AMOUNT_RAW=100000

node examples/node/dist/01_create_lock.js
```

Claim tokens:

```bash
set MINT=TOKEN_MINT
set LOCK_ID=10

node examples/node/dist/02_claim.js
```

---

# Upgrade Authority

Current status: **Immutable**

The program upgrade authority has been permanently removed, making the deployed program immutable.

This means:

- The program **cannot be upgraded or modified**
- The program logic is **permanently fixed**
- Integrators can rely on **stable and unchangeable on-chain behavior**

For transparency, the upgrade authority was set to `none` using the Solana CLI:

```bash
solana program set-upgrade-authority \
  --program-id 3YJku1F49hR27iHmub1qgKRaYmzqVrsQBmAFhbALbCtV \
  --new-upgrade-authority none
```

Once removed, the upgrade authority **cannot be restored**.

---

IMMUTABLE PROOF

Command:

solana program show 3YJku1F49hR27iHmub1qgKRaYmzqVrsQBmAFhbALbCtV

Output:

Program Id: 3YJku1F49hR27iHmub1qgKRaYmzqVrsQBmAFhbALbCtV
Owner: BPFLoaderUpgradeab1e11111111111111111111111
ProgramData Address: 9AJ2VDCKArrRTKaT8cdgTcsYADisP8fqfPHsGi8aLMvL
Authority: none
Last Deployed In Slot: 31663647
Data Length: 313576 bytes
Balance: 2.18369304 SOL

Authority: none confirms program is immutable.

---

# Contributing

Pull requests are welcome.

Please ensure:

- SDK API remains stable
- Token-2022 behavior preserved
- Tests pass before submitting

---

# Maintainer

This project is maintained by **Goraxis**.

### Links

Website
https://goraxis.xyz

X
https://x.com/GoraxisApps

GORLOCK
https://lock.goraxis.xyz

---
