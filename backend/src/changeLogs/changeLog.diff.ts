export interface ChangeItem {
  path: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface LineSnapshot {
  id: string | null;
  fields: Record<string, unknown>;
}

const SKIP_KEYS = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "docId",
  "referenceId",
  "document",
  "reference",
  "user",
  "entry",
  "docValue",
  "docValues",
  "docTableItems",
  "refValues",
  "enterprise",
  "senderReference",
  "receiverReference",
  "analiticReference",
  "productForChargeReference",
  "carReference",
  "senderPersonReference",
  "materialResponsiblePerson",
  "mediatorReference",
  "partnerReference",
  "delivererReference",
]);

const JSON_AS_WHOLE = new Set([
  "formworkLayout",
  "tmzWorks",
  "tmzMaterials",
  "tmzTechMap",
  "tmzComponents",
  "tmzPricing",
  "filesFromScaling",
  "filesFromDrawing",
  "allowedProductionDeptIds",
]);

const DOCUMENT_HEADER_FIELDS = [
  "date",
  "documentType",
  "docStatus",
  "enterpriseId",
  "isInterEnterprise",
  "sourceEnterpriseId",
  "targetEnterpriseId",
  "documentTypeForSender",
  "documentTypeForReceiver",
  "isLocked",
  "rejectionReason",
] as const;

const REFERENCE_HEADER_FIELDS = [
  "name",
  "article",
  "typeReference",
  "parentId",
  "isFolder",
  "enterpriseId",
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value != null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

export function normalizeValue(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.slice(0, 10);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map((item) => normalizeValue(item));
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = normalizeValue(item);
    }
    return out;
  }
  return value;
}

function isEmptyValue(value: unknown): boolean {
  if (value == null || value === false) return true;
  if (typeof value === "number") return value === 0;
  if (typeof value === "string") return value === "" || value === "0";
  if (Array.isArray(value)) return value.length === 0;
  if (isPlainObject(value)) return Object.keys(value).length === 0;
  return false;
}

function sameValue(left: unknown, right: unknown): boolean {
  const a = normalizeValue(left);
  const b = normalizeValue(right);
  if (isEmptyValue(a) && isEmptyValue(b)) return true;
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number" && a === b) return true;
  if (
    (typeof a === "number" || typeof a === "string") &&
    (typeof b === "number" || typeof b === "string")
  ) {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb) && na === nb) return true;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

function plainOf(source: unknown): Record<string, unknown> {
  if (source == null) return {};
  if (typeof (source as { get?: unknown }).get === "function") {
    return (source as { get: (opts: { plain: boolean }) => Record<string, unknown> }).get({
      plain: true,
    });
  }
  return source as Record<string, unknown>;
}

export function stripFields(source: unknown): Record<string, unknown> {
  const plain = plainOf(source);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(plain)) {
    if (SKIP_KEYS.has(key)) continue;
    if (isPlainObject(value) && !JSON_AS_WHOLE.has(key) && !Array.isArray(value)) {
      const nestedKeys = Object.keys(value);
      const looksLikeModel =
        "id" in value &&
        nestedKeys.some((nested) => nested === "name" || nested === "createdAt");
      if (looksLikeModel) continue;
    }
    out[key] = normalizeValue(value);
  }
  return out;
}

function pickHeader(
  source: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    out[field] = normalizeValue(source[field]);
  }
  return out;
}

export function snapshotDocument(source: unknown): Record<string, unknown> | null {
  if (source == null) return null;
  const plain = plainOf(source);
  const linesRaw = Array.isArray(plain.docTableItems) ? plain.docTableItems : [];
  const lines: LineSnapshot[] = linesRaw.map((item) => {
    const row = plainOf(item);
    const id = row.id == null ? null : String(row.id);
    return { id, fields: stripFields(row) };
  });
  return {
    ...pickHeader(plain, DOCUMENT_HEADER_FIELDS),
    docValues: stripFields(plain.docValues),
    lines,
  };
}

