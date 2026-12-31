import { StyleProvider } from '@ant-design/cssinjs'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { useSettingsStore } from './stores/settingsStore'
import { message } from './components/Message/MessageProvider'
import './styles/index.css'
;(globalThis as any).$message = message

// A direct preview link can open the notes without loading the 3D scene.
const url = new URL(window.location.href)
if (url.searchParams.get('presentation') === 'classic') {
  useSettingsStore.getState().setPresentation('classic')
  url.searchParams.delete('presentation')
  window.history.replaceState(window.history.state, '', url)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StyleProvider layer>
      <App />
    </StyleProvider>
  </React.StrictMode>,
)
