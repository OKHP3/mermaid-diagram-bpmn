import { rmSync } from "node:fs";

rmSync("package-lock.json", { force: true });
rmSync("yarn.lock", { force: true });

if (!process.env.npm_config_user_agent?.startsWith("pnpm/")) {
  console.error("Use the pnpm version pinned in package.json. On Replit run `bash scripts/replit-pnpm.sh install`.");
  process.exit(1);
}
