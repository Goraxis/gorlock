import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import fs from "fs";
import { createVestingClient } from "@gorbagana/vesting-sdk";


const RPC_URL = process.env.RPC_URL ?? "https://rpc.gorbagana.wtf";
const KEYPAIR_PATH = process.env.KEYPAIR_PATH ?? `${process.env.HOME}/.config/solana/id.json`;

const MINT = process.env.MINT;               // required
const BENEFICIARY = process.env.BENEFICIARY; // defaults to payer
const AMOUNT_RAW = process.env.AMOUNT_RAW;   // required integer string raw units
const END_TS = process.env.END_TS;           // optional unix seconds
const MAX_PROBE = Number(process.env.MAX_PROBE ?? "64");

function loadKeypair(path: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(path, "utf-8"));
  return Keypair.fromSecretKey(new Uint8Array(raw));
}

async function pickFreeLockId(
  connection: Connection,
  client: ReturnType<typeof createVestingClient>,
  beneficiary: PublicKey,
  mint: PublicKey,
  maxProbe: number
) {
  for (let i = 1; i <= maxProbe; i++) {
    const lockId = new BN(i);
    const [lockPda] = client.deriveLockPda(beneficiary, mint, lockId);
    const info = await connection.getAccountInfo(lockPda, "confirmed");
    if (!info) return { lockId, lockPda };
  }
  throw new Error(`Could not find free lockId in range 1..${maxProbe}`);
}

async function main() {
  if (!MINT) throw new Error("MINT env required");
  if (!AMOUNT_RAW) throw new Error("AMOUNT_RAW env required");

  const payer = loadKeypair(KEYPAIR_PATH);
  const connection = new Connection(RPC_URL, "confirmed");

  const wallet = {
    publicKey: payer.publicKey,
    signTransaction: async (tx: any) => {
      tx.partialSign(payer);
      return tx;
    },
  };

  const client = createVestingClient(connection, wallet as any);

  const mint = new PublicKey(MINT);
  const beneficiary = BENEFICIARY ? new PublicKey(BENEFICIARY) : payer.publicKey;

  const now = Math.floor(Date.now() / 1000);
  const endTs = END_TS ? Number(END_TS) : now + 120;

  const { lockId, lockPda } = await pickFreeLockId(connection, client, beneficiary, mint, MAX_PROBE);

  console.log("RPC:", RPC_URL);
  console.log("Payer:", payer.publicKey.toBase58());
  console.log("Beneficiary:", beneficiary.toBase58());
  console.log("Mint:", mint.toBase58());
  console.log("LockId:", lockId.toString(10));
  console.log("Lock PDA:", lockPda.toBase58());
  console.log("EndTs:", endTs);

  const sig = await client.createLock({
    mint,
    beneficiary,
    amount: new BN(AMOUNT_RAW, 10),
    lockId,
    startTs: now,
    cliffTs: now,
    endTs,
  });

  console.log("CreateLock signature:", sig);
  console.log("LOCK_ID for claim:", lockId.toString(10));
  
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});