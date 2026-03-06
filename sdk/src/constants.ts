import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey("3YJku1F49hR27iHmub1qgKRaYmzqVrsQBmAFhbALbCtV");

// SPL Token (legacy)
export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

// Token-2022
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

// Seeds (must match on-chain)
export const CONFIG_SEED = Buffer.from("config");
export const VAULT_AUTH_SEED = Buffer.from("vault_auth");
export const LOCK_SEED = Buffer.from("lock");