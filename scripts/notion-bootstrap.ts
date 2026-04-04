import "@/lib/load-env";
import { bootstrapNotionDatabases } from "@/lib/notion-store";

async function run() {
  const result = await bootstrapNotionDatabases();
  console.log(JSON.stringify(result, null, 2));
}

run().catch((error) => {
  console.error("Notion bootstrap failed:", error);
  process.exit(1);
});
