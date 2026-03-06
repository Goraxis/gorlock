import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import fs from "fs";
import { createVestingClient } from "@gorbagana/vesting-sdk";

const RPC_URL = process.env.RPC_URL ?? "https://rpc.gorbagana.wtf";
const KEYPAIR_PATH = process.env.KEYPAIR_PATH ?? `${process.env.HOME}/.config/solana/id.json`;

const MINT = process.env.MINT;       // required
const LOCK_ID = process.env.LOCK_ID; // required

function loadKeypair(path: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(path, "utf-8"));
  return Keypair.fromSecretKey(new Uint8Array(raw));
}

async function main() {
  if (!MINT) throw new Error("MINT env required");
  if (!LOCK_ID) throw new Error("LOCK_ID env required");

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

  const sig = await client.claim({
    mint: new PublicKey(MINT),
    lockId: new BN(LOCK_ID, 10),
  });

  console.log("Claim signature:", sig);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});