import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

export type ConfigAccount = {
  admin: PublicKey;
  treasury: PublicKey;
  lockFeeLamports: BN;
  tokenFeeBps: number;
  bump: number;
};

export type LockAccount = {
  publicKey: PublicKey;
  creator: PublicKey;
  beneficiary: PublicKey;
  mint: PublicKey;
  lockId: BN;
  totalAmount: BN;
  claimedAmount: BN;
  startTs: BN;
  cliffTs: BN;
  endTs: BN;
  vaultAuthorityBump: number;
  lockBump: number;
};