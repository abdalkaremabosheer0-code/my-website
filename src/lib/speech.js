function pickVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang))
  const prefs = ['Natural', 'Aria', 'Jenny', 'Guy', 'Google US English', 'Samantha', 'Zira', 'David']
  for (const p of prefs) {
    const v = voices.find((x) => x.name.includes(p))
    if (v) return v
  }
  return voices[0] || null
}

export function speakWord(text, rate) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return
  let savedRate = 0.9
  try {
    const r = Number(localStorage.getItem('sayit-voice-rate'))
    if (r >= 0.5 && r <= 1.5) savedRate = r
  } catch {
    /* ignore */
  }
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = rate ?? savedRate
  const v = pickVoice()
  if (v) u.voice = v
  window.speechSynthesis.speak(u)
}
