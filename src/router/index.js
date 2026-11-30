import { createRouter, createWebHistory } from 'vue-router'
import routes, { installGuard } from './routes.js'

const router = createRouter({
  history: createWebHistory(),
  routes
})

// Access control: session (IAM) + subscription state (Subscription).
installGuard(router)

// After a deploy the hashed chunks of a tab opened earlier no longer exist: the
// server answers with index.html and the dynamic import fails. Reload once so
// the tab picks up the new build instead of breaking every lazy view.
let reloadedForChunk = false
router.onError((error) => {
  const stale = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(String(error?.message ?? error))
  if (stale && !reloadedForChunk) {
    reloadedForChunk = true
    window.location.reload()
  }
})

export default router
