import axios from 'axios'

const API = import.meta.env.VITE_API_URL

// Session-level cache — fetch curriculum once per page load
let _curriculumCache = {}

export async function fetchDomains() {
  const res = await axios.get(`${API}/curriculum/`)
  return res.data
}

export async function fetchCurriculum(domain) {
  if (_curriculumCache[domain]) return _curriculumCache[domain]
  const res = await axios.get(`${API}/curriculum/${domain}`)
  _curriculumCache[domain] = res.data
  return res.data
}

/**
 * Returns all topics in a chapter as a flat array.
 * Handles both flat chapters and subchaptered chapters.
 */
export function getChapterTopics(chapter) {
  if (chapter.subchapters && chapter.subchapters.length > 0) {
    return chapter.subchapters.flatMap(sub => sub.topics)
  }
  return chapter.topics || []
}
