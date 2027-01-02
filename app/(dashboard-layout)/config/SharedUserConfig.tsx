"use client";

import { createContext, useContext, useState } from "react";
import { useUserConfig, type UserConfig } from "@/app/hooks/useUserConfig";

export type SettingsSection = "format" | "global-currency";

type Shared = ReturnType<typeof useUserConfig> & {
  changedIn: SettingsSection | null;
  setChangedIn: (section: SettingsSection) => void;
};

const SharedContext = createContext<Shared | null>(null);

/**
 * One copy of the settings for every section that changes them. A save writes the whole row, so a
 * section with its own copy would write back what another one has since changed.
 */
export function SharedUserConfigProvider({ children }: { children: React.ReactNode }) {
  const settings = useUserConfig();
  const [changedIn, setChangedIn] = useState<SettingsSection | null>(null);

  return (
    <SharedContext.Provider value={{ ...settings, changedIn, setChangedIn }}>{children}</SharedContext.Provider>
  );
}

/** The shared settings as one section sees them: a failed save is reported where the change was made. */
export function useSharedUserConfig(section: SettingsSection) {
  const shared = useContext(SharedContext);
  if (!shared) throw new Error("useSharedUserConfig needs a SharedUserConfigProvider around it");
  const { changedIn, setChangedIn, error, update, ...settings } = shared;

  return {
    ...settings,
    error: changedIn === section ? error : null,
    update: (patch: Partial<UserConfig>) => {
      setChangedIn(section);
      update(patch);
    },
  };
}
