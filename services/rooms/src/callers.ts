/**
 * How many of the eight parts of an IPv6 address name the network it's in.
 */
const NETWORK_PARTS = 4;



/**
 * What a caller's tries are counted by: their address, or for IPv6 the network it's in, as one home or phone has
 * more addresses there than anyone could count.
 *
 * @param address Their address
 * @returns What stands for them
 */
export function callerOf(address: string): string {
  const [head = "", tail] = address.split("::");

  if (!address.includes(":")) {
    return address;
  }

  const first = head.split(":").filter(part => part !== "");
  const last = tail?.split(":").filter(part => part !== "") ?? [];
  // Two colons in a row stand for as many zeros as are missing.
  const zeros = Array.from<string>({ length: Math.max(0, NETWORK_PARTS * 2 - first.length - last.length) }).fill("0");

  return [...first, ...zeros, ...last].slice(0, NETWORK_PARTS).join(":");
}
