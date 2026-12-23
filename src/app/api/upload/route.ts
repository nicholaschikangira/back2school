import { NextResponse } from "next/server";
import { parseWorkbook } from "@/lib/parseWorkbook";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an .xlsx file to upload." }, { status: 400 });
    return NextResponse.json({ items: parseWorkbook(Buffer.from(await file.arrayBuffer())) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not read the file." }, { status: 422 });
  }
}
