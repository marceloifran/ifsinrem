/**
 * INT-01: jurisdiction configuration.
 *
 * Country-specific product rules (regulatory references, tax ID labels,
 * formats) resolve from companies.country instead of being hardcoded.
 * Argentina is the only fully supported jurisdiction today; new countries
 * must be validated legally before enabling claims (see docs/localizacion.md).
 */

export type CountryCode = "AR" | string;

export interface JurisdictionConfig {
  country: CountryCode;
  /** BCP-47 locale for dates/numbers */
  locale: string;
  /** ISO 4217 currency */
  currency: string;
  /** Regulatory reference shown to users (null = no local claim) */
  ppeRegulationLabel: string | null;
  /** Label for the company tax ID field */
  taxIdLabel: string;
  /** Whether the SRT Form 299 PDF flow is available */
  supportsForm299: boolean;
}

const JURISDICTIONS: Record<string, JurisdictionConfig> = {
  AR: {
    country: "AR",
    locale: "es-AR",
    currency: "ARS",
    ppeRegulationLabel: "Res. SRT 299/11",
    taxIdLabel: "CUIT",
    supportsForm299: true,
  },
};

const DEFAULT_JURISDICTION: JurisdictionConfig = JURISDICTIONS["AR"];

export function getJurisdiction(country?: string | null): JurisdictionConfig {
  if (!country) return DEFAULT_JURISDICTION;
  return JURISDICTIONS[country.toUpperCase()] ?? { ...DEFAULT_JURISDICTION, country: country.toUpperCase() };
}

/** Human-readable country name for UI labels */
export function getCountryName(country?: string | null): string {
  const names: Record<string, { es: string; en: string }> = {
    AR: { es: "Argentina", en: "Argentina" },
  };
  const entry = country ? names[country.toUpperCase()] : undefined;
  return entry ? entry.es : (country || "").toUpperCase();
}
