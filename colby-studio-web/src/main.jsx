import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// After a deploy, an old cached page asks for page chunks that were deleted, and React shows a white screen.
// Reload to get the new build. The 10s guard stops a reload loop if the reload doesn't fix it.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('chunkReloadAt'));
  if (Date.now() - last < 10000) return;
  sessionStorage.setItem('chunkReloadAt', Date.now());
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
