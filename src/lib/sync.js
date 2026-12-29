import { supabase, isSupabaseConfigured } from './supabase.js'

export const SYNC_KEYS = [
  'sayit-speaking-stats',
  'sayit-days',
  'sayit-daily-spark',
  'sayit-studio-history',
  'sayit-known-words',
  'sayit-vocab-favs',
  'sayit-vocab-study-set',
  'sayit-vocab-studied',
  'sayit-vocab-free-set',
  'sayit-vocab-user-sentences',
  'sayit-my-words',
  'sayit-known-hard-words',
  'sayit-last-video',
  'sayit-video-progress',
  'sayit-video-favs',
  'sayit-last-song',
  'sayit-music-progress',
  'sayit-music-favs',
  'sayit-expressions-favs',
  'sayit-reading-favs',
  'sayit-reading-done',
  'sayit-reading-highlights-v1',
  'sayit-last-reading',
  'sayit-reading-progress',
  'sayit-last-episode',
  'sayit-series-progress',
  'sayit-series-favs',
  'sayit-daily-goal',
  'sayit-voice-rate',
]

const SYNC_KEY_SET = new Set(SYNC_KEYS)

const UNION_ARRAY_KEYS = new Set([
  'sayit-known-words',
  'sayit-vocab-favs',
  'sayit-vocab-studied',
  'sayit-known-hard-words',
  'sayit-video-favs',
  'sayit-music-favs',
  'sayit-series-favs',
  'sayit-expressions-favs',
  'sayit-reading-favs',
  'sayit-reading-done',
])

const MAX_NUMBER_MAP_KEYS = new Set([
  'sayit-days',
  'sayit-daily-spark',
])

const MEDIA_PROGRESS_KEYS = new Set([
  'sayit-video-progress',
  'sayit-music-progress',
  'sayit-series-progress',
])

function safeParse(raw) {
  if (raw == null) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export function collectLocalProgress() {
  const data = {}
  for (const key of SYNC_KEYS) {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) {
        data[key] = safeParse(raw)
      }
    } catch {
      /* ignore */
    }
  }
  return data
}

function mergeArrayUnion(a, b) {
  const listA = Array.isArray(a) ? a : []
  const listB = Array.isArray(b) ? b : []
  return Array.from(new Set([...listA, ...listB]))
}

function mergeNumberMaps(a, b) {
  const out = { ...(a && typeof a === 'object' ? a : {}) }
  if (b && typeof b === 'object') {
    for (const [k, v] of Object.entries(b)) {
      const numB = Number(v) || 0
      const numA = Number(out[k]) || 0
      out[k] = Math.max(numA, numB)
    }
  }
  return out
}

function mergeSpeakingStats(localVal, cloudVal) {
  const a = localVal && typeof localVal === 'object' ? localVal : {}
  const b = cloudVal && typeof cloudVal === 'object' ? cloudVal : {}
  return {
    ...a,
    ...b,
    sec: Math.max(Number(a.sec) || 0, Number(b.sec) || 0),
    tries: mergeNumberMaps(a.tries, b.tries),
  }
}

function validDailyGoal(val) {
  if (val == null || Array.isArray(val) || typeof val === 'object') return null
  const n = Number(val)
  return [5, 10, 15].includes(n) ? n : null
}

function validVoiceRate(val) {
  if (val == null || Array.isArray(val) || typeof val === 'object') return null
  const n = Number(val)
  return [0.8, 0.9, 1.0].includes(n) ? n : null
}

