import './assets/research.css'
import type { ResearchState } from '@shared/api'

/** Toolbar of the research window: history, address bar, "Übernehmen". Plain DOM, no React. */
const api = window.api
const back = document.getElementById('back') as HTMLButtonElement
const forward = document.getElementById('forward') as HTMLButtonElement
const url = document.getElementById('url') as HTMLInputElement
const take = document.getElementById('take') as HTMLButtonElement
const status = document.getElementById('status') as HTMLDivElement

back.onclick = () => api.researchBack()
forward.onclick = () => api.researchForward()
take.onclick = () => api.researchTake()
url.onkeydown = (event) => {
  if (event.key === 'Enter') {
    api.researchNavigate(url.value.trim())
    url.blur()
  }
}
url.onfocus = () => url.select()

api.onResearchChanged((state: ResearchState | null) => {
  if (!state) return
  if (document.activeElement !== url) url.value = state.url
  back.disabled = !state.canGoBack
  forward.disabled = !state.canGoForward
  take.disabled = state.busy
  take.textContent = state.busy ? 'KI liest …' : 'Übernehmen'
  status.textContent = state.busy
    ? 'KI liest die Seite …'
    : state.error
      ? `Fehler: ${state.error}`
      : (state.message ?? '')
  status.title = status.textContent
  status.classList.toggle('error', Boolean(state.error))
  status.classList.toggle('ok', Boolean(state.message) && !state.error)
})
