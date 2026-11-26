import QRCode from "qrcode";
import { appUrl } from "./config";

export function qrTargetUrl(kind: "room" | "common" | "join", token: string): string {
  return `${appUrl()}/${kind === "join" ? "join" : "q"}/${token}`;
}

/** Server-side SVG QR code as a data URI (no network, no client JS). */
export async function qrDataUri(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
