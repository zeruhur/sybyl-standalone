import { useEffect, useState } from "react";
import { keychainGet, keychainSet } from "../lib/keychain";
import { DEFAULT_SETTINGS, normalizeSettings } from "../lib/settings";
import { SybylSettings } from "../lib/types";
import { isAndroid, loadSetting, saveSetting } from "../lib/vault";

const KEYCHAIN_PROVIDERS = ["anthropic", "openai", "gemini"] as const;

/** Reads a provider's API key from the OS keychain, falling back to (and migrating in) a
 * legacy plaintext value that may still be sitting in the settings store from before Phase 3. */
async function migrateAndLoadApiKey(account: string, legacyKey: string): Promise<string> {
  try {
    const stored = await keychainGet(account);
    if (stored) return stored;
    if (legacyKey) {
      await keychainSet(account, legacyKey).catch(() => {});
    }
    return legacyKey;
  } catch {
    return legacyKey;
  }
}

export type SettingsApi = ReturnType<typeof useSettings>;

/** App settings: loaded once at startup (API keys from the OS keychain), saved on every change. */
export function useSettings() {
  const [settings, setSettings] = useState<SybylSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    (async () => {
      const normalized = normalizeSettings(await loadSetting<SybylSettings>("sybylSettings"));
      for (const id of KEYCHAIN_PROVIDERS) {
        normalized.providers[id].apiKey = await migrateAndLoadApiKey(id, normalized.providers[id].apiKey);
      }
      setSettings(normalized);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  async function saveSettings(next: SybylSettings) {
    setSettings(next);
    // The keyring crate has no Android backend (it silently falls back to a no-op mock store),
    // so on Android the keys stay in the app-private settings store. Blanking them there, as on
    // desktop, would lose every API key on the next launch.
    if (isAndroid()) {
      await saveSetting("sybylSettings", next);
      return;
    }
    const toStore: SybylSettings = {
      ...next,
      providers: {
        ...next.providers,
        anthropic: { ...next.providers.anthropic, apiKey: "" },
        openai: { ...next.providers.openai, apiKey: "" },
        gemini: { ...next.providers.gemini, apiKey: "" }
      }
    };
    await saveSetting("sybylSettings", toStore);
    await Promise.all(KEYCHAIN_PROVIDERS.map((id) => keychainSet(id, next.providers[id].apiKey).catch(() => {})));
  }

  return {
    settings,
    saveSettings,
    toggleTheme() {
      void saveSettings({ ...settings, theme: settings.theme === "dark" ? "light" : "dark" });
    },
    toggleFormatToolbar() {
      void saveSettings({ ...settings, showFormatToolbar: !settings.showFormatToolbar });
    }
  };
}
