import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowRight, Globe2, LockKeyhole, Radar, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'
import { clearScan, dismissScanError, startScan } from '../services/scanSession'
import { useScanSession } from '../hooks/useScanSession'
import type { ScanResult } from '../types/scan'
import { ScanResultView } from '../components/scanner/ScanResultView'

function validateUrl(input: string): string | null {
  try { const url = new URL(input.trim()); return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname ? url.href : null } catch { return null }
}
export function Scanner() {
  const location = useLocation()
  const saved = (location.state as { scan?: ScanResult } | null)?.scan
  // The scan lives in scanSession, not in this page: opening another page no longer cancels or forgets it.
  const scan = useScanSession()
  const loading = scan.status === 'running'
  const [historicalScan, setHistoricalScan] = useState<ScanResult | null>(saved ?? null)
  // Opened from History or Dashboard: the box shows that scan's URL, not the URL of the last live scan.
  const [url, setUrl] = useState(saved ? saved.url : scan.status === 'idle' ? '' : scan.url)
  const [inputError, setInputError] = useState('')
  const historical = Boolean(historicalScan)
  const result = historicalScan ?? scan.result
  const busy = loading && !historical            // the live scan is the one on screen and still running
  const error = historical ? inputError : inputError || (scan.status === 'error' ? scan.error : '')
  const progress = scan.progress || 'Connecting to backend'
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setInputError('')
    const normalized = validateUrl(url)
    if (!normalized) { setInputError('Enter a valid URL starting with https:// or http://.'); return }
    setHistoricalScan(null)
    if (!startScan(normalized)) setInputError('A scan is already running. Wait for it to finish.')
  }
  // "Scan Again" scans the URL of the result on screen again. While another scan runs, a saved result only steps aside.
  function reset() {
    setHistoricalScan(null); setInputError('')
    if (loading) { setUrl(scan.url); return }
    const target = validateUrl(result?.url ?? url)
    if (!target) { setUrl(''); clearScan(); return }
    setUrl(target)
    if (!startScan(target)) setInputError('A scan is already running. Wait for it to finish.')
  }
  return <div className="scanner-page">
    <div className="scanner-heading"><span className="eyebrow"><span className="eyebrow-line" /> AI-POWERED THREAT ANALYSIS</span><h1>Is This Website <em>Safe?</em></h1><p>Submit a URL to automatically collect HTML and a website screenshot, then analyze them with the connected model.</p></div>
    <section className="scan-box" aria-label="Website scanner"><div className="scan-box-top"><div className="scan-box-icon"><Radar size={23} /></div><div><strong>Website URL Scanner</strong><span>Automatically crawl HTML and capture a screenshot</span></div><span className="scan-box-tag"><Sparkles size={13} /> AI ANALYSIS</span></div><form onSubmit={submit} noValidate><label htmlFor="scan-url">Website URL</label><div className="scan-input-wrap"><Globe2 size={21} /><input id="scan-url" type="url" inputMode="url" autoComplete="url" placeholder="https://example.com" value={url} onChange={(event) => { setUrl(event.target.value); setInputError(''); dismissScanError() }} aria-invalid={Boolean(error)} aria-describedby={error ? 'scan-error' : 'scan-hint'} disabled={loading} /><button className="button primary" type="submit" disabled={loading}>{loading ? 'Analyzing…' : 'Scan Website'}{!loading && <ArrowRight size={17} />}</button></div><div className="input-meta"><span id="scan-hint"><LockKeyhole size={14} /> URL sent only to your configured backend</span><span>HTTP & HTTPS supported</span></div>{error && <p id="scan-error" className="form-error" role="alert">{error}</p>}</form></section>
    {loading && !result && <div className="scan-loading" role="status"><div className="scan-orbit"><Radar size={30} /></div><h2>{progress}</h2><p>Waiting for the U-PIG scan job to collect HTML and a screenshot, then run inference. Website capture and optional brand lookup may take up to six minutes.</p><div className="loading-bars"><i /><i /><i /></div></div>}
    {result && <div className="scan-output"><div className="output-head"><div><span className="eyebrow">{busy ? 'MODEL RESULT · BRAND LOOKUP PENDING' : 'ANALYSIS COMPLETE'}</span><h2>Scan result</h2></div><button className="button secondary" disabled={busy} onClick={reset}><RotateCcw size={16} />{historical && loading ? 'Back to current scan' : 'Scan Again'}</button></div>{busy && <p className="notice" role="status">{progress}</p>}<ScanResultView result={result} historical={historical} brandPending={busy} /></div>}
    {!result && !loading && <div className="scanner-benefits"><div><ShieldCheck size={20} /><span>Model-backed verdict</span></div><div><Globe2 size={20} /><span>Automatic HTML & screenshot</span></div><div><Radar size={20} /><span>Multimodal analysis</span></div></div>}
  </div>
}
