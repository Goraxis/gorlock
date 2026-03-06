import { useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { getMint } from "@solana/spl-token";
import {
  createVestingClient,
  detectTokenProgram,
  type LockAccount,
} from "@gorbagana/vesting-sdk";

function toDatetimeLocalValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function parseDatetimeLocalToUnix(value: string): number {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid end time");
  }
  return Math.floor(d.getTime() / 1000);
}

function uiAmountToRaw(amountUi: string, decimals: number): BN {
  const s = amountUi.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new Error("Invalid amount");
  }

  const [whole, frac = ""] = s.split(".");
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const raw = (whole + fracPadded).replace(/^0+/, "") || "0";
  return new BN(raw, 10);
}



async function pickFreeLockId(
  client: ReturnType<typeof createVestingClient>,
  connection: ReturnType<typeof useConnection>["connection"],
  beneficiary: PublicKey,
  mint: PublicKey,
  maxProbe = 64
): Promise<BN> {
  for (let i = 1; i <= maxProbe; i++) {
    const lockId = new BN(i);
    const [lockPda] = client.deriveLockPda(beneficiary, mint, lockId);
    const info = await connection.getAccountInfo(lockPda, "confirmed");
    if (!info) return lockId;
  }
  throw new Error(`Could not find free lockId in range 1..${maxProbe}`);
}

