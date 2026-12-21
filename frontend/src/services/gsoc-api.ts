import {
  GSOC_IMPORT_YEARS,
  mergeGsocYearPayloads,
  type GsocYearPayload,
  type ImportedGsocOrganization,
} from "@/lib/gsoc-import"

async function fetchYearPayload(year: number): Promise<GsocYearPayload> {
  const response = await fetch(`/gsoc-api/${year}.json`)
  if (!response.ok) {
    throw new Error(`Unable to fetch GSoC organisations for ${year}.`)
  }
  return (await response.json()) as GsocYearPayload
}

export async function fetchGsocOrganizationsForImport(): Promise<ImportedGsocOrganization[]> {
  const payloads = await Promise.all(
    GSOC_IMPORT_YEARS.map(async (year) => ({
      year,
      payload: await fetchYearPayload(year),
    })),
  )
  return mergeGsocYearPayloads(payloads)
}
