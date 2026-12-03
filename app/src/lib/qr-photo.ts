/** Native builds scan live; there is no photo fallback to offer. */
export async function scanQrFromPhoto(_uri: string): Promise<string | null> {
  return null;
}
