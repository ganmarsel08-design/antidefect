/*
 * Антидефект — этап 7. Подготовка результатов движка к показу эксперту (без изменения исходов движка).
 *
 * - вызывает RulesEngine.evaluate на случае, собранном case-builder (только подтверждённые значения);
 * - делит правила на показываемые и скрытые: скрыты по умолчанию только правила НЕ отмеченных врачом
 *   протоколов, применимость которых не установлена; применимые правила любых протоколов показываются;
 * - добавляет предупреждения интерфейса о неполноте проверки (SEP-006 без постнатального возраста);
 *   исход движка при этом не переписывается;
 * - для полей с несколькими наблюдениями во времени, по которым врач ещё не выбрал значение,
 *   считает альтернативные результаты (ограничение движка: он принимает одно значение поля).
 *
 * Только синтетические данные на этапе 7.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AntidefectExpertView = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const OBS = {
    'совпадает_с_буквальным_прочтением': 'соответствие',
    'отличается_от_буквального_прочтения': 'предварительное отличие',
    'не_оценено_нет_данных': 'недостаточно данных',
    'неоднозначность_ожидает_экспертного_решения': 'неоднозначность',
    'неоднозначность_маршрутизации': 'неоднозначность',
    'правило_неприменимо': 'неприменимо',
    'правило_не_используется': 'не используется',
  };
  const PREFIX = { 'РДС': 'RDS', 'НЭК': 'NEC', 'Сепсис': 'SEP' };
  const label = r => r.applicability === 'не_определено' ? 'применимость не установлена'
    : r.applicability === 'зависит_от_неоднозначности' ? 'неоднозначность (применимость)'
    : (OBS[r.observation] || r.observation);

  // значение флажка протокола → префикс правил; без перечня — три пилотных протокола
  function prefixes(catalog) {
    if (!catalog) return PREFIX;
    const m = {}; for (const p of catalog.protocols) if (p.prefix) m[p.value] = p.prefix; return m;
  }
  /** Отмеченные врачом протоколы, правила которых ещё не подключены: [{value, label, edition_note}]. */
  function unconnected(catalog, protocols) {
    if (!catalog) return [];
    return (protocols || []).map(v => catalog.protocols.find(p => p.value === v)).filter(p => p && !p.rules_count)
      .map(p => ({ value: p.value, label: p.label, edition_note: p.edition_note, no_rules_reason: p.no_rules_reason || null }));
  }

  /** Неясность, по которой до решения врача принята текущая трактовка (владелец поручил 04.12.2026 не ждать ответов).
   *  Пометка остаётся видимой: врач может пересмотреть трактовку позже. */
  const interimNote = date => `Принята текущая трактовка (по умолчанию, ${date}); врач может пересмотреть.`;

  /** Сведения карточки правила вне пилота: реквизиты протокола, пометка о редакции, оговорки и неясности из определения
   *  правила. Для пилотных правил — null (их карточки не меняются). */
  function extInfo(catalog, rule) {
    const p = catalog && rule && catalog.protocols.find(x => x.id === rule.protocol && x.rules_db === 'ext');
    if (!p) return null;
    const d = p.approval && p.approval.date ? p.approval.date.split('-').reverse().join('.') : '';
    return {
      protocol: `${p.label}${p.approval && p.approval.no ? ` — протокол №${p.approval.no}` : ''}${d ? ` от ${d}` : ''}`,
      edition: p.edition_note || null,
      caveats: rule.exceptions_and_caveats || [],
      ambiguities: (rule.ambiguities || []).map(a => a.text + (a.interim ? ` ${interimNote(a.interim)}` : '')),
    };
  }
  /** Одна строка для выгрузки: «Протокол …; редакция …; оговорки: …; неясности (решает врач): …». */
  function extInfoText(info) {
    if (!info) return '';
    return [info.protocol, info.edition ? `редакция: ${info.edition}` : null, info.caveats.length ? `оговорки: ${info.caveats.join(' ')}` : null,
      info.ambiguities.length ? `неясности (решает врач): ${info.ambiguities.join(' ')}` : null].filter(Boolean).join('; ');
  }

  const SEP006_NO_AGE = 'Соответствует проверенному фрагменту текста. Возрастная таблица не проверена: отсутствует постнатальный возраст.';

  function uiWarnings(results, data, Derive) {
    const w = [];
    const r = results.find(x => x.rule_id === 'SEP-006');
    if (r && r.applicability === 'применимо') {
      const d = Derive.derive(data).data;
      if (d.gentamicin_table_check_status === 'no_age_data') w.push({ rule_id: 'SEP-006', kind: 'неполная проверка', text: SEP006_NO_AGE, engine_outcome_unchanged: true });
    }
    return w;
  }

  /**
   * view(env, built, protocols) — env = {RulesEngine, Derive, db, expertDecisions}; built = CaseBuilder.build();
   * protocols — протоколы, отмеченные врачом на экране 1 (['РДС','НЭК','Сепсис']).
   */
  function view(env, built, protocols) {
    const data = built.case.data;
    const o = env.RulesEngine.evaluate(env.db, built.case, { expert_decisions: env.expertDecisions });
    if (o.final_conclusion !== null && o.final_conclusion !== undefined) throw new Error('движок вернул окончательный вывод — недопустимо на этапе 7');
    // правила протоколов вне пилота — отдельная база (rules/ext-rules.json), тот же движок; пилотная база не меняется
    // вычисляемые поля этих правил — engine/ext-derive.js (derive.js заморожен); исходные данные случая не меняются
    // правила вне пилота — только по отмеченным протоколам: их сведения извлекаются только для отмеченных протоколов,
    // поэтому по остальным правила дали бы лишь «применимость не установлена» (и меняли бы число скрытых правил пилота)
    const extIds = env.catalog && env.extDb ? (protocols || []).map(v => env.catalog.protocols.find(p => p.value === v)).filter(p => p && p.rules_db === 'ext').map(p => p.id) : [];
    const xd = extIds.length && env.ExtDerive ? env.ExtDerive.derive(data) : null;
    const x = extIds.length ? env.RulesEngine.evaluate(env.extDb, xd ? Object.assign({}, built.case, { data: xd.data }) : built.case, { protocols: extIds }) : null;
    if (x && x.final_conclusion !== null && x.final_conclusion !== undefined) throw new Error('движок вернул окончательный вывод — недопустимо');
    const pref = prefixes(env.catalog);
    const own = (protocols || []).map(p => pref[p]).filter(Boolean);
    const rules = o.results.concat(x ? x.results : []).map(r => ({
      rule_id: r.rule_id, applicability: r.applicability, observation: r.observation, label: label(r),
      parts: (r.parts || []).map(p => ({ part_id: p.part_id, applicability: p.applicability, observation: p.observation, label: label(p) })),
      missing_data: r.missing_data || [], own_protocol: own.some(p => r.rule_id.startsWith(p)), raw: r,
    }));
    const shown = rules.filter(r => r.applicability !== 'неприменимо' && (r.own_protocol || r.applicability !== 'не_определено'));
    const hidden = rules.filter(r => r.applicability === 'не_определено' && !r.own_protocol);
    const counts = {};
    for (const r of shown) counts[r.label] = (counts[r.label] || 0) + 1;
    return {
      final_conclusion: null,
      active_conflicts: (o.conflicts || []).concat(x ? x.conflicts || [] : []).map(c => c.id || c),
      unconnected: unconnected(env.catalog, protocols),
      ext_derived_reasons: xd ? xd.reasons : {},
      rules, shown, hidden, counts,
      ui_warnings: uiWarnings(o.results, data, env.Derive),
      completeness: built.completeness,
      partial: !built.completeness.complete,
    };
  }

  /**
   * Альтернативные результаты для полей с несколькими наблюдениями во времени, по которым нет выбора врача.
   * Возвращает [{field, variants:[{value, at|date, fragment, changed:[{rule_id,label,base_label}]}]}].
   * Базовый результат — без этого поля (оно не передаётся, пока врач не выбрал значение).
   */
  function timelineAlternatives(env, session, CaseBuilder, protocols) {
    const out = [];
    const base = view(env, CaseBuilder.build(session), protocols);
    for (const it of session.items) {
      const c = it.candidate;
      if (!Array.isArray(c.timeline) || 'value' in c || it.choice || it.status === CaseBuilder.STATUS.REJECTED) continue;
      const variants = c.timeline.map(t => {
        const b = CaseBuilder.build(session);
        b.case.data[c.field] = t.v;
        const v = view(env, b, protocols);
        const changed = v.rules.filter(r => { const o = base.rules.find(x => x.rule_id === r.rule_id); return o && o.label !== r.label; })
          .map(r => ({ rule_id: r.rule_id, label: r.label, base_label: base.rules.find(x => x.rule_id === r.rule_id).label }));
        return { value: t.v, at: t.at, date: t.date, fragment: t.fragment.text, changed, active_conflicts: v.active_conflicts };
      });
      out.push({ field: c.field, candidate_id: c.id, limitation: 'Движок принимает одно значение поля; наблюдения во времени сохраняются, выбор делает врач.', variants });
    }
    return out;
  }

  return { view, prefixes, unconnected, extInfo, extInfoText, timelineAlternatives, label, SEP006_NO_AGE, OBS };
}));
