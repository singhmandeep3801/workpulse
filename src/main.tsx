import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { installMonitoring } from './lib/monitoring'

installMonitoring()
import './index.css'
import './styles/theme-bridge.css'
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
