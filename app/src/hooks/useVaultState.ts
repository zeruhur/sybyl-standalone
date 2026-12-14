import { useCallback, useEffect, useState } from "react";
import { VaultFile } from "../lib/types";
import { getSavedVaultPath, initAndroidVault, isAndroid, listVaultFiles } from "../lib/vault";

export type VaultState = ReturnType<typeof useVaultState>;

/** The vault folder and its note list. The saved vault (or, on Android, the app's own vault
 * folder) loads at startup. */
export function useVaultState() {
  const [vaultPath, setVaultPath] = useState<string | null>(null);
  const [files, setFiles] = useState<VaultFile[]>([]);

  const refreshFiles = useCallback(async (path: string) => {
    const list = await listVaultFiles(path);
    setFiles(list);
    return list;
  }, []);

  useEffect(() => {
    (async () => {
      const saved = (await getSavedVaultPath()) ?? (isAndroid() ? await initAndroidVault() : null);
      if (saved) {
        setVaultPath(saved);
        await refreshFiles(saved);
      }
    })();
  }, [refreshFiles]);

  return { vaultPath, setVaultPath, files, setFiles, refreshFiles };
}
