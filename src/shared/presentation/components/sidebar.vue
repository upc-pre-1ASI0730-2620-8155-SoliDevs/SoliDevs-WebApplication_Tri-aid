<script setup>
import { computed } from 'vue'
import logo from '../../../assets/tri-aid-logo.png'
import { session } from '../../application/demo-session.js'
import { unreadCount } from '../../../incidents/application/incident-store.js'
import { t } from '../../application/i18n.js'
import { iamStore } from '../../../iam/application/iam-store.js'

async function signOut() {
  await iamStore.signOut()
  location.href = '/login'
}

// Navigation items. 'Users' and 'Subscription' are admin-only (RBAC).
const allItems = [
  { key: 'nav.panel', icon: 'pi pi-home', to: '/panel' },
  { key: 'nav.patients', icon: 'pi pi-users', to: '/patient-registration' },
  { key: 'nav.incidents', icon: 'pi pi-bell', to: '/incidents', incidents: true },
  { key: 'nav.reports', icon: 'pi pi-file', to: '/reports' },
  { key: 'nav.devices', icon: 'pi pi-desktop', to: '/vital-signs-capture/devices' },
  { key: 'nav.profile', icon: 'pi pi-user', to: '/profile' },
  { key: 'nav.users', icon: 'pi pi-user-plus', to: '/users', adminOnly: true },
  { key: 'nav.subscription', icon: 'pi pi-shield', to: '/subscriptions', adminOnly: true }
]
const items = computed(() => allItems.filter(it => !it.adminOnly || iamStore.isAdmin))
</script>

<template>
  <aside class="sb">
    <header class="sb__brand">
      <img :src="logo" alt="Tri-Aid" />
      <div><strong>Tri-Aid</strong><small>{{ t('brand.sub') }}<span v-if="session.shift"> · {{ t('shift.' + session.shift, session.shift) }}</span></small></div>
    </header>

    <nav class="sb__nav">
      <router-link v-for="it in items" :key="it.key" :to="it.to" class="sb__link">
        <i :class="it.icon"></i><span>{{ t(it.key) }}</span>
        <span v-if="it.incidents && unreadCount" class="sb__badge">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
      </router-link>
    </nav>

    <footer v-if="session.name" class="sb__foot">
        <router-link to="/profile" class="sb__user" :title="t('nav.profile')">
          <span class="sb__av">{{ session.initials }}</span>
          <div><b>{{ session.name }}</b><small>{{ t('role.' + session.unit, session.unit) }}</small></div>
        </router-link>
        <a href="/login" class="sb__out" @click.prevent="signOut"><i class="pi pi-sign-out"></i><span>{{ t('nav.signOut') }}</span></a>
    </footer>
  </aside>
</template>

<style>
.sb{width:248px;flex:none;height:100vh;display:flex;flex-direction:column;background:var(--ta-ink);color:#d9e8df;padding:20px 12px 14px;box-sizing:border-box;font-family:var(--ta-font);letter-spacing:0;line-height:1.4;text-align:left}
.sb__brand{display:flex;align-items:flex-start;gap:10px;padding:0 8px 22px}
.sb__brand img{width:24px;height:24px;border-radius:6px;flex:none}
.sb__brand strong{display:block;font-size:14px;font-weight:600;line-height:24px;color:#fff}
.sb__brand small{display:block;font-family:var(--ta-mono);font-size:8px;letter-spacing:.1em;color:#7fa392;line-height:1.3}
.sb__nav{display:grid;gap:2px;align-content:start;flex:1}
.sb__link{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:8px;color:#a9c2b4;text-decoration:none;font-size:13px;transition:background .2s,color .2s}
.sb__link i{font-size:14px;width:16px;text-align:center}
.sb__link:hover{background:rgba(255,255,255,.05);color:#fff}
.sb__link.router-link-active{background:#12382a;color:var(--ta-accent)}
.sb__badge{margin-left:auto;background:var(--ta-danger);color:#fff;font-size:10px;font-weight:600;min-width:18px;height:18px;padding:0 5px;border-radius:999px;display:grid;place-items:center;box-sizing:border-box}
/* Pinned below the menu; its bottom padding clears the system and browser bars on phones. */
.sb__foot{flex:none;margin-top:auto;border-top:1px solid rgba(255,255,255,.08);padding:14px 0 calc(14px + env(safe-area-inset-bottom, 0px) + 18px);display:grid;gap:10px}
@media(max-width:760px){.sb__nav{flex:1;min-height:0;overflow-y:auto}.sb__foot{padding-bottom:calc(14px + env(safe-area-inset-bottom, 0px) + 44px)}}
.sb__user{display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;text-decoration:none;color:inherit;transition:background .2s}
.sb__user:hover{background:rgba(255,255,255,.06)}
.sb__av{width:26px;height:26px;border-radius:7px;background:#12382a;color:var(--ta-accent);display:grid;place-items:center;font-size:9px;font-weight:600;flex:none}
.sb__user b{display:block;font-size:12px;font-weight:600;color:#fff}
.sb__user small{display:block;font-size:10.5px;color:#7fa392}
.sb__out{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:8px;color:#f2997b;text-decoration:none;font-size:12.5px;transition:background .2s}
.sb__out:hover{background:rgba(255,255,255,.05)}

/* Tablet/mobile: sliding drawer (opened from the topbar hamburger) */
@media(max-width:900px){
  /* Phones: only the menu scrolls; the account block and sign-out stay pinned above the system and browser bars. */
  .sb{position:fixed;top:0;left:0;bottom:0;z-index:60;width:262px;overflow:hidden;padding:22px 14px 0;transform:translateX(-105%);transition:transform .32s cubic-bezier(.2,.8,.2,1);box-shadow:0 0 40px rgba(6,20,14,.35);visibility:hidden}
  .sb.sb--open{transform:translateX(0);visibility:visible}
  .sb__link{padding:12px 14px;border-radius:10px}
}
.sb-backdrop{position:fixed;inset:0;z-index:55;background:rgba(6,20,14,.5);backdrop-filter:blur(2px);opacity:0;pointer-events:none;transition:opacity .3s}
.sb-backdrop.show{opacity:1;pointer-events:auto}
</style>