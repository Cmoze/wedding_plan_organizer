/** A Piper suggestion may fill the composer only while the person's field is still empty. */
export function draftIntoEmptyMessage(
  current: string,
  suggestion: string,
  changedWhileDrafting = false,
): { value: string; added: boolean } {
  const draft = suggestion.trim();
  if (changedWhileDrafting || current !== "" || !draft)
    return { value: current, added: false };
  return { value: draft, added: true };
}

/** Guards the composer while one draft request is pending and tracks input changes. */
export class DraftRequestGuard {
  private inFlight = false;
  private changedWhileDrafting = false;

  start(): boolean {
    if (this.inFlight) return false;
    this.inFlight = true;
    this.changedWhileDrafting = false;
    return true;
  }

  noteInputChange(): void {
    if (this.inFlight) this.changedWhileDrafting = true;
  }

  inputChanged(): boolean {
    return this.changedWhileDrafting;
  }

  apply(current: string, suggestion: string) {
    return draftIntoEmptyMessage(
      current,
      suggestion,
      this.changedWhileDrafting,
    );
  }

  finish(): void {
    this.inFlight = false;
  }
}
