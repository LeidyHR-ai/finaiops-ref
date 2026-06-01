interface Args {
  urlKey: string | null;
  hasContract: boolean;
  defaultExplorerKey: string | null;
}

export function resolveSelectedKey({
  urlKey,
  hasContract,
  defaultExplorerKey,
}: Args): string | null {
  if (urlKey) return urlKey;
  if (hasContract) return null;
  return defaultExplorerKey;
}
