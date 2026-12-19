import { describe, expect, it } from "vitest";

import { recordOf } from "../src/core/record";



describe("recordOf", () => {
  it("builds one entry per key", () => {
    expect(recordOf(["a", "b"], key => key.toUpperCase())).toEqual({ a: "A", b: "B" });
  });
});
