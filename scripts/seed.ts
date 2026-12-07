import { closeDb } from "@civiclayer/database";
import { ensureSeeded } from "../apps/web/lib/seed";

async function main() {
  const started = Date.now();
  const result = await ensureSeeded(true);
  closeDb();
  console.log("");
  console.log("CivicLayer demo data");
  console.log("────────────────────");
  console.log(`permits:    ${result.permits}`);
  console.log(`documents:  ${result.documents}`);
  console.log(`findings:   ${result.findings}`);
  console.log(`duration:   ${Date.now() - started}ms`);
  console.log("");
  console.log("Demo accounts (password from DEMO_PASSWORD, default Demo!Passw0rd):");
  for (const account of result.accounts) {
    console.log(`  ${account.email.padEnd(38)} ${account.role}`);
  }
  console.log("");
  console.log("All records are fictional demonstration data.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