export default function App() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { publicKey } = wallet;

  const client = useMemo(() => {
    if (!publicKey || !wallet.signTransaction) return null;
    return createVestingClient(connection, {
      publicKey,
      signTransaction: wallet.signTransaction,
      signAllTransactions: wallet.signAllTransactions,
    });
  }, [connection, publicKey, wallet.signTransaction, wallet.signAllTransactions]);

  const [mint, setMint] = useState("");
  const [amountUi, setAmountUi] = useState("10000");
  const [endTime, setEndTime] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 5 * 60 * 1000))
  );

  const [mintDecimals, setMintDecimals] = useState<number | null>(null);
  const [mintError, setMintError] = useState("");
  const [nextLockId, setNextLockId] = useState<string>("");

  const [locks, setLocks] = useState<LockAccount[]>([]);
  const [loadingLocks, setLoadingLocks] = useState(false);
  const [status, setStatus] = useState("");

  async function refreshLocks() {
    if (!client) return;
    setLoadingLocks(true);
    setStatus("");
    try {
      const rows = await client.fetchLocksByBeneficiary();
      setLocks(rows);
    } catch (e: any) {
      setStatus(e?.message || "Failed to fetch locks");
    } finally {
      setLoadingLocks(false);
    }
  }

  async function resolveMintInfoAndNextLockId(mintStr: string) {
    if (!client || !publicKey || !mintStr) {
      setMintDecimals(null);
      setMintError("");
      setNextLockId("");
      return;
    }

    try {
      setMintError("");
      const mintPk = new PublicKey(mintStr);

      const tokenProgram = await detectTokenProgram(connection, mintPk);
      const mintInfo = await getMint(connection, mintPk, "confirmed", tokenProgram);

      setMintDecimals(mintInfo.decimals);

      const lockId = await pickFreeLockId(client, connection, publicKey, mintPk, 64);
      setNextLockId(lockId.toString(10));
    } catch (e: any) {
      setMintDecimals(null);
      setNextLockId("");
      setMintError(e?.message || "Failed to load mint");
    }
  }

  useEffect(() => {
    if (client) {
      refreshLocks();
    } else {
      setLocks([]);
    }
  }, [client]);

  useEffect(() => {
    if (!mint || !client || !publicKey) {
      setMintDecimals(null);
      setMintError("");
      setNextLockId("");
      return;
    }

    resolveMintInfoAndNextLockId(mint);
  }, [mint, client, publicKey]);

  async function onCreateLock() {
    if (!client || !publicKey) return;

    setStatus("Creating lock...");

    try {
      if (mintDecimals === null) {
        throw new Error("Mint decimals not loaded");
      }
      if (!nextLockId) {
        throw new Error("No free lock ID found");
      }

      const mintPk = new PublicKey(mint);
      const now = Math.floor(Date.now() / 1000);
      const endTs = parseDatetimeLocalToUnix(endTime);

      if (endTs <= now) {
        throw new Error("End time must be in the future");
      }

      const amountRaw = uiAmountToRaw(amountUi, mintDecimals);

      if (amountRaw.lte(new BN(0))) {
        throw new Error("Amount must be greater than 0");
      }

      const sig = await client.createLock({
        mint: mintPk,
        beneficiary: publicKey,
        amount: amountRaw,
        lockId: new BN(nextLockId, 10),
        startTs: now,
        cliffTs: now,
        endTs,
      });

      setStatus(`CreateLock signature: ${sig}`);
      await refreshLocks();

      // refresh the next free lock id after creation
      await resolveMintInfoAndNextLockId(mint);
    } catch (e: any) {
      setStatus(e?.message || "Create lock failed");
    }
  }

  async function onClaim(lock: LockAccount) {
    if (!client) return;
    setStatus(`Claiming lock ${lock.lockId.toString()}...`);
    try {
      const sig = await client.claim({
        mint: lock.mint,
        lockId: lock.lockId,
      });
      setStatus(`Claim signature: ${sig}`);
      await refreshLocks();
    } catch (e: any) {
      setStatus(e?.message || "Claim failed");
    }
  }

  return (
    <div className="page">
      <div className="card">
        <h1>Gorbagana Vesting Minimal UI</h1>
        <p className="muted">SDK-only integration example for create lock + claim.</p>

        <div className="row">
          <WalletMultiButton />
        </div>

        <div className="section">
          <h2>Create Lock</h2>

          <label>Mint</label>
          <input
            value={mint}
            onChange={(e) => setMint(e.target.value)}
            placeholder="Token mint address"
          />

          {mintError && <p className="muted">{mintError}</p>}

          <label>Amount</label>
          <input
            value={amountUi}
            onChange={(e) => setAmountUi(e.target.value)}
            placeholder="10000"
          />

          <label>End Time</label>
          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />

          <div className="section" style={{ marginTop: 16 }}>
            <div><strong>Detected Decimals:</strong> {mintDecimals ?? "—"}</div>
            <div><strong>Next Lock ID:</strong> {nextLockId || "—"}</div>
            <div><strong>Amount (raw units):</strong> {mintDecimals !== null ? uiAmountToRaw(amountUi || "0", mintDecimals).toString(10) : "—"}</div>
          </div>

          <button
            onClick={onCreateLock}
            disabled={!client || !mint || !amountUi || !endTime || mintDecimals === null || !nextLockId}
          >
            Create Lock
          </button>
        </div>

        <div className="section">
          <div className="row between">
            <h2>Your Locks</h2>
            <button onClick={refreshLocks} disabled={!client || loadingLocks}>
              {loadingLocks ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {!publicKey && <p className="muted">Connect wallet to view locks.</p>}

          {publicKey && locks.length === 0 && !loadingLocks && (
            <p className="muted">No locks found.</p>
          )}

          <div className="locks">
            {locks.map((lock) => {
              const now = Math.floor(Date.now() / 1000);
              const remaining = lock.totalAmount.sub(lock.claimedAmount);
              const unlocked = now >= lock.endTs.toNumber();
              const canClaim = unlocked && remaining.gt(new BN(0));

              return (
                <div key={lock.publicKey.toBase58()} className="lockCard">
                  <div><strong>Lock PDA:</strong> {lock.publicKey.toBase58()}</div>
                  <div><strong>Mint:</strong> {lock.mint.toBase58()}</div>
                  <div><strong>Lock ID:</strong> {lock.lockId.toString()}</div>
                  <div><strong>Total (raw):</strong> {lock.totalAmount.toString(10)}</div>
                  <div><strong>Claimed (raw):</strong> {lock.claimedAmount.toString(10)}</div>
                  <div><strong>Remaining (raw):</strong> {remaining.toString(10)}</div>
                  <div><strong>End TS:</strong> {lock.endTs.toString()}</div>
                  <div><strong>Status:</strong> {unlocked ? "Unlocked" : "Locked"}</div>

                  <button onClick={() => onClaim(lock)} disabled={!canClaim}>
                    {canClaim ? "Claim" : "Not Claimable"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="section">
          <h2>Debug</h2>
          <div><strong>RPC:</strong> {import.meta.env.VITE_RPC_URL || "https://rpc.gorbagana.wtf"}</div>
          <div><strong>Wallet:</strong> {publicKey ? publicKey.toBase58() : "Not connected"}</div>
          <div><strong>Status:</strong> {status || "Idle"}</div>
        </div>
      </div>
    </div>
  );
}