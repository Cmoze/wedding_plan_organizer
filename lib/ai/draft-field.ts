/** A Piper suggestion may fill the composer only while the person's field is still empty. */
export function draftIntoEmptyMessage(
  current: string,
  suggestion: string,
): { value: string; added: boolean } {
  const draft = suggestion.trim();
  if (current !== "" || !draft) return { value: current, added: false };
  return { value: draft, added: true };
}
