<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store, findEpisode, ageOf, fmtTime, fmtDateTime, saveEpisode } from '../../application/patient-store.js'
import { docLabel } from '../../application/document-types.js'
import { t, sexLabel } from '../../../shared/application/i18n.js'
import { levelByCode } from '../../../shared/domain/shared-kernel/triage-level.js'
import { TriageApi } from '../../../triage-classification/infrastructure/triage-api.js'
import { TriageClassificationService } from '../../../triage-classification/infrastructure/triage-classification.service.js'
import { SpecialtyAssignmentApi } from '../../../specialty-assignment/infrastructure/specialty-assignment-api.js'
import { PatientRegistrationApi } from '../../infrastructure/patient-registration-api.js'
import { notify } from '../../../shared/application/toast-store.js'
import VitalsPanel from '../../../vital-signs-capture/presentation/components/vitals-panel.vue'

const route = useRoute()
const router = useRouter()
const id = route.params.episode
const ep = computed(() => findEpisode(id))
if (!ep.value) router.replace('/patient-registration')

const p = computed(() => ep.value.patient)

// Portal access: the API only returns the plain code on creation and on regeneration.
const regenerating = ref(false)
const patientApi = new PatientRegistrationApi()
async function regeneratePortalCode() {
  if (regenerating.value || !p.value?.id) return
  regenerating.value = true
  try {
    const r = await patientApi.enablePortal(p.value.id, { email: p.value.email || null })
    p.value.portalPassword = r.data?.accessCode || null
    p.value.portalEnabled = true
    notify({ type: 'success', title: t('pf.portal.title'), detail: t('pf.portal.regenerated') })
  } catch (e) {
    notify({ type: 'error', title: t('rg.e.save'), detail: e.response?.data?.message })
  } finally {
    regenerating.value = false
  }
}
const initials = computed(() => ((p.value.names[0] || '') + (p.value.surnames[0] || '')).toUpperCase())
const fullName = computed(() => `${p.value.surnames}, ${p.value.names}`)
const meta = computed(() => [
  docLabel(p.value),
  `${ageOf(p.value.birth)} ${t('yrs')}`,
  t('pf.arrival', { time: fmtTime(ep.value.arrival) }),
  ep.value.id
].join(' · '))

const dmy = s2 => s2.split('-').reverse().join('/')
const rows = computed(() => [
  [t('pf.r.document'), docLabel(p.value)],
  [t('rg.birth'), dmy(p.value.birth)],
  [t('rg.names'), p.value.names],
  [t('rg.surnames'), p.value.surnames],
  [t('rg.sex'), sexLabel(p.value.sex)],
  [t('pf.r.phone'), p.value.phone],
  [t('pf.r.address'), p.value.address]
])
const visits = computed(() => store.episodes.filter(e => e.key === ep.value.key).slice().reverse())
// What happened on each visit: triage level, referral and outcome, resolved from the
// classifications and referrals already loaded for the flow state.
const visitFacts = ref(new Map())
async function loadVisitFacts() {
  const list = visits.value
  if (!list.length) return
  try {
    const [rc, rr] = await Promise.all([new TriageApi().getClassifications(), new SpecialtyAssignmentApi().getReferrals()])
    const cls = new Map((rc.data || []).map(c => [String(c.episodeId), c]))
    const refs = new Map((rr.data || []).map(r => [String(r.episodeId), r]))
    const facts = new Map()
    for (const v of list) {
      const c = cls.get(String(v.id)); const l = c?.level ? levelByCode(String(c.level).split('_')[0]) : null
      const r = refs.get(String(v.id))
      facts.set(String(v.id), {
        level: l ? { code: l.code, name: t('triage.level.' + l.code + '.name'), color: l.color } : null,
        specialty: r?.specialty || null,
        outcome: v.state === 'Attended' || String(v.state).toLowerCase() === 'attended' ? 'attended' : r ? 'referred' : (c ? 'classified' : 'waiting')
      })
    }
    visitFacts.value = facts
  } catch (e) { console.error(e) }
}
watch(visits, loadVisitFacts, { immediate: true })
const outcomeLabel = o => ({ attended: t('pf.hist.outcomeAttended'), referred: t('pf.hist.outcomeReferred'), classified: t('pf.hist.outcomeClassified'), waiting: t('pf.hist.outcomeWaiting') })[o] || ''

/* ---------- Tabs ---------- */
// A freshly registered patient arrives with its one-time portal code: open the
// data tab so admission sees it right away instead of the vitals panel.
const tab = ref(p.value?.portalPassword ? 'data' : 'vitals')
const tabsDef = computed(() => [
  { id: 'vitals', label: t('pf.tab.vitals') },
  { id: 'data', label: t('pf.tab.data') },
  { id: 'history', label: t('pf.tab.history') }
])

