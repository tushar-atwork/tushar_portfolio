import { describe, expect, it } from "vitest";
import { open, seal } from "../secrets.ts";

const SECRET = "a".repeat(40);

describe("saved secrets", () => {
  it("round-trips without storing the value in the clear", () => {
    const sealed = seal("AIza-example-key-value", SECRET);
    expect(JSON.stringify(sealed)).not.toContain("AIza-example");
    expect(open(sealed, SECRET)).toBe("AIza-example-key-value");
    expect(seal("AIza-example-key-value", SECRET).data).not.toBe(sealed.data);
  });

  it("gives nothing for another secret or an altered value", () => {
    const sealed = seal("value", SECRET);
    expect(open(sealed, "b".repeat(40))).toBeNull();
    expect(open({ ...sealed, tag: Buffer.alloc(16).toString("base64") }, SECRET)).toBeNull();
    expect(open({ ...sealed, data: Buffer.from("other").toString("base64") }, SECRET)).toBeNull();
  });
});
