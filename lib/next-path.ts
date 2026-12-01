/** Only same-site destinations used by the invitation and sign-in flows are allowed. */
export function safeNext(value: unknown) {
  const next = typeof value === "string" ? value : "";
  return /^\/join\?ticket=[a-f0-9]{64}$/.test(next) || next === "/workspace" ? next : "/workspace";
}
export const ticketPattern = /^[a-f0-9]{64}$/;
