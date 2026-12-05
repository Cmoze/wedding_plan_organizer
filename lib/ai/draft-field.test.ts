import { describe, expect, it } from "vitest";
import { draftIntoEmptyMessage } from "@/lib/ai/draft-field";

describe("draftIntoEmptyMessage", () => {
  it("fills an empty field with trimmed reply text", () => {
    expect(draftIntoEmptyMessage("", "  Thanks for the update.  ")).toEqual({
      value: "Thanks for the update.",
      added: true,
    });
  });

  it("preserves text typed while Piper was working", () => {
    expect(draftIntoEmptyMessage("I can type here", "Piper's reply")).toEqual({
      value: "I can type here",
      added: false,
    });
  });

  it("does not replace even whitespace already in the field", () => {
    expect(draftIntoEmptyMessage(" ", "Piper's reply")).toEqual({
      value: " ",
      added: false,
    });
  });

  it("does not add a blank suggestion", () => {
    expect(draftIntoEmptyMessage("", "  \n ")).toEqual({
      value: "",
      added: false,
    });
  });
});
