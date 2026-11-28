import { Incident } from '../domain/model/incident.entity.js'
import { IncidentsApi } from './incidents-api.js'

const delay = (ms = 200) => new Promise(r => setTimeout(r, ms))

/**
 * Service of the Incidents bounded context. Loads incidents from the
 * platform API, generates real incidents from out-of-range vital signs
 * and from high-priority classifications, and persists acknowledgements,
 * escalations and the chronological audit trail.
 */
export class IncidentsService {
    constructor() {
        this.api = new IncidentsApi()
        this.seq = 0
    }

    /** Loads every persisted incident, oldest first (chronological order). */
    async getActiveIncidents() {
        await delay(120)
        const response = await this.api.getIncidents()
        // Every incident comes back: the board offers "hide resolved" so the
        // staff can review what was already acted upon during the shift.
        const list = (response.data || [])
            .map(i => new Incident(i))
            .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        return { data: list }
    }

    /**
     * Creates a single incident per episode listing every vital sign outside its habitual
     * range, and the triage priority when it is I or II. One card, one escalation point.
     * @param {Object} input
     * @param {Object} input.episode - Episode ({ id, arrival }).
     * @param {Object} input.patient - Patient record ({ dni, names, surnames }).
     * @param {Array} input.outOfRange - Values outside the habitual range.
     * @param {string} [input.levelCode] - Classified level code (I..V).
     * @returns {Promise<{ok: true, data: Incident[]}>} The incident created, if any trigger exists.
     */
    async generateForEpisode({ episode, patient, outOfRange = [], levelCode = null }) {
        const patientName = `${patient.surnames}, ${patient.names}`
        // Stored as language-neutral keys; every screen translates them (incident-presentation.js).
        const time = new Date().toTimeString().slice(0, 5)

        const triggers = outOfRange.map(o => ({ sign: o.metric, value: String(o.value), critical: o.metric === 'spo2' }))
        if (levelCode === 'I' || levelCode === 'II') {
            triggers.push({ sign: 'triage', value: levelCode, critical: true })
        }
        if (!triggers.length) return { ok: true, data: [] }
        // One open incident per episode, however many times the flow runs.
        const open = (await this.getIncidents()).data.filter(i => String(i.episode) === String(episode.id) && i.severity !== 'resolved' && i.severity !== 'escalated')
        if (open.length) return { ok: true, data: [] }

        const join = (key) => triggers.map(t => t[key]).join(' · ')
        const created = new Incident({
            id: null,
            patientName,
            priority: levelCode || 'III',
            vitalSign: join('sign'),
            dni: patient.dni,
            episode: episode.id,
            time,
            value: join('value'),
            safeRange: '',
            severity: triggers.some(t => t.critical) ? 'critical' : 'warning',
            createdAt: new Date().toISOString()
        })
        const r = await this.api.createIncident({ ...created })
        return { ok: true, data: [new Incident(r.data)] }
    }

    /** Every incident, open and closed, as entities. */
    async getIncidents() {
        const response = await this.api.getIncidents()
        return { data: (response.data || []).map(i => new Incident(i)) }
    }

    /** Marks an incident as resolved, stamping the acknowledgement time. */
    async acknowledgeIncident(id, userId = null) {
        await delay(120)
        const response = await this.api.getIncidentById(id)
        const a = new Incident(response.data)
        a.severity = 'resolved'
        a.acknowledgedAt = new Date().toISOString()
        const updated = await this.api.updateIncident(id, { ...a })
        return { ok: true, data: new Incident(updated.data) }
    }

    /**
     * Resolves every incident of an episode (e.g. when the referral is
     * completed and the patient leaves the triage flow).
     * @param {string} episodeId - Episode whose incidents are resolved.
     * @returns {Promise<{ok: true, data: Incident[]}>} The incidents updated.
     */
    async resolveByEpisode(episodeId) {
        const response = await this.api.getIncidents()
        const mine = (response.data || []).filter(a => String(a.episode) === String(episodeId))
        const updated = []
        for (const raw of mine) {
            if (raw.severity === 'resolved' || raw.severity === 'escalated') { updated.push(new Incident(raw)); continue }
            const a = new Incident(raw)
            a.severity = 'resolved'
            a.acknowledgedAt = new Date().toISOString()
            const saved = await this.api.updateIncident(a.id, { ...a })
            updated.push(new Incident(saved.data))
        }
        return { ok: true, data: updated }
    }

    /** Escalates an incident to a higher-care destination, persisted for audit. */
    async escalateIncident(id, { userId = null, to = 'Trauma Shock' } = {}) {
        await delay(120)
        const response = await this.api.getIncidentById(id)
        const a = new Incident(response.data)
        a.severity = 'escalated'
        a.escalatedAt = new Date().toISOString()
        a.escalatedTo = to
        const updated = await this.api.updateIncident(id, { ...a })
        return { ok: true, data: new Incident(updated.data) }
    }

    /**
     * Chronological audit of incidents within a date range (inclusive).
     * @param {string} [fromDate] - 'YYYY-MM-DD' lower bound.
     * @param {string} [toDate] - 'YYYY-MM-DD' upper bound.
     * @returns {Promise<{ok: true, data: Incident[]}>}
     */
    async getAudit(fromDate, toDate) {
        const response = await this.api.getIncidents()
        let list = (response.data || []).map(i => new Incident(i))
        if (fromDate) list = list.filter(a => String(a.createdAt).slice(0, 10) >= fromDate)
        if (toDate) list = list.filter(a => String(a.createdAt).slice(0, 10) <= toDate)
        list.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        return { ok: true, data: list }
    }
}