export function snapshotReference(source: unknown): Record<string, unknown> | null {
  if (source == null) return null;
  const plain = plainOf(source);
  return {
    ...pickHeader(plain, REFERENCE_HEADER_FIELDS),
    refValues: stripFields(plain.refValues),
  };
}

function diffObject(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  prefix: string,
  out: ChangeItem[],
): void {
  const left = before || {};
  const right = after || {};
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (key === "lines") {
      diffLines(
        (left.lines as LineSnapshot[]) || [],
        (right.lines as LineSnapshot[]) || [],
        out,
      );
      continue;
    }
    const path = prefix ? `${prefix}.${key}` : key;
    const a = left[key];
    const b = right[key];
    if (JSON_AS_WHOLE.has(key) || Array.isArray(a) || Array.isArray(b)) {
      if (!sameValue(a, b)) {
        out.push({
          path,
          oldValue: normalizeValue(a),
          newValue: normalizeValue(b),
        });
      }
      continue;
    }
    if (isPlainObject(a) || isPlainObject(b)) {
      diffObject(
        isPlainObject(a) ? a : {},
        isPlainObject(b) ? b : {},
        path,
        out,
      );
      continue;
    }
    if (!sameValue(a, b)) {
      out.push({
        path,
        oldValue: normalizeValue(a),
        newValue: normalizeValue(b),
      });
    }
  }
}

function diffLines(
  beforeLines: LineSnapshot[],
  afterLines: LineSnapshot[],
  out: ChangeItem[],
): void {
  const before = beforeLines || [];
  const after = afterLines || [];
  const beforeIds = new Set(before.map((line) => line?.id).filter(Boolean) as string[]);
  const afterIds = new Set(after.map((line) => line?.id).filter(Boolean) as string[]);
  const sharesId = before.some((line) => line?.id && afterIds.has(line.id));

  if (sharesId) {
    const beforeMap = new Map<string, LineSnapshot>();
    for (const line of before) {
      if (line?.id) beforeMap.set(line.id, line);
    }
    const afterMap = new Map<string, LineSnapshot>();
    for (const line of after) {
      if (line?.id) afterMap.set(line.id, line);
    }
    for (const [id, line] of beforeMap) {
      const next = afterMap.get(id);
      if (!next) {
        out.push({
          path: `lines.${id}._removed`,
          oldValue: line.fields,
          newValue: null,
        });
        continue;
      }
      diffObject(line.fields, next.fields, `lines.${id}`, out);
    }
    for (const line of after) {
      if (line?.id && beforeIds.has(line.id)) continue;
      out.push({
        path: `lines.${line?.id || "new"}._added`,
        oldValue: null,
        newValue: line?.fields || {},
      });
    }
    return;
  }

  const length = Math.max(before.length, after.length);
  for (let index = 0; index < length; index += 1) {
    const left = before[index];
    const right = after[index];
    const key = String(index + 1);
    if (left && !right) {
      out.push({
        path: `lines.${key}._removed`,
        oldValue: left.fields,
        newValue: null,
      });
      continue;
    }
    if (!left && right) {
      out.push({
        path: `lines.${key}._added`,
        oldValue: null,
        newValue: right.fields,
      });
      continue;
    }
    if (left && right) {
      diffObject(left.fields, right.fields, `lines.${key}`, out);
    }
  }
}

export function diffSnapshots(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): ChangeItem[] {
  const changes: ChangeItem[] = [];
  diffObject(before, after, "", changes);
  return changes;
}

export function documentTitle(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return "";
  const type = snapshot.documentType ? String(snapshot.documentType) : "";
  const date = snapshot.date != null ? String(snapshot.date) : "";
  return `${type} ${date}`.trim().slice(0, 500);
}

export function referenceTitle(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return "";
  const type = snapshot.typeReference ? String(snapshot.typeReference) : "";
  const name = snapshot.name ? String(snapshot.name) : "";
  return `${type} ${name}`.trim().slice(0, 500);
}
