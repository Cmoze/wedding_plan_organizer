import { describe, expect, it } from "vitest";
import { DraftRequestGuard, draftIntoEmptyMessage } from "@/lib/ai/draft-field";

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

  it("does not add a late draft when the field was changed then cleared", () => {
    expect(draftIntoEmptyMessage("", "Piper's reply", true)).toEqual({
      value: "",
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

describe("DraftRequestGuard", () => {
  it("allows only one request at a time", () => {
    const guard = new DraftRequestGuard();
    expect(guard.start()).toBe(true);
    expect(guard.start()).toBe(false);
    guard.finish();
    expect(guard.start()).toBe(true);
  });

  it("discards a delayed response after the user types and clears the field", async () => {
    const guard = new DraftRequestGuard();
    let resolve!: (reply: string) => void;
    const response = new Promise<string>((done) => {
      resolve = done;
    });

    expect(guard.start()).toBe(true);
    const applyResponse = response.then((reply) => guard.apply("", reply));
    guard.noteInputChange(); // The user types while Piper is waiting.
    guard.noteInputChange(); // Then clears the field before Piper replies.
    resolve("A late draft");

    await expect(applyResponse).resolves.toEqual({ value: "", added: false });
    expect(guard.inputChanged()).toBe(true);
    guard.finish();
  });
});
