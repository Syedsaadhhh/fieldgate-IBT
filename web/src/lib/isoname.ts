export interface NameFields {
  identityNumber: number;
  manufacturerCode: number;
  ecuInstance: number;
  functionInstance: number;
  functionCode: number;
  reserved: number;
  deviceClass: number;
  deviceClassInstance: number;
  industryGroup: number;
  selfConfigurable: number;
}

export const NAME_FIELDS: { key: keyof NameFields; label: string; bits: string }[] = [
  { key: "identityNumber", label: "Identity number", bits: "21 bits" },
  { key: "manufacturerCode", label: "Manufacturer code", bits: "11 bits" },
  { key: "ecuInstance", label: "ECU instance", bits: "3 bits" },
  { key: "functionInstance", label: "Function instance", bits: "5 bits" },
  { key: "functionCode", label: "Function", bits: "8 bits" },
  { key: "reserved", label: "Reserved", bits: "1 bit" },
  { key: "deviceClass", label: "Device class", bits: "7 bits" },
  { key: "deviceClassInstance", label: "Device class inst.", bits: "4 bits" },
  { key: "industryGroup", label: "Industry group", bits: "3 bits" },
  { key: "selfConfigurable", label: "Self-configurable", bits: "1 bit" },
];

export function decodeName(value: string | bigint): NameFields {
  const name = typeof value === "bigint" ? value : BigInt(value);
  const field = (shift: number, mask: number) => Number((name >> BigInt(shift)) & BigInt(mask));
  return {
    identityNumber: field(0, 0x1fffff),
    manufacturerCode: field(21, 0x7ff),
    ecuInstance: field(32, 0x7),
    functionInstance: field(35, 0x1f),
    functionCode: field(40, 0xff),
    reserved: field(48, 0x1),
    deviceClass: field(49, 0x7f),
    deviceClassInstance: field(56, 0xf),
    industryGroup: field(60, 0x7),
    selfConfigurable: field(63, 0x1),
  };
}

export function nameHex(value: bigint): string {
  return `0x${value.toString(16).padStart(16, "0")}`;
}

export function diffFields(a: NameFields, b: NameFields): Set<keyof NameFields> {
  const changed = new Set<keyof NameFields>();
  for (const field of NAME_FIELDS) {
    if (a[field.key] !== b[field.key]) changed.add(field.key);
  }
  return changed;
}

export function industryLabel(code: number): string {
  const labels: Record<number, string> = {
    0: "Non-specific",
    1: "On-highway",
    2: "Agricultural and forestry",
    3: "Construction",
    4: "Marine",
    5: "Industrial",
  };
  return labels[code] ?? "Reserved";
}

export function functionLabel(code: number): string {
  const labels: Record<number, string> = {
    0: "Non-specific",
    128: "Rate control",
    129: "Sprayer",
    130: "Planter / seeder",
  };
  return labels[code] ?? "Reserved / manufacturer";
}

export function manufacturerLabel(code: number): string {
  return code === 1407 ? "Simulation code 1407" : `Code ${code}`;
}
