import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";

type SpendRecord = {
  job_id: string;
  provider: string;
  amount_usd: number;
  created_at: string;
};

const ledgerDir = path.join(process.cwd(), config.dataDirectory);
const ledgerPath = path.join(ledgerDir, "spend-ledger.json");

async function readLedger(): Promise<SpendRecord[]> {
  await mkdir(ledgerDir, { recursive: true });
  try {
    const raw = await readFile(ledgerPath, "utf8");
    const parsed = JSON.parse(raw) as SpendRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLedger(records: SpendRecord[]): Promise<void> {
  await mkdir(ledgerDir, { recursive: true });
  await writeFile(ledgerPath, JSON.stringify(records, null, 2), "utf8");
}

export async function listSpendSince(startIso: string): Promise<SpendRecord[]> {
  const records = await readLedger();
  return records.filter((record) => record.created_at >= startIso);
}

export async function appendSpendRecord(record: Omit<SpendRecord, "created_at">): Promise<void> {
  const current = await readLedger();
  current.push({ ...record, created_at: new Date().toISOString() });
  await writeLedger(current);
}
