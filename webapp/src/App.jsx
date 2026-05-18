import { Routes, Route } from 'react-router-dom'
import { ToastProvider } from './components/Toast.jsx'
import Layout from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import BestTrades from './pages/BestTrades.jsx'
import Autopilot from './pages/Autopilot.jsx'
import Proposals from './pages/Proposals.jsx'
import Markets from './pages/Markets.jsx'
import MarketDetail from './pages/MarketDetail.jsx'
import Learn from './pages/Learn.jsx'
import Settings from './pages/Settings.jsx'

export default function App() {
  return (
    <ToastProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/best" element={<BestTrades />} />
          <Route path="/autopilot" element={<Autopilot />} />
          <Route path="/copy" element={<Proposals />} />
          <Route path="/markets" element={<Markets />} />
          <Route path="/market/:id" element={<MarketDetail />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </Layout>
    </ToastProvider>
  )
}
