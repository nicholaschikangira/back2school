import fs from "node:fs";
import path from "node:path";
import App from "@/components/App";
import { parseWorkbook } from "@/lib/parseWorkbook";
export const dynamic = "force-dynamic";
export default function Page() {
  const f = path.join(process.cwd(), "data", "BackToSchool_Report.xlsx");
  return <App initial={fs.existsSync(f) ? parseWorkbook(fs.readFileSync(f)) : []} />;
}
