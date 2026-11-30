/**
 * A From header with a display name: `"Maya & Jordan" <maya-jordan@mail.togetherwed.com>`.
 * The name is always quoted, with quotes and backslashes escaped and line breaks removed, so a
 * name like `Sam "Sammy" O'Brien` can't break the header or add another one. Accents stay as
 * they are; Resend encodes them for the wire.
 */
export function fromHeader(name: string, address: string): string {
  const clean = name
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const safeAddress = address.replace(/[\s<>"]/g, "");
  if (!clean) return safeAddress;
  return `"${clean.replace(/(["\\])/g, "\\$1")}" <${safeAddress}>`;
}
