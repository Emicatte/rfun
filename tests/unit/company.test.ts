import { describe, expect, it } from "vitest";
import { COMPANY } from "@/content/company";
import { DICTIONARIES } from "@/i18n/dictionaries";

// Audit 2026-12-02: the portal said in every language that its operator "has not been
// published yet". The operator is now named from the registry certificate.
describe("company information", () => {
  it("names the registered company", () => {
    expect(COMPANY.legalName).toBe("RPagos Sociedad de Responsabilidad Limitada");
    expect(COMPANY.registration).toMatch(/^3-102-\d{6}$/);
  });

  it("no language still says the operator is unpublished, and the footer names it", () => {
    for (const [locale, d] of Object.entries(DICTIONARIES)) {
      const legal = d.legal as Record<string, string>;
      expect(legal.companyDraft, locale).toBeUndefined();
      expect(legal.companyLegalName, locale).toBeTruthy();
      expect(legal.companyRegistration, locale).toBeTruthy();
      expect(legal.companyOffice, locale).toBeTruthy();
      expect(d.footer.companyNote, locale).toContain(COMPANY.shortName);
      expect(legal.privacyDraft, locale).toContain(COMPANY.shortName);
      expect(legal.termsDraft, locale).toContain(COMPANY.shortName);
    }
  });
});
