// SPDX-License-Identifier: AGPL-3.0-only
import type { Tool } from "../lib/tool-types";
import { currentLocale } from "../i18n/locale";

export interface NavCategory {
  id: string;
  en: string;
  zh: string;
}

export const navCategories: readonly NavCategory[] = [
  { id: "data", en: "Data & JSON", zh: "数据与 JSON" },
  { id: "text", en: "Text", zh: "文本处理" },
  { id: "encoding", en: "Encoding", zh: "编码与解码" },
  { id: "security", en: "Security & Crypto", zh: "安全与加密" },
  { id: "ciphers", en: "Ciphers", zh: "古典密码" },
  { id: "images", en: "Images & SVG", zh: "图像与文档" },
  { id: "media", en: "Audio & Video", zh: "音频与视频" },
  { id: "files", en: "Files & Binary", zh: "文件与二进制" },
  { id: "web", en: "Web & Network", zh: "Web 与网络" },
  { id: "sql", en: "SQL & SQLite", zh: "SQL 与 SQLite" },
  { id: "python", en: "Python", zh: "Python" },
  { id: "rust-wasm", en: "Rust & Wasm", zh: "Rust 与 Wasm" },
  { id: "cpp", en: "C / C++", zh: "C / C++" },
  { id: "go", en: "Go", zh: "Go" },
  { id: "developer", en: "DevOps & Misc", zh: "开发与运维" },
  { id: "numbers", en: "Numbers & Units", zh: "数字与单位" },
  { id: "time", en: "Date & Time", zh: "日期与时间" },
  { id: "reference", en: "Reference", zh: "参考手册" },
  { id: "everyday", en: "Everyday", zh: "日常工具" },
];

const categoryMap = new Map(navCategories.map((c) => [c.id, c]));

export function categoryLabel(id: string): string {
  const entry = categoryMap.get(id);
  if (!entry) return id;
  return currentLocale() === "zh" ? entry.zh : entry.en;
}

const IMAGE_IDS = new Set([
  "image-compare",
  "sprite-builder",
  "favicon-builder",
  "apng-extract",
  "svg-optimizer",
  "palette-extractor",
  "qr-code",
  "qr-decode",
]);

const FILE_IDS = new Set([
  "archive-workbench",
  "hex-viewer",
  "util-file-fingerprint",
  "util-binary-strings",
  "util-binary-diff",
  "util-byte-order",
  "util-subtitle-shift",
]);

const SECURITY_IDS = new Set([
  "jwt-verify",
  "cert-inspector",
  "hmac-calc",
  "sri-generator",
  "browser-fingerprint",
]);

const DATA_IDS = new Set([
  "json-patch",
  "xml-json",
  "csv-workbench",
  "json-typescript",
  "json-schema",
  "json-diff",
  "dev-protobuf",
  "dev-msgpack-inspect",
  "dev-json-msgpack",
  "dev-cbor-inspect",
  "dev-json-cbor",
  "dev-json-keys",
  "dev-merge-patch",
  "util-json-size",
  "util-json-redact",
  "util-csv-profile",
  "everyday-csv-transpose",
]);

const WEB_IDS = new Set([
  "url-diff",
  "http-headers",
  "dev-har",
  "dev-sse",
  "curl-fetch",
  "csp-inspector",
  "util-clean-urls",
  "util-ip-range",
]);

const TIME_IDS = new Set([
  "cron-explorer",
  "everyday-business-days",
  "everyday-timesheet",
  "everyday-calendar",
]);

const TEXT_IDS = new Set([
  "regex-playground",
  "util-line-sets",
  "everyday-text-wrap",
]);

const REFERENCE_IDS = new Set([
  "microsoft-errors",
  "hresult-decode",
  "ntstatus-decode",
  "win32-hresult",
  "ldap-errors",
]);

export function toolCategoryId(tool: Tool): string {
  const id = tool.id;
  if (id.startsWith("cipher-") || id === "rot13") return "ciphers";
  if (id.startsWith("sql-")) return "sql";
  if (id.startsWith("python-") || id === "json-python-literal") return "python";
  if (
    id.startsWith("rust-") ||
    id.startsWith("cargo-") ||
    id.startsWith("wasm-")
  )
    return "rust-wasm";
  if (id.startsWith("cpp-")) return "cpp";
  if (id.startsWith("go-")) return "go";
  if (id.endsWith("-reference") || REFERENCE_IDS.has(id)) return "reference";
  if (tool.group === "Media") return "media";
  if (tool.group === "Images & documents" || IMAGE_IDS.has(id)) return "images";
  if (FILE_IDS.has(id)) return "files";
  if (tool.group === "Security" || SECURITY_IDS.has(id)) return "security";
  if (tool.group === "Encoding" || id === "encoding-file") return "encoding";
  if (tool.group === "Data" || DATA_IDS.has(id)) return "data";
  if (tool.group === "Web" || WEB_IDS.has(id)) return "web";
  if (tool.group === "Date & time" || TIME_IDS.has(id)) return "time";
  if (tool.group === "Numbers & units") return "numbers";
  if (tool.group === "Text" || TEXT_IDS.has(id)) return "text";
  if (tool.group === "Everyday") return "everyday";
  return "developer";
}

export interface GroupedTools {
  category: NavCategory;
  tools: Tool[];
}

export function groupTools(tools: Tool[]): GroupedTools[] {
  const buckets = new Map<string, Tool[]>();
  for (const cat of navCategories) buckets.set(cat.id, []);
  for (const tool of tools) {
    const catId = toolCategoryId(tool);
    buckets.get(catId)!.push(tool);
  }
  const collator = new Intl.Collator("en", { sensitivity: "base" });
  return navCategories
    .map((category) => ({
      category,
      tools: buckets
        .get(category.id)!
        .sort((a, b) => collator.compare(a.name, b.name)),
    }))
    .filter((entry) => entry.tools.length > 0);
}
