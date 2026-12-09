/** Public test key. It provides no device-identity authentication. */
export function developmentTestProof(applicationId: string | undefined): string | null {
  return applicationId === 'com.euphoria.staging' ? '01'.repeat(32) : null;
}
