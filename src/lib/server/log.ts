/**
 * What a server log may say about an error. Convex errors can quote a visitor's text
 * and workspace token, so this keeps only fields that can hold neither.
 */
export function redacted(error: unknown) {
  const failure = error instanceof Error ? error : undefined;
  const cause = failure?.cause as { code?: unknown } | undefined;
  return {
    error: failure?.name ?? typeof error,
    code: typeof cause?.code === "string" ? cause.code : undefined,
    convexRequest: /\[Request ID: (\w+)\]/.exec(failure?.message ?? "")?.[1],
  };
}
