import { describe, expect, it } from "vitest";
import { isValidUserName, normalizeUserName, userInitial } from "./model";

describe("configurações: nome do usuário", () => {
  it("normaliza espaços e limita o tamanho", () => {
    expect(normalizeUserName("  Breno   Barroso ")).toBe("Breno Barroso");
    expect(normalizeUserName("x".repeat(60))).toHaveLength(40);
  });

  it("rejeita nome vazio e deriva a inicial do avatar", () => {
    expect(isValidUserName("   ")).toBe(false);
    expect(isValidUserName("Breno")).toBe(true);
    expect(userInitial("breno")).toBe("B");
  });
});
