import './assets/research.css'
import type { ResearchState } from '@shared/api'
import { TEXTS } from './texts'

/**
 * Toolbar of the research window: history, address bar, "Übernehmen". Plain DOM, no React. In
 * the language of the offer it was opened for, which the main process puts into the address.
 */
const lang = new URLSearchParams(location.search).get('lang') === 'nb' ? 'nb' : 'de'
const t = TEXTS[lang].research
const api = window.api
const back = document.getElementById('back') as HTMLButtonElement
const forward = document.getElementById('forward') as HTMLButtonElement
const url = document.getElementById('url') as HTMLInputElement
const take = document.getElementById('take') as HTMLButtonElement
const status = document.getElementById('status') as HTMLDivElement

document.documentElement.lang = lang
document.title = t.windowTitle
back.title = t.back
forward.title = t.forward
url.placeholder = t.address
take.title = t.takeTitle
take.textContent = t.take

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
  take.textContent = state.busy ? t.reading : t.take
  // the only message is the one after "Übernehmen" worked; said here in the toolbar's language
  status.textContent = state.busy
    ? t.readingPage
    : state.error
      ? t.error(state.error)
      : state.message
        ? t.done
        : ''
  status.title = status.textContent
  status.classList.toggle('error', Boolean(state.error))
  status.classList.toggle('ok', Boolean(state.message) && !state.error)
})
