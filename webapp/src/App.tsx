import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import { StateProvider } from './state'
import { UpdateProvider } from './update'
import Layout from './components/Layout'
import RouteError from './RouteError'
import { Loading } from './components/ui'
import { marketLoader, marketsLoader } from './loaders'

// Suspense fallback for lazily-loaded route chunks.
const withSuspense = (node: ReactNode) => (
  <Suspense fallback={<Loading />}>{node}</Suspense>
)

const router = createBrowserRouter([
  {
    path: '/',
    element: withSuspense(<Layout />),
    errorElement: <RouteError />,
    children: [
      {
        index: true,
        lazy: async () => {
          const m = await import('./pages/Dashboard')
          return { Component: m.default }
        },
      },
      {
        path: 'best',
        lazy: async () => {
          const m = await import('./pages/BestTrades')
          return { Component: m.default }
        },
      },
      {
        path: 'autopilot',
        lazy: async () => {
          const m = await import('./pages/Autopilot')
          return { Component: m.default }
        },
      },
      {
        path: 'copy',
        lazy: async () => {
          const m = await import('./pages/Proposals')
          return { Component: m.default }
        },
      },
      {
        path: 'markets',
        lazy: async () => {
          const m = await import('./pages/Markets')
          return { Component: m.default, loader: marketsLoader }
        },
      },
      {
        path: 'market/:id',
        lazy: async () => {
          const m = await import('./pages/MarketDetail')
          return { Component: m.default, loader: marketLoader }
        },
      },
      {
        path: 'learn',
        lazy: async () => {
          const m = await import('./pages/Learn')
          return { Component: m.default }
        },
      },
      {
        path: 'settings',
        lazy: async () => {
          const m = await import('./pages/Settings')
          return { Component: m.default }
        },
      },
    ],
  },
])

export default function App() {
  return (
    <ToastProvider>
      <StateProvider>
        <UpdateProvider>
          <RouterProvider router={router} />
        </UpdateProvider>
      </StateProvider>
    </ToastProvider>
  )
}
