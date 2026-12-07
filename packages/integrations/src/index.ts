export * from "./storage";
export * from "./crypto";
export * from "./csv";
export * from "./property";
export * from "./email";

export const INTEGRATION_CATALOG = [
  {
    provider: "csv",
    name: "CSV import / export",
    kind: "file",
    description: "Bulk import permits from a spreadsheet export and export filtered records.",
    requiresCredentials: false,
    status: "available",
  },
  {
    provider: "local_storage",
    name: "Local document storage",
    kind: "storage",
    description: "Private filesystem storage with signed, expiring download URLs.",
    requiresCredentials: false,
    status: "available",
  },
  {
    provider: "s3",
    name: "S3-compatible object storage",
    kind: "storage",
    description: "SigV4-signed uploads and downloads for MinIO or any S3-compatible endpoint.",
    requiresCredentials: true,
    status: "available_unverified",
  },
  {
    provider: "socrata",
    name: "Socrata open data",
    kind: "data",
    description: "Read public permit datasets from a municipal Socrata portal.",
    requiresCredentials: true,
    status: "available_unverified",
  },
  {
    provider: "arcgis",
    name: "ArcGIS property lookup",
    kind: "gis",
    description: "Geocode addresses and retrieve parcel geometry from ArcGIS services.",
    requiresCredentials: true,
    status: "available_unverified",
  },
  {
    provider: "accela",
    name: "Accela",
    kind: "permitting",
    description: "Bi-directional permit status sync via the Accela Construct API.",
    requiresCredentials: true,
    status: "not_implemented",
  },
  {
    provider: "opengov",
    name: "OpenGov",
    kind: "permitting",
    description: "Permit and workflow sync via the OpenGov developer APIs.",
    requiresCredentials: true,
    status: "not_implemented",
  },
  {
    provider: "smtp",
    name: "Email (SMTP)",
    kind: "notification",
    description: "Outbound notifications. The console adapter is used locally; SMTP is not configured.",
    requiresCredentials: true,
    status: "not_configured",
  },
] as const;
