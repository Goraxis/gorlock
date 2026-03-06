import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { CONFIG_SEED, VAULT_AUTH_SEED, LOCK_SEED } from "./constants";

export function u64ToLeBuffer(x: BN | bigint | number): Buffer {
  let n: bigint;
  if (typeof x === "number") n = BigInt(x);
  else if (typeof x === "bigint") n = x;
  else n = BigInt(x.toString(10));

  if (n < 0n || n > 18446744073709551615n) {
    throw new Error("u64 out of range");
  }

  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(n, 0);
  return buf;
}

export function findConfigPda(programId: PublicKey) {
  return PublicKey.findProgramAddressSync([CONFIG_SEED], programId);
}

export function findVaultAuthPda(programId: PublicKey) {
  return PublicKey.findProgramAddressSync([VAULT_AUTH_SEED], programId);
}

export function findLockPda(programId: PublicKey, beneficiary: PublicKey, mint: PublicKey, lockId: BN | bigint | number) {
  const lockIdBuf = u64ToLeBuffer(lockId);
  return PublicKey.findProgramAddressSync([LOCK_SEED, beneficiary.toBuffer(), mint.toBuffer(), lockIdBuf], programId);
}