import { PublicKey } from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

export async function deriveAta(mint: PublicKey, owner: PublicKey, tokenProgram: PublicKey, allowOwnerOffCurve: boolean) {
  return getAssociatedTokenAddress(mint, owner, allowOwnerOffCurve, tokenProgram, ASSOCIATED_TOKEN_PROGRAM_ID);
}

export function createAtaIx(payer: PublicKey, ata: PublicKey, owner: PublicKey, mint: PublicKey, tokenProgram: PublicKey) {
  return createAssociatedTokenAccountInstruction(
    payer,
    ata,
    owner,
    mint,
    tokenProgram,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
}