import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Transaction, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";

import idlJson from "./idl/vesting_service.json";
import { PROGRAM_ID } from "./constants";
import { findConfigPda, findVaultAuthPda, findLockPda } from "./pda";
import { detectTokenProgram } from "./token/detect";
import { createAtaIx, deriveAta } from "./token/ata";
import { ConfigAccount, LockAccount } from "./types";

type WalletLike = {
  publicKey: PublicKey;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  signAllTransactions?: (txs: Transaction[]) => Promise<Transaction[]>;
};

export type CreateLockArgs = {
  mint: PublicKey;
  beneficiary: PublicKey;
  amount: BN;
  lockId: BN | bigint | number;
  startTs: number;  // unix seconds
  cliffTs: number;  // unix seconds
  endTs: number;    // unix seconds
};

export class VestingClient {
  readonly connection: Connection;
  readonly wallet: WalletLike;
  readonly programId: PublicKey;
  readonly provider: anchor.AnchorProvider;
  readonly program: anchor.Program;

  constructor(connection: Connection, wallet: WalletLike, programId: PublicKey = PROGRAM_ID) {
    this.connection = connection;
    this.wallet = wallet;
    this.programId = programId;

    this.provider = new anchor.AnchorProvider(connection, wallet as any, {
      commitment: "confirmed",
      preflightCommitment: "confirmed",
    });

    
    this.program = new anchor.Program(idlJson as any, this.provider) as any;
  }

  deriveConfigPda() {
    return findConfigPda(this.programId);
  }

  deriveVaultAuthPda() {
    return findVaultAuthPda(this.programId);
  }

  deriveLockPda(beneficiary: PublicKey, mint: PublicKey, lockId: BN | bigint | number) {
    return findLockPda(this.programId, beneficiary, mint, lockId);
  }

  async fetchConfig(): Promise<ConfigAccount> {
    const [configPda] = this.deriveConfigPda();
    const cfg: any = await (this.program.account as any).config.fetch(configPda);

    return {
      admin: new PublicKey(cfg.admin),
      treasury: new PublicKey(cfg.treasury),
      lockFeeLamports: new BN(cfg.lockFeeLamports.toString()),
      tokenFeeBps: Number(cfg.tokenFeeBps),
      bump: Number(cfg.bump),
    };
  }

  async quoteCreateLockFees(amount: BN) {
    const cfg = await this.fetchConfig();
    const tokenFee = amount.mul(new BN(cfg.tokenFeeBps)).div(new BN(10_000));
    const net = amount.sub(tokenFee);
    return {
      lamportsFee: BigInt(cfg.lockFeeLamports.toString(10)),
      tokenFee,
      net,
    };
  }

  async buildCreateLockTx(args: CreateLockArgs): Promise<{ tx: Transaction; lockPda: PublicKey; tokenProgram: PublicKey }> {
    const lockIdBn = BN.isBN(args.lockId)
    ? args.lockId
    : new BN(args.lockId.toString());
    
    const payer = this.wallet.publicKey;
    
    // detect token program from mint owner (matches on-chain)
    const tokenProgram = await detectTokenProgram(this.connection, args.mint);

    const cfg = await this.fetchConfig();

    const [configPda] = this.deriveConfigPda();
    const [vaultAuth] = this.deriveVaultAuthPda();
    const [lockPda] = this.deriveLockPda(args.beneficiary, args.mint, lockIdBn);

    // Derive ATAs with correct token program
    const vaultAta = await deriveAta(args.mint, vaultAuth, tokenProgram, true);
    const payerAta = await deriveAta(args.mint, payer, tokenProgram, false);
    const adminFeeAta = await deriveAta(args.mint, cfg.admin, tokenProgram, false);

    const tx = new Transaction();

    // ensure vault ATA exists
    const vaultInfo = await this.connection.getAccountInfo(vaultAta, "confirmed");
    if (!vaultInfo) tx.add(createAtaIx(payer, vaultAta, vaultAuth, args.mint, tokenProgram));

    // ensure admin fee ATA exists
    const feeInfo = await this.connection.getAccountInfo(adminFeeAta, "confirmed");
    if (!feeInfo) tx.add(createAtaIx(payer, adminFeeAta, cfg.admin, args.mint, tokenProgram));

    // create_lock ix
    const ix = await (this.program.methods as any)
      .createLock(
        new BN(lockIdBn),
        args.amount,
        new BN(args.startTs),
        new BN(args.cliffTs),
        new BN(args.endTs)
      )
      .accounts({
        payer,
        config: configPda,
        treasury: cfg.treasury,
        beneficiary: args.beneficiary,
        mint: args.mint,
        sourceTokens: payerAta,
        adminFeeAta,
        vaultAuthority: vaultAuth,
        vaultAta,
        lock: lockPda,
        systemProgram: SystemProgram.programId,
        tokenProgram,
      })
      .instruction();

    tx.add(ix);

    
    tx.feePayer = payer;
    const { blockhash } = await this.connection.getLatestBlockhash("finalized");
    tx.recentBlockhash = blockhash;

    return { tx, lockPda, tokenProgram };
  }

