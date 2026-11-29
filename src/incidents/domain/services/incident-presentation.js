import { t } from '../../../shared/application/i18n.js'
import { SAFE_VITAL_RANGES } from './vital-range-rules.js'

/**
 * Describes an incident in the UI language.
 *
 * New incidents store language-neutral keys in `vitalSign` ("spo2 · fc · triage") and the
 * matching raw values in `value` ("88 · I"). Legacy incidents store a Spanish sentence;
 * those are shown as recorded.
 */
const UNIT = { spo2: 'unit.percent', fc: 'unit.bpm', pa: 'unit.mmHg', temp: 'unit.celsius' }
const KEY_LABEL = { spo2: 'vital.spo2.label', fc: 'vital.fc.label', pa: 'vital.pa.label', temp: 'vital.temp.label', triage: 'incidents.triageCheck' }

export function isStructured(incident) {
    const keys = String(incident?.vitalSign || '').split('·').map(s => s.trim()).filter(Boolean)
    return keys.length > 0 && keys.every(k => KEY_LABEL[k]) && String(incident?.value || '').split('·').length === keys.length
}

/** [{ key, value, label, text, range }] in the UI language, or null for legacy records. */
export function incidentItems(incident) {
    if (!isStructured(incident)) return null
    const keys = String(incident.vitalSign).split('·').map(s => s.trim())
    const values = String(incident.value).split('·').map(s => s.trim())
    return keys.map((key, i) => {
        const rule = SAFE_VITAL_RANGES[key]
        const value = values[i]
        const unit = UNIT[key] ? t(UNIT[key]) : (rule?.label || '')
        const text = key === 'triage'
            ? t('incidents.priorityConfirmed', { level: value })
            : `${value} ${unit}`.trim()
        const range = key === 'triage' ? t('incidents.immediate') : (rule ? `${rule.min}-${rule.max} ${unit}` : '')
        return { key, value, label: t(KEY_LABEL[key]), text, range }
    })
}

/** Sign column text in the UI language. */
export function incidentSign(incident) { const items = incidentItems(incident); return items ? items.map(i => i.label).join(' · ') : incident.vitalSign }
/** Value column text in the UI language. */
export function incidentValue(incident) { const items = incidentItems(incident); return items ? items.map(i => i.text).join(' · ') : incident.value }
/** Safe range text in the UI language. */
export function incidentRange(incident) { const items = incidentItems(incident); return items ? items.map(i => i.range).join(' · ') : incident.safeRange }