function normalizeMediaProgEntry(entry) {
  if (typeof entry === 'number' && Number.isFinite(entry) && entry > 0) {
    return { lastIdx: entry, maxIdx: entry, practiced: [] }
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const lastIdx = typeof entry.lastIdx === 'number' && Number.isFinite(entry.lastIdx) ? entry.lastIdx : -1
  const maxIdx = typeof entry.maxIdx === 'number' && Number.isFinite(entry.maxIdx) ? entry.maxIdx : lastIdx
  const practiced = Array.isArray(entry.practiced)
    ? entry.practiced.filter((i) => typeof i === 'number' && Number.isInteger(i) && i >= 0)
    : []
  const norm = { lastIdx, maxIdx, practiced }
  if (entry.lastTime !== undefined) {
    norm.lastTime = Math.max(0, Number(entry.lastTime) || 0)
  }
  return norm
}

function mergeMediaProgressMaps(localVal, cloudVal) {
  const aMap = localVal && typeof localVal === 'object' && !Array.isArray(localVal) ? localVal : {}
  const bMap = cloudVal && typeof cloudVal === 'object' && !Array.isArray(cloudVal) ? cloudVal : {}
  const keys = new Set([...Object.keys(aMap), ...Object.keys(bMap)])
  const out = {}

  for (const id of keys) {
    const a = normalizeMediaProgEntry(aMap[id])
    const b = normalizeMediaProgEntry(bMap[id])
    if (!a && !b) continue
    if (!a) {
      out[id] = b
      continue
    }
    if (!b) {
      out[id] = a
      continue
    }
    const maxIdx = Math.max(a.maxIdx, b.maxIdx)
    const lastIdx = a.maxIdx > b.maxIdx
      ? (a.lastIdx >= 0 ? a.lastIdx : b.lastIdx)
      : (b.lastIdx >= 0 ? b.lastIdx : a.lastIdx)
    const practiced = Array.from(new Set([...a.practiced, ...b.practiced])).sort((x, y) => x - y)
    const mergedEntry = { lastIdx, maxIdx, practiced }
    if (a.lastTime !== undefined || b.lastTime !== undefined) {
      mergedEntry.lastTime = Math.max(a.lastTime || 0, b.lastTime || 0)
    }
    out[id] = mergedEntry
  }
  return out
}

function mergeReadingProgressMaps(localVal, cloudVal) {
  const aMap = localVal && typeof localVal === 'object' && !Array.isArray(localVal) ? localVal : {}
  const bMap = cloudVal && typeof cloudVal === 'object' && !Array.isArray(cloudVal) ? cloudVal : {}
  const keys = new Set([...Object.keys(aMap), ...Object.keys(bMap)])
  const out = {}
  for (const id of keys) {
    const a = aMap[id] && typeof aMap[id] === 'object' ? aMap[id] : null
    const b = bMap[id] && typeof bMap[id] === 'object' ? bMap[id] : null
    if (!a && !b) continue
    if (!a) {
      out[id] = {
        lastTime: Math.max(0, Number(b.lastTime) || 0),
        duration: Math.max(0, Number(b.duration) || 0),
        updatedAt: Number(b.updatedAt) || 0,
      }
      continue
    }
    if (!b) {
      out[id] = {
        lastTime: Math.max(0, Number(a.lastTime) || 0),
        duration: Math.max(0, Number(a.duration) || 0),
        updatedAt: Number(a.updatedAt) || 0,
      }
      continue
    }
    const aUp = Number(a.updatedAt) || 0
    const bUp = Number(b.updatedAt) || 0
    const newer = aUp >= bUp ? a : b
    out[id] = {
      lastTime: Math.max(0, Number(newer.lastTime) || Math.max(Number(a.lastTime) || 0, Number(b.lastTime) || 0)),
      duration: Math.max(0, Number(a.duration) || 0, Number(b.duration) || 0),
      updatedAt: Math.max(aUp, bUp),
    }
  }
  return out
}

function mergeReadingHighlights(localVal, cloudVal) {
  const aMap = localVal && typeof localVal === 'object' && !Array.isArray(localVal) ? localVal : {}
  const bMap = cloudVal && typeof cloudVal === 'object' && !Array.isArray(cloudVal) ? cloudVal : {}
  const keys = new Set([...Object.keys(aMap), ...Object.keys(bMap)])
  const out = {}
  for (const storyId of keys) {
    const a = aMap[storyId] && typeof aMap[storyId] === 'object' ? aMap[storyId] : {}
    const b = bMap[storyId] && typeof bMap[storyId] === 'object' ? bMap[storyId] : {}
    out[storyId] = {
      added: {
        ...(b.added && typeof b.added === 'object' ? b.added : {}),
        ...(a.added && typeof a.added === 'object' ? a.added : {}),
      },
      removed: mergeArrayUnion(a.removed, b.removed),
    }
  }
  return out
}

function mergeMyWords(localVal, cloudVal) {
  const listA = Array.isArray(localVal) ? localVal : []
  const listB = Array.isArray(cloudVal) ? cloudVal : []
  const seen = new Set()
  const merged = []
  for (const item of [...listA, ...listB]) {
    if (!item || typeof item !== 'object') continue
    const cleanEn = String(item.en || '').trim()
    if (!cleanEn) continue
    const stableId =
      String(item.id || '').trim() ||
      `${String(item.source || 'reading').toLowerCase()}:${String(item.videoId || '').toLowerCase()}:${cleanEn.toLowerCase()}`
    const dedupeKey = stableId.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    merged.push(item.id ? item : { ...item, id: stableId })
  }
  return merged
}

function mergeStudioHistory(localVal, cloudVal) {
  const listA = Array.isArray(localVal) ? localVal : []
  const listB = Array.isArray(cloudVal) ? cloudVal : []
  const seen = new Set()
  const merged = []
  for (const item of [...listB, ...listA]) {
    if (!item || typeof item !== 'object') continue
    const id = item.id || `${item.topic || ''}-${item.date || item.at || ''}`
    if (seen.has(id)) continue
    seen.add(id)
    merged.push(item)
  }
  return merged.slice(0, 40)
}

function mergeVocabUserSentences(localVal, cloudVal) {
  const aMap = localVal && typeof localVal === 'object' && !Array.isArray(localVal) ? localVal : {}
  const bMap = cloudVal && typeof cloudVal === 'object' && !Array.isArray(cloudVal) ? cloudVal : {}
  const slugs = new Set([...Object.keys(aMap), ...Object.keys(bMap)])
  const out = {}
  for (const slug of slugs) {
    const listA = Array.isArray(aMap[slug]) ? aMap[slug] : []
    const listB = Array.isArray(bMap[slug]) ? bMap[slug] : []
    const seen = new Set()
    const mergedList = []
    for (const item of [...listA, ...listB]) {
      if (!item || typeof item !== 'object') continue
      const cleanText = String(item.text || '').trim()
      if (!cleanText) continue
      const key = `${item.id || ''}:${cleanText.toLowerCase()}`
      const textOnlyKey = `txt:${cleanText.toLowerCase()}`
      if (seen.has(key) || seen.has(textOnlyKey)) continue
      seen.add(key)
      seen.add(textOnlyKey)
      mergedList.push({ id: item.id || Date.now(), text: cleanText })
    }
    if (mergedList.length > 0) {
      out[slug] = mergedList
    }
  }
  return out
}

export function mergeProgress(localData, cloudData) {
  const merged = {}
  const local = localData && typeof localData === 'object' ? localData : {}
  const cloud = cloudData && typeof cloudData === 'object' ? cloudData : {}

  for (const key of SYNC_KEYS) {
    const hasLocal = Object.prototype.hasOwnProperty.call(local, key)
    const hasCloud = Object.prototype.hasOwnProperty.call(cloud, key)
    if (!hasLocal && !hasCloud) continue

    if (key === 'sayit-daily-goal') {
      const goal = validDailyGoal(cloud[key]) ?? validDailyGoal(local[key])
      if (goal !== null) merged[key] = goal
      continue
    }
    if (key === 'sayit-voice-rate') {
      const rate = validVoiceRate(cloud[key]) ?? validVoiceRate(local[key])
      if (rate !== null) merged[key] = rate
      continue
    }
    if (MEDIA_PROGRESS_KEYS.has(key)) {
      merged[key] = mergeMediaProgressMaps(local[key], cloud[key])
      continue
    }
    if (key === 'sayit-reading-highlights-v1') {
      merged[key] = mergeReadingHighlights(local[key], cloud[key])
      continue
    }
    if (key === 'sayit-reading-progress') {
      merged[key] = mergeReadingProgressMaps(local[key], cloud[key])
      continue
    }
    if (key === 'sayit-my-words') {
      merged[key] = mergeMyWords(local[key], cloud[key])
      continue
    }

    if (!hasLocal) {
      merged[key] = cloud[key]
      continue
    }
    if (!hasCloud) {
      merged[key] = local[key]
      continue
    }

    if (UNION_ARRAY_KEYS.has(key)) {
      merged[key] = mergeArrayUnion(local[key], cloud[key])
    } else if (MAX_NUMBER_MAP_KEYS.has(key)) {
      merged[key] = mergeNumberMaps(local[key], cloud[key])
    } else if (key === 'sayit-speaking-stats') {
      merged[key] = mergeSpeakingStats(local[key], cloud[key])
    } else if (key === 'sayit-studio-history') {
      merged[key] = mergeStudioHistory(local[key], cloud[key])
    } else if (key === 'sayit-vocab-user-sentences') {
      merged[key] = mergeVocabUserSentences(local[key], cloud[key])
    } else {
      // Active decks & last-opened items: prefer non-empty cloud, else local
      const c = cloud[key]
      const emptyCloud =
        c == null || c === '' || (Array.isArray(c) && c.length === 0)
      merged[key] = emptyCloud ? local[key] : c
    }
  }
  return merged
}

let suppressPatch = false
let suppressTimer = null

export function dispatchSyncedEvent() {
  suppressPatch = true
  clearTimeout(suppressTimer)
  window.dispatchEvent(new CustomEvent('sayit:synced'))
  suppressTimer = setTimeout(() => {
    suppressPatch = false
  }, 150)
}

export function applyProgressToLocal(data) {
  if (!data || typeof data !== 'object') return
  suppressPatch = true
  try {
    for (const [key, value] of Object.entries(data)) {
      if (!SYNC_KEY_SET.has(key)) continue
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        /* ignore quota errors */
      }
    }
  } finally {
    suppressPatch = false
  }
  dispatchSyncedEvent()
}

