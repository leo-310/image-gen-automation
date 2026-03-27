import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const cwd = process.cwd();
const envLocal = path.join(cwd, ".env.local");
const env = path.join(cwd, ".env");

if (fs.existsSync(envLocal)) {
  dotenv.config({ path: envLocal });
} else if (fs.existsSync(env)) {
  dotenv.config({ path: env });
}