/* ---------- Estado del flujo: clasificacion + derivacion ---------- */
const classified = ref(null)
const flowLoaded = ref(false)
const classifiedConfirmed = ref(false)
const referred = ref(false)

async function loadFlowState() {
  if (!ep.value) return
  try {
    // The API answers with a single record (or a list on the legacy contract); the service accepts both.
    const c = await new TriageClassificationService().findByEpisode(ep.value.id)
    if (c?.level) {
      const l = levelByCode(c.level.split('_')[0])
      classified.value = l ? { code: l.code, name: t('triage.level.' + l.code + '.name'), color: l.color } : null
      classifiedConfirmed.value = c.isConfirmed
    } else { classified.value = null; classifiedConfirmed.value = false }
    const rr = await new SpecialtyAssignmentApi().getReferralsByEpisode(ep.value.id)
    referred.value = (rr.data || []).length > 0
  } catch (e) { console.error(e) } finally { flowLoaded.value = true }
}

onMounted(() => loadFlowState())

/* ---------- Siguiente paso al confirmar lecturas ---------- */
function onVitalsConfirmed() {
  router.push(`/triage-classification/${id}`)
}
</script>

<template>
  <div v-if="ep" class="ta-page fi">
    <section class="ta-card fi-head fi-in" style="--d:0">
      <span class="fi-av">{{ initials }}</span>
      <div>
        <div class="fi-name">{{ fullName }}</div>
        <div class="fi-meta">{{ meta }}</div>
      </div>
      <span v-if="!flowLoaded" class="ta-skel" aria-hidden="true"></span>
      <span v-else class="fi-pill" :class="{ done: classified }" :style="classified ? { borderColor: classified.color, color: classified.color, background: classified.color + '1A' } : {}">
        <template v-if="classified">{{ classified.code }} · {{ classified.name }}</template>
        <template v-else>{{ t('pf.unclassified') }}</template>
      </span>
    </section>

    <nav class="fi-tabs fi-in" style="--d:1">
      <button v-for="tb in tabsDef" :key="tb.id" :class="{ on: tab === tb.id }" @click="tab = tb.id">{{ tb.label }}</button>
    </nav>

    <Transition name="fade" mode="out-in">
      <div v-if="tab === 'vitals'" key="v" class="fi-stack">
        <VitalsPanel :episode="ep" @confirmed="onVitalsConfirmed" />
      </div>

      <section v-else-if="tab === 'data'" key="d" class="ta-card">
        <h3 class="ta-h">{{ t('pf.tab.data') }}</h3>
        <p class="ta-sub">{{ t('pf.data.sub') }}</p>
        <dl class="fi-dl">
          <div v-for="r in rows" :key="r[0]"><dt>{{ r[0] }}</dt><dd>{{ r[1] }}</dd></div>
        </dl>
        <div v-if="!p.sinDni && p.portalEnabled" class="pf-portal">
          <h4 class="ta-h">{{ t('pf.portal.title') }}</h4>
          <p class="ta-sub">{{ p.portalPassword ? t('pf.portal.sub') : t('pf.portal.subActive') }}</p>
          <dl class="fi-dl">
            <div><dt>DNI</dt><dd>{{ p.dni }}</dd></div>
            <div><dt>{{ t('rg.email') }}</dt><dd>{{ p.email || '—' }}</dd></div>
            <div v-if="p.portalPassword"><dt>{{ t('pf.portal.pass') }}</dt><dd class="pf-portal__pass">{{ p.portalPassword }}</dd></div>
          </dl>
          <p class="pf-portal__note">{{ p.portalPassword ? t('pf.portal.note') : t('pf.portal.noteActive') }}</p>
          <button class="ta-btn ta-btn--ghost ta-btn--sm" type="button" :disabled="regenerating || !p.portalEnabled" @click="regeneratePortalCode">
            <i class="pi pi-refresh"></i> {{ t('pf.portal.regenerate') }}
          </button>
        </div>
      </section>

      <section v-else key="h" class="ta-card">
        <h3 class="ta-h">{{ t('pf.tab.history') }}</h3>
        <p class="ta-sub">{{ t('pf.hist.sub') }}</p>
        <p v-if="visits.length <= 1" class="fi-visits-empty">{{ t('pf.hist.firstVisit') }}</p>
        <ul class="fi-visits">
          <li v-for="v in visits" :key="v.id" :class="{ current: String(v.id) === String(ep.id) }">
            <div class="fi-visit__head">
              <b>EP-{{ String(v.id).padStart(4, '0') }}</b>
              <span>{{ t('pf.hist.arrival', { dt: fmtDateTime(v.arrival) }) }}</span>
              <span v-if="String(v.id) === String(ep.id)" class="fi-visit__now">{{ t('pf.hist.current') }}</span>
            </div>
            <div class="fi-visit__facts">
              <span v-if="visitFacts.get(String(v.id))?.level" class="fi-visit__level" :style="{ color: visitFacts.get(String(v.id)).level.color }">{{ visitFacts.get(String(v.id)).level.code }} · {{ visitFacts.get(String(v.id)).level.name }}</span>
              <span v-else class="fi-visit__muted">{{ t('pf.hist.noLevel') }}</span>
              <span v-if="visitFacts.get(String(v.id))?.specialty">→ {{ visitFacts.get(String(v.id)).specialty }}</span>
              <span class="fi-visit__outcome" :class="'is-' + (visitFacts.get(String(v.id))?.outcome || 'waiting')">{{ outcomeLabel(visitFacts.get(String(v.id))?.outcome) }}</span>
            </div>
          </li>
        </ul>
      </section>
    </Transition>
  </div>
