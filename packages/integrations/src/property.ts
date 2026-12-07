/** Property and GIS provider abstraction. */

export interface AddressQuery {
  address: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export interface ParcelGeometry {
  type: "Polygon";
  /** [longitude, latitude] rings. */
  coordinates: number[][][];
}

export interface PropertyRecord {
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  parcelId: string | null;
  zoning: string | null;
  lotAreaSqft: number | null;
  yearBuilt: number | null;
  latitude: number | null;
  longitude: number | null;
  geometry: ParcelGeometry | null;
  source: string;
  sourceUpdatedAt: string | null;
  /** True when the record is fixture data rather than an authoritative source. */
  isAuthoritative: boolean;
}

export interface PropertyProvider {
  readonly name: string;
  readonly requiresNetwork: boolean;
  lookupAddress(query: AddressQuery): Promise<PropertyRecord[]>;
  lookupParcel(parcelId: string): Promise<PropertyRecord | null>;
  health(): Promise<{ ok: boolean; message: string }>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}

/** Deterministic fixture provider used for local development and tests. */
export class FixturePropertyProvider implements PropertyProvider {
  readonly name = "fixture";
  readonly requiresNetwork = false;
  constructor(private readonly records: PropertyRecord[] = []) {}

  async lookupAddress(query: AddressQuery): Promise<PropertyRecord[]> {
    const needle = query.address.trim().toLowerCase();
    return this.records.filter((record) =>
      `${record.addressLine1} ${record.city} ${record.state} ${record.postalCode}`
        .toLowerCase()
        .includes(needle),
    );
  }

  async lookupParcel(parcelId: string): Promise<PropertyRecord | null> {
    return this.records.find((record) => record.parcelId === parcelId) ?? null;
  }

  async health() {
    return { ok: true, message: `Fixture provider loaded with ${this.records.length} parcels.` };
  }
}

/**
 * ArcGIS adapter using the documented geocoding and feature query APIs.
 * Requires ARCGIS_API_KEY and an explicit service URL; it is never called
 * unless credentials are configured.
 */
export class ArcGisPropertyProvider implements PropertyProvider {
  readonly name = "arcgis";
  readonly requiresNetwork = true;

  constructor(
    private readonly apiKey: string | undefined = process.env.ARCGIS_API_KEY,
    private readonly geocodeUrl: string | undefined = process.env.ARCGIS_GEOCODE_URL,
    private readonly parcelLayerUrl: string | undefined = process.env.ARCGIS_PARCEL_LAYER_URL,
  ) {}

  private assertConfigured() {
    if (!this.apiKey || !this.geocodeUrl) {
      throw new ProviderNotConfiguredError(
        "ArcGIS lookup requires ARCGIS_API_KEY and ARCGIS_GEOCODE_URL (and optionally ARCGIS_PARCEL_LAYER_URL).",
      );
    }
  }

  async lookupAddress(query: AddressQuery): Promise<PropertyRecord[]> {
    this.assertConfigured();
    const url = new URL(`${this.geocodeUrl}/findAddressCandidates`);
    url.searchParams.set("f", "json");
    url.searchParams.set(
      "singleLine",
      [query.address, query.city, query.state, query.postalCode].filter(Boolean).join(", "),
    );
    url.searchParams.set("outFields", "*");
    url.searchParams.set("maxLocations", "5");
    url.searchParams.set("token", this.apiKey!);
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`ArcGIS geocoder returned ${response.status}.`);
    const data = (await response.json()) as {
      candidates?: { address: string; location: { x: number; y: number }; attributes: Record<string, string> }[];
    };
    return (data.candidates ?? []).map((candidate) => ({
      addressLine1: candidate.address,
      city: query.city ?? "",
      state: query.state ?? "",
      postalCode: query.postalCode ?? "",
      parcelId: candidate.attributes?.APN ?? null,
      zoning: candidate.attributes?.ZONING ?? null,
      lotAreaSqft: null,
      yearBuilt: null,
      latitude: candidate.location.y,
      longitude: candidate.location.x,
      geometry: null,
      source: "arcgis",
      sourceUpdatedAt: null,
      isAuthoritative: true,
    }));
  }

