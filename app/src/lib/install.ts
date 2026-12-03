export type InstallState = 'installed' | 'prompt' | 'ios' | 'none';
export const useInstallState = (): InstallState => 'none';
export const promptInstall = async () => {};
