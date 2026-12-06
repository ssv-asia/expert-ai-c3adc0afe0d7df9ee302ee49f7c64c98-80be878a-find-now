// Native builds: the demo library is a web feature for now.
export const demoSupported = false;
export async function loadDemo(): Promise<void> {}
export async function maybeLoadDemoFromUrl(_isEmpty: () => Promise<boolean>): Promise<boolean> {
  return false;
}
export const hasLocalDemo = () => false;
export async function purgeDemoData(): Promise<void> {}