  async lookupParcel(parcelId: string): Promise<PropertyRecord | null> {
    this.assertConfigured();
    if (!this.parcelLayerUrl) {
      throw new ProviderNotConfiguredError("ARCGIS_PARCEL_LAYER_URL is required for parcel lookups.");
    }
    const url = new URL(`${this.parcelLayerUrl}/query`);
    url.searchParams.set("f", "geojson");
    url.searchParams.set("where", `APN='${parcelId.replace(/'/g, "''")}'`);
    url.searchParams.set("outFields", "*");
    url.searchParams.set("returnGeometry", "true");
    url.searchParams.set("token", this.apiKey!);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`ArcGIS parcel service returned ${response.status}.`);
    const data = (await response.json()) as {
      features?: { properties: Record<string, unknown>; geometry: ParcelGeometry | null }[];
    };
    const feature = data.features?.[0];
    if (!feature) return null;
    const props = feature.properties;
    return {
      addressLine1: String(props.SITUS_ADDRESS ?? ""),
      city: String(props.SITUS_CITY ?? ""),
      state: String(props.SITUS_STATE ?? ""),
      postalCode: String(props.SITUS_ZIP ?? ""),
      parcelId,
      zoning: props.ZONING ? String(props.ZONING) : null,
      lotAreaSqft: props.LOT_AREA ? Number(props.LOT_AREA) : null,
      yearBuilt: props.YEAR_BUILT ? Number(props.YEAR_BUILT) : null,
      latitude: null,
      longitude: null,
      geometry: feature.geometry,
      source: "arcgis",
      sourceUpdatedAt: null,
      isAuthoritative: true,
    };
  }

  async health() {
    if (!this.apiKey) return { ok: false, message: "ARCGIS_API_KEY is not configured." };
    return { ok: true, message: "ArcGIS adapter configured. Verify usage limits before production calls." };
  }
}

/** Socrata open-data adapter (read-only public datasets). */
export class SocrataAdapter {
  readonly name = "socrata";
  constructor(
    private readonly domain: string | undefined = process.env.SOCRATA_DOMAIN,
    private readonly appToken: string | undefined = process.env.SOCRATA_APP_TOKEN,
  ) {}

  async query<T>(datasetId: string, params: Record<string, string> = {}): Promise<T[]> {
    if (!this.domain) {
      throw new ProviderNotConfiguredError("Socrata requires SOCRATA_DOMAIN (for example data.seattle.gov).");
    }
    const url = new URL(`https://${this.domain}/resource/${datasetId}.json`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.appToken) headers["X-App-Token"] = this.appToken;
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`Socrata returned ${response.status} for ${datasetId}.`);
    return (await response.json()) as T[];
  }

  async health() {
    if (!this.domain) return { ok: false, message: "SOCRATA_DOMAIN is not configured." };
    return { ok: true, message: `Configured for ${this.domain}. Subject to the publisher's terms of use.` };
  }
}

export interface LegacyPermitSystemAdapter {
  readonly name: string;
  readonly vendor: string;
  pullPermit(externalId: string): Promise<Record<string, unknown> | null>;
  pushPermitStatus(externalId: string, status: string, note: string): Promise<{ ok: boolean; message: string }>;
  health(): Promise<{ ok: boolean; message: string }>;
}

/**
 * Accela/OpenGov adapters are intentionally unimplemented until credentials and
 * a sandbox are available. They fail loudly rather than pretending to sync.
 */
export class UnconfiguredLegacyAdapter implements LegacyPermitSystemAdapter {
  readonly name: string;
  readonly vendor: string;
  constructor(vendor: "accela" | "opengov") {
    this.vendor = vendor;
    this.name = `${vendor}-unconfigured`;
  }

  private message() {
    return `${this.vendor === "accela" ? "Accela" : "OpenGov"} integration is not configured. Provide sandbox credentials and an authorised data-sharing agreement before enabling.`;
  }

  async pullPermit(): Promise<Record<string, unknown> | null> {
    throw new ProviderNotConfiguredError(this.message());
  }

  async pushPermitStatus(): Promise<{ ok: boolean; message: string }> {
    throw new ProviderNotConfiguredError(this.message());
  }

  async health() {
    return { ok: false, message: this.message() };
  }
}
