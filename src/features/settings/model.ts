export const DEFAULT_USER_NAME = "Breno";
export const USER_NAME_MAX = 40;

export function normalizeUserName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, USER_NAME_MAX);
}

export function isValidUserName(raw: string): boolean {
  const name = normalizeUserName(raw);
  return name.length >= 1 && name.length <= USER_NAME_MAX;
}

export function userInitial(name: string): string {
  return normalizeUserName(name).charAt(0).toUpperCase() || "B";
}
