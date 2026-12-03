import { describe, expect, it } from "vitest";
import { passwordProblem } from "./password";

describe("passwordProblem", () => {
  it("requires at least 8 characters", () => {
    expect(passwordProblem("corta")).toMatch(/8 caratteri/);
    expect(passwordProblem("abbastanza")).toBeNull();
  });

  it("caps the length so hashing stays cheap", () => {
    expect(passwordProblem("a".repeat(129))).toMatch(/128/);
  });

  it("refuses passwords that are only spaces", () => {
    expect(passwordProblem("          ")).not.toBeNull();
  });
});
