"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  apiFetch,
  getStoredGuest,
  saveStoredGuest,
  saveStoredSessionToken,
} from "@/lib/client-identity";
import type { GuestIdentity, UserPublic } from "@/types/helameet";
import { AuthModal } from "@/components/AuthModal";

interface IdentityContextValue {
  user: UserPublic | null;
  guest: GuestIdentity;
  isLoading: boolean;
  effectiveIdentity: {
    id: string;
    name: string;
    avatarColor: string;
    isGuest: boolean;
  };
  updateGuest: (patch: Partial<Omit<GuestIdentity, "guestId">>) => void;
  login: (email: string, password: string) => Promise<UserPublic>;
  register: (
    name: string,
    email: string,
    password: string
  ) => Promise<UserPublic>;
  logout: () => Promise<void>;
  openAuthModal: (mode?: "login" | "register") => void;
}

const IdentityContext = createContext<IdentityContextValue | null>(null);

export function IdentityProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [guest, setGuest] = useState<GuestIdentity>({
    guestId: "guest_init",
    displayName: "Guest Collaborator",
    avatarColor: "#10B981",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [authModalMode, setAuthModalMode] = useState<
    "login" | "register" | null
  >(null);

  useEffect(() => {
    apiFetch<{ user: UserPublic | null }>("/api/auth/me")
      .then((data) => {
        setGuest(getStoredGuest());
        setUser(data.user ?? null);
      })
      .catch(() => {
        setGuest(getStoredGuest());
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const updateGuest = useCallback(
    (patch: Partial<Omit<GuestIdentity, "guestId">>) => {
      setGuest((prev) => {
        const next: GuestIdentity = {
          ...prev,
          ...patch,
          displayName: (patch.displayName ?? prev.displayName).trim() || prev.displayName,
        };
        saveStoredGuest(next);
        return next;
      });
    },
    []
  );

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ user: UserPublic; sessionToken: string }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    saveStoredSessionToken(res.sessionToken);
    setUser(res.user);
    setAuthModalMode(null);
    return res.user;
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await apiFetch<{ user: UserPublic; sessionToken: string }>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({ name, email, password }),
        }
      );
      saveStoredSessionToken(res.sessionToken);
      setUser(res.user);
      setAuthModalMode(null);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    saveStoredSessionToken(null);
    setUser(null);
  }, []);

  const openAuthModal = useCallback((mode: "login" | "register" = "login") => {
    setAuthModalMode(mode);
  }, []);

  const effectiveIdentity = useMemo(
    () =>
      user
        ? {
            id: user.id,
            name: user.name,
            avatarColor: user.avatarColor,
            isGuest: false,
          }
        : {
            id: guest.guestId,
            name: guest.displayName,
            avatarColor: guest.avatarColor,
            isGuest: true,
          },
    [user, guest]
  );

  const value = useMemo<IdentityContextValue>(
    () => ({
      user,
      guest,
      isLoading,
      effectiveIdentity,
      updateGuest,
      login,
      register,
      logout,
      openAuthModal,
    }),
    [
      user,
      guest,
      isLoading,
      effectiveIdentity,
      updateGuest,
      login,
      register,
      logout,
      openAuthModal,
    ]
  );

  return (
    <IdentityContext.Provider value={value}>
      {children}
      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          defaultName={guest.displayName.startsWith("Guest ") ? "" : guest.displayName}
          onClose={() => setAuthModalMode(null)}
          onLogin={login}
          onRegister={register}
        />
      )}
    </IdentityContext.Provider>
  );
}

export function useIdentity(): IdentityContextValue {
  const ctx = useContext(IdentityContext);
  if (!ctx) {
    throw new Error("useIdentity must be used within IdentityProvider");
  }
  return ctx;
}
