import { describe, expect, it } from "vitest";
import { decodeName, diffFields, functionLabel, industryLabel, manufacturerLabel, nameHex } from "./isoname";

/** Compose a NAME from field values, LSB first, exactly as J1939 lays it out. */
function compose(fields: {
  identityNumber: number;
  manufacturerCode: number;
  ecuInstance: number;
  functionInstance: number;
  functionCode: number;
  deviceClass: number;
  deviceClassInstance: number;
  industryGroup: number;
  selfConfigurable: number;
}): bigint {
  let name = 0n;
  name |= BigInt(fields.identityNumber);
  name |= BigInt(fields.manufacturerCode) << 21n;
  name |= BigInt(fields.ecuInstance) << 32n;
  name |= BigInt(fields.functionInstance) << 35n;
  name |= BigInt(fields.functionCode) << 40n;
  name |= BigInt(fields.deviceClass) << 49n;
  name |= BigInt(fields.deviceClassInstance) << 56n;
  name |= BigInt(fields.industryGroup) << 60n;
  name |= BigInt(fields.selfConfigurable) << 63n;
  return name;
}

const BALER = {
  identityNumber: 0x12345,
  manufacturerCode: 1407,
  ecuInstance: 1,
  functionInstance: 2,
  functionCode: 129,
  deviceClass: 2,
  deviceClassInstance: 3,
  industryGroup: 2,
  selfConfigurable: 1,
};

describe("NAME decoder", () => {
  it("decodes every field from a composed 64-bit NAME", () => {
    const value = compose(BALER);
    const decoded = decodeName(value);
    expect(decoded).toEqual({ ...BALER, reserved: 0 });
  });

  it("accepts decimal and hex strings for the same NAME", () => {
    const value = compose(BALER);
    expect(decodeName(value.toString())).toEqual(decodeName(`0x${value.toString(16)}`));
  });

  it("renders a fixed-width 16-digit hex NAME", () => {
    const hex = nameHex(compose(BALER));
    expect(hex).toMatch(/^0x[0-9a-f]{16}$/);
    expect(hex.length).toBe(18);
  });

  it("reports only the fields that differ between two NAMEs", () => {
    const before = decodeName(compose(BALER));
    const after = decodeName(compose({ ...BALER, identityNumber: 0x1fffff, industryGroup: 3 }));
    const changed = diffFields(before, after);
    expect([...changed].sort()).toEqual(["identityNumber", "industryGroup"]);
  });

  it("labels known and unknown codes without inventing meaning", () => {
    expect(industryLabel(2)).toBe("Agricultural and forestry");
    expect(industryLabel(9)).toBe("Reserved");
    expect(functionLabel(129)).toBe("Sprayer");
    expect(functionLabel(250)).toBe("Reserved / manufacturer");
    expect(manufacturerLabel(1407)).toBe("Simulation code 1407");
    expect(manufacturerLabel(12)).toBe("Code 12");
  });
});