  async createLock(args: CreateLockArgs): Promise<string> {
    const { tx } = await this.buildCreateLockTx(args);
    const signed = await this.wallet.signTransaction(tx);
    return this.connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });
  }

  async buildClaimTx(lock: { mint: PublicKey; lockId: BN; beneficiary?: PublicKey }): Promise<{ tx: Transaction; tokenProgram: PublicKey }> {
    const beneficiary = lock.beneficiary ?? this.wallet.publicKey;
    const tokenProgram = await detectTokenProgram(this.connection, lock.mint);

    const [vaultAuth] = this.deriveVaultAuthPda();
    const [lockPda] = this.deriveLockPda(beneficiary, lock.mint, lock.lockId);

    const vaultAta = await deriveAta(lock.mint, vaultAuth, tokenProgram, true);
    const beneficiaryAta = await deriveAta(lock.mint, beneficiary, tokenProgram, false);

    const tx = new Transaction();

    // ensure beneficiary ATA exists
    const ataInfo = await this.connection.getAccountInfo(beneficiaryAta, "confirmed");
    if (!ataInfo) tx.add(createAtaIx(beneficiary, beneficiaryAta, beneficiary, lock.mint, tokenProgram));

    const ix = await (this.program.methods as any)
      .claim()
      .accounts({
        beneficiary,
        mint: lock.mint,
        lock: lockPda,
        vaultAuthority: vaultAuth,
        vaultAta,
        beneficiaryAta,
        tokenProgram,
      })
      .instruction();

    tx.add(ix);

    tx.feePayer = beneficiary;
    const { blockhash } = await this.connection.getLatestBlockhash("finalized");
    tx.recentBlockhash = blockhash;

    return { tx, tokenProgram };
  }

  async claim(lock: { mint: PublicKey; lockId: BN; beneficiary?: PublicKey }): Promise<string> {
    const { tx } = await this.buildClaimTx(lock);
    const signed = await this.wallet.signTransaction(tx);
    return this.connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });
  }

  
  async fetchLocksByBeneficiary(beneficiary?: PublicKey): Promise<LockAccount[]> {
    const b = beneficiary ?? this.wallet.publicKey;
    const locks: any[] = await (this.program.account as any).lock.all([
      { memcmp: { offset: 8 + 32, bytes: b.toBase58() } } 
    ]);

    return locks.map((x: any) => ({
      publicKey: x.publicKey,
      creator: x.account.creator,
      beneficiary: x.account.beneficiary,
      mint: x.account.mint,
      lockId: x.account.lockId,
      totalAmount: x.account.totalAmount,
      claimedAmount: x.account.claimedAmount,
      startTs: x.account.startTs,
      cliffTs: x.account.cliffTs,
      endTs: x.account.endTs,
      vaultAuthorityBump: x.account.vaultAuthorityBump,
      lockBump: x.account.lockBump,
    }));
  }
}

export function createVestingClient(connection: Connection, wallet: WalletLike, programId: PublicKey = PROGRAM_ID) {
  return new VestingClient(connection, wallet, programId);
}