</template>

<style>
.fi-in{animation:ta-rise .35s calc(var(--d,0)*.05s) both}
.fi-stack{display:grid;gap:16px}
.fi-head{display:flex;align-items:center;gap:14px;padding:16px 20px}
.fi-av{width:40px;height:40px;border-radius:10px;background:#d6eedd;color:var(--ta-brand);display:grid;place-items:center;font-weight:600;font-size:13px;flex:none}
.fi-name{font-size:15px;font-weight:600}
.fi-meta{font-family:var(--ta-mono);font-size:10.5px;color:var(--ta-muted);margin-top:3px}
.fi-pill{margin-left:auto;font-size:11px;padding:3px 10px;border-radius:999px;background:#eef0f2;color:var(--ta-muted);white-space:nowrap}
.fi-pill.done{border:1.5px solid}
.fi-tabs{display:flex;gap:22px;padding:0 4px}
.fi-tabs button{position:relative;border:0;background:none;font:inherit;font-size:12.5px;color:var(--ta-muted);padding:10px 0;cursor:pointer;transition:color .2s}
.fi-tabs button::after{content:'';position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--ta-brand);transform:scaleX(0);transform-origin:left;transition:transform .3s}
.fi-tabs button.on{color:var(--ta-brand);font-weight:500}
.fi-tabs button.on::after{transform:scaleX(1)}
.fi-tabs button:focus-visible{outline:2px solid var(--ta-accent);outline-offset:2px;border-radius:4px}
.fi-dl{margin:0;display:grid;grid-template-columns:1fr 1fr;gap:16px 20px}
.fi-dl div{display:grid;gap:4px}
.fi-dl dt{font-size:11px;color:var(--ta-muted)}
.fi-dl dd{margin:0;font-size:13px;font-weight:500}
.fi-visits{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.fi-visits li{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--ta-line);border-radius:10px;background:#fff;font-size:12px}
.fi-visits b{font-family:var(--ta-mono);font-weight:500}
.fi-visits-empty{margin:0 0 10px;font-size:13px;color:var(--ta-muted);padding:10px 12px;border:1px dashed var(--ta-line);border-radius:10px}
.fi-visits li{flex-direction:column;align-items:stretch;gap:6px}
.fi-visits li.current{border-color:var(--ta-brand);background:#f4faf6}
.fi-visit__head{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap}
.fi-visit__now{margin-left:auto;font-size:10.5px;font-weight:600;color:var(--ta-brand);background:#e8f3ec;border-radius:999px;padding:2px 9px}
.fi-visit__facts{display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;align-items:center}
.fi-visit__level{font-weight:600}
.fi-visit__muted{color:var(--ta-muted)}
.fi-visit__outcome{margin-left:auto;font-size:11px;font-weight:600;padding:2px 9px;border-radius:999px;background:#eef0f2;color:var(--ta-muted)}
.fi-visit__outcome.is-referred{background:#e8f3ec;color:var(--ta-brand)}
.fi-visit__outcome.is-attended{background:#e8f3ec;color:var(--ta-brand)}
.fi-visit__outcome.is-classified{background:#fff4e5;color:#b45309}
.fi-visits span{color:var(--ta-muted)}

@media(max-width:760px){
  .fi-head{flex-wrap:wrap;padding:14px 16px}
  .fi-pill{margin-left:0;width:100%;justify-content:flex-start}
  .fi-tabs{gap:16px;overflow-x:auto;scrollbar-width:none}
  .fi-tabs::-webkit-scrollbar{display:none}
  .fi-tabs button{flex:none}
  .fi-dl{grid-template-columns:1fr;gap:12px}
  .fi-stack{gap:12px}
}
.pf-portal{margin-top:16px;padding:14px 16px;border-radius:10px;background:#f4faf6;border:1px dashed var(--ta-line)}
.pf-portal h4{margin:0 0 2px;font-size:.92rem}
.pf-portal .ta-sub{margin:0 0 10px}
.pf-portal__pass{font-family:var(--ta-mono);font-weight:600;color:var(--ta-brand)}
.pf-portal__note{margin:8px 0 0;font-size:.76rem;color:var(--ta-muted)}
</style>