export async function pushProgress(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return { ok: false }
  const payload = collectLocalProgress()
  const { error } = await supabase.from('user_progress').upsert(
    {
      user_id: userId,
      data: payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (error) return { ok: false, error }
  return { ok: true, at: new Date().toISOString() }
}

export async function pullAndMergeProgress(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return { ok: false }
  const { data: row, error } = await supabase
    .from('user_progress')
    .select('data, updated_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) return { ok: false, error }

  const local = collectLocalProgress()
  const cloud = row?.data || {}
  const merged = mergeProgress(local, cloud)
  applyProgressToLocal(merged)

  const pushRes = await pushProgress(userId)
  return { ok: pushRes.ok, error: pushRes.error, at: pushRes.at || row?.updated_at }
}

// One-time localStorage.setItem hook so all pages auto-sync without extra boilerplate
let activeSyncUserId = null
let debounceTimer = null
let onStatusCallback = null
let storagePatched = false

function schedulePush() {
  if (!activeSyncUserId) return
  if (onStatusCallback) onStatusCallback('syncing')
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(async () => {
    const uid = activeSyncUserId
    if (!uid) return
    const res = await pushProgress(uid)
    if (onStatusCallback) {
      onStatusCallback(res.ok ? 'synced' : 'error', res.at)
    }
  }, 600)
}

function ensureStorageHook() {
  if (storagePatched || typeof window === 'undefined') return
  storagePatched = true
  const origSetItem = Storage.prototype.setItem
  Storage.prototype.setItem = function patchedSetItem(key, value) {
    origSetItem.call(this, key, value)
    if (this === window.localStorage) {
      if (key === 'sayit-my-words') {
        window.dispatchEvent(new CustomEvent('sayit:words'))
      }
      if (!suppressPatch && SYNC_KEY_SET.has(key)) {
        schedulePush()
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && activeSyncUserId) {
      pushProgress(activeSyncUserId)
    }
  })
}

ensureStorageHook()

export function setAutoSyncUser(userId, onStatus) {
  ensureStorageHook()
  activeSyncUserId = userId || null
  onStatusCallback = onStatus || null
  if (!userId && debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
}

export function exportProgressJSON() {
  const data = {
    app: 'sayit',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: collectLocalProgress(),
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `sayit-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function importProgressJSON(text) {
  const parsed = JSON.parse(text)
  const incoming = parsed?.progress && typeof parsed.progress === 'object' ? parsed.progress : parsed
  if (!incoming || typeof incoming !== 'object') {
    throw new Error('Invalid backup file')
  }
  const merged = mergeProgress(collectLocalProgress(), incoming)
  applyProgressToLocal(merged)
  return Object.keys(merged).length
}
