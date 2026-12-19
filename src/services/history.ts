import type { ScanResult } from '../types/scan'
import type { ModelXai, XaiState } from '../utils/xai'
import { BRAND_STATUS_LABELS, type BkbCheck, type BrandAnalysis } from '../utils/brand'
import { adaptExplanation, type UserExplanation } from './explanation'
import { brandLogoUrl } from './bkb'
const KEY = 'phishguard.scan-history.v1'
const EVENT = 'phishguard:history-changed'
const LIMIT = 100
function safeStoredUrl(value: string): string {
  try { const url = new URL(value); return `${url.origin}${url.pathname}` } catch { return value.split(/[?#]/)[0] }
}
// Saved results come back from localStorage: keep the XAI only if its lists are intact.
function storedXai(value: unknown): XaiState | undefined {
  const state = value as { status?: unknown; reason?: unknown; xai?: Partial<ModelXai> } | undefined
  if (state?.status === 'UNAVAILABLE') return { status: 'UNAVAILABLE', reason: typeof state.reason === 'string' ? state.reason : undefined }
  const xai = state?.status === 'OK' ? state.xai : undefined
  const lists = ['nodes', 'relations', 'topFeatures', 'textRegions', 'signs'] as const
  if (!xai || !lists.every((key) => Array.isArray(xai[key])) || !xai.gradcam || !Array.isArray(xai.gradcam.phishing) || !Array.isArray(xai.gradcam.benign)) return undefined
  return { status: 'OK', xai: xai as ModelXai }
}
const text = (value: unknown, limit: number): string | undefined => typeof value === 'string' && value ? value.slice(0, limit) : undefined
const texts = (value: unknown, count: number): string[] => Array.isArray(value) ? value.slice(0, count).flatMap((item) => text(item, 300) ?? []) : []
const flag = (value: unknown): boolean | undefined => typeof value === 'boolean' ? value : undefined
function httpLink(value: unknown): string | undefined {
  try { const url = new URL(text(value, 2048) ?? ''); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined } catch { return undefined }
}
// The brand lookup is kept with the saved scan (name, domains, BKB check), so opening it from History does not need
// a new scan. Logo images are not kept (they are large and browser storage is small): a brand that is in the BKB shows
// its BKB logo, read from the backend by brand ID.
function storedBrand(value: unknown): BrandAnalysis | undefined {
  const brand = value as Partial<BrandAnalysis> | undefined
  if (!brand || typeof brand !== 'object' || typeof brand.status !== 'string' || !(brand.status in BRAND_STATUS_LABELS)) return undefined
  const check = brand.bkb as Partial<BkbCheck> | undefined
  const bkb: BkbCheck | undefined = check && (check.status === 'IN_BKB' || check.status === 'NOT_IN_BKB' || check.status === 'UNKNOWN') ? {
    status: check.status, brandId: text(check.brandId, 64), brandName: text(check.brandName, 200),
    matchedBy: check.matchedBy === 'chatgpt' || check.matchedBy === 'domain' || check.matchedBy === 'name' ? check.matchedBy : undefined,
    domainInBkb: flag(check.domainInBkb), proposalId: text(check.proposalId, 40),
  } : undefined
  return {
    status: brand.status, brandName: text(brand.brandName, 200), registeredDomain: text(brand.registeredDomain, 253),
    aliases: texts(brand.aliases, 30), logos: bkb?.brandId ? [{ url: brandLogoUrl(bkb.brandId), verified: false }] : [], organization: text(brand.organization, 300), description: text(brand.description, 2000),
    confidence: text(brand.confidence, 20), reasoning: text(brand.reasoning, 2000), officialDomains: texts(brand.officialDomains, 30),
    domainInOfficialList: flag(brand.domainInOfficialList), isOfficialSite: flag(brand.isOfficialSite),
    sources: (Array.isArray(brand.sources) ? brand.sources.slice(0, 20) : []).flatMap((item) => httpLink(item) ?? []), bkb,
  }
}
function valid(item: unknown): item is ScanResult {
  if (!item || typeof item !== 'object') return false
  const row = item as Partial<ScanResult>
  return typeof row.id === 'string' && typeof row.url === 'string' && typeof row.scannedAt === 'string' && (row.prediction === 'PHISHING' || row.prediction === 'BENIGN')
}
export function readHistory(): ScanResult[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(data) ? data.filter(valid).map((item) => ({
      ...item,
      domain: typeof item.domain === 'string' ? item.domain : safeStoredUrl(item.url),
      modelName: typeof item.modelName === 'string' ? item.modelName : 'Backend model',
      inferenceMode: typeof item.inferenceMode === 'string' ? item.inferenceMode : 'Unknown',
      modes: Array.isArray(item.modes) ? item.modes : [],
      screenshotUrl: undefined,
      xai: storedXai(item.xai),
      brandAnalysis: storedBrand(item.brandAnalysis),
      // Older versions saved an `explanation` (previous XAI format) and knowledge-base (RAG) `reasoning`: dropped.
      explanation: undefined, reasoning: undefined,
      // The backend keeps a scan's explanation for an hour: the fetched one is saved here instead of its URL.
      explanationUrl: undefined, userExplanation: adaptExplanation(item.userExplanation),
    })) : []
  } catch { return [] }
}
function write(items: ScanResult[]) { try { localStorage.setItem(KEY, JSON.stringify(items)); window.dispatchEvent(new Event(EVENT)) } catch { /* storage disabled or full */ } }
export function addScan(result: ScanResult) {
  const stored: ScanResult = { ...result, url: safeStoredUrl(result.url), screenshotUrl: undefined, brandAnalysis: storedBrand(result.brandAnalysis) }
  write([stored, ...readHistory()].slice(0, LIMIT))
}
/** Keeps the fetched explanation with its scan, so History can show it after the backend dropped it. */
export function saveExplanation(id: string, explanation: UserExplanation): boolean {
  const items = readHistory()
  if (!items.some((scan) => scan.id === id)) return false          // the scan itself is not saved yet: try again later
  write(items.map((scan) => scan.id === id ? { ...scan, userExplanation: explanation } : scan))
  return true
}
export function clearHistory() { write([]) }
export function deleteScan(id: string) { write(readHistory().filter((scan) => scan.id !== id)) }
export function subscribeHistory(callback: () => void) {
  window.addEventListener(EVENT, callback); window.addEventListener('storage', callback)
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener('storage', callback) }
}
