// Общие части определений правил вне пилота (поля, которые требует схема rules-0.3 и показывает карточка).
'use strict';
const req = (field, description, unit) => ({ field, description, unit });
function rule(o) {
  return {
    rule_id: o.id,
    source: { section: o.section, quotes: o.quotes.map(t => (typeof t === 'string' ? { text: t } : t)) },
    kind: o.kind || 'требование',
    applicability: { description: o.applies, condition: o.when },
    requirement: Object.assign({ description: o.requires }, o.parts ? { parts: o.parts } : { check: o.check }),
    normativity: o.normativity,
    normativity_marker: o.marker,
    normativity_basis: 'класс выставлен по формулировке цитаты; подлежит подтверждению экспертом',
    exceptions_and_caveats: o.caveats || [],
    required_data: o.data,
    evidence_level: o.evidence ? { value: o.evidence, note: 'указан в тексте протокола рядом с цитатой' } : { value: null, note: 'в тексте рекомендации уровень доказательности не указан' },
    ambiguities: (o.ambiguities || []).map((a, i) => Object.assign({ id: o.id + '-A' + (i + 1), blocking: 'no', scope: 'requirement', decision_by: 'врач-эксперт', decision: null }, a)),
    notes: o.notes || null,
    protocol_conflicts: [],
  };
}
module.exports = { rule, req };
