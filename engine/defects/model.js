/*
 * Антидефект — модель карты: записи (тип, дата, время, границы), поля внутри записей и основные факты.
 * Все элементы хранят позиции в исходном тексте. Модель ничего не додумывает: чего нет в тексте, того нет в модели.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./dict.js'));
  else root.DefectModel = factory(root.DefectText, root.DefectDict);
}(typeof self !== 'undefined' ? self : this, function (T, D) {
  'use strict';
  const { word, all, num } = T;
  const DOC = 'врач\\p{L}*|дәрігер\\p{L}*|неонатолог\\p{L}*|реаниматолог\\p{L}*|реанимаци\\p{L}*|хирург\\p{L}*|педиатр\\p{L}*|терапевт\\p{L}*|акушер\\p{L}*(?:-гинеколог\\p{L}*)?|гинеколог\\p{L}*|кардиолог\\p{L}*';
  const EXAM = '(?:осмотр\\p{L}*|обход\\p{L}*|запись|қара(?:у|п\\s+тексеру)\\p{L}*)';
  // Порядок важен: первое совпадение определяет тип записи.
  const HEADS = [
    ['deathEpi', 'посмертн\\p{L}*\\s+эпикриз\\p{L}*|өлім(?:нен)?\\p{L}*\\s+(?:кейінгі\\s+)?эпикриз\\p{L}*|қайтыс\\s+бол\\p{L}*\\s+эпикриз\\p{L}*'],
    ['pretransf', 'пред-?трансфузионн\\p{L}*\\s+эпикриз\\p{L}*|показани\\p{L}*\\s+(?:к|для)\\s+(?:гемо)?(?:трансфузии|переливани\\p{L}*)|обосновани\\p{L}*\\s+(?:гемо)?(?:трансфузии|переливания)|трансфузия\\s+алдындағы\\s+эпикриз\\p{L}*|(?:қан\\s+)?құю\\s+алдындағы\\s+эпикриз\\p{L}*'],
    ['preop', 'пред-?операционн\\p{L}*\\s+(?:эпикриз\\p{L}*|заключени\\p{L}*)|операция\\s+алдындағы\\s+эпикриз\\p{L}*'],
    ['anesth', '(?:пред-?операционн\\p{L}*\\s+)?(?:осмотр|заключение|консультация)\\s+(?:врача[\\s-]*)?анест\\p{L}*(?:-реаниматолог\\p{L}*)?|прединдукционн\\p{L}*\\s+осмотр|(?:протокол|карта)\\s+анест\\p{L}*|анестезиолог\\p{L}*(?:-реаниматолог\\p{L}*)?\\s+қара\\p{L}*|анестезиологическ\\p{L}*\\s+(?:карта|протокол|пособие)|предоперационный\\s+осмотр'],
    ['stageEpi', '(?:этапн|переводн|промежуточн)\\p{L}*\\s+эпикриз\\p{L}*|кезең\\p{L}*\\s+эпикриз\\p{L}*|ауыстыру\\s+эпикриз\\p{L}*'],
    ['epi', '(?:выписн\\p{L}*\\s+|заключительн\\p{L}*\\s+|клиническ\\p{L}*\\s+)?эпикриз\\p{L}*(?:\\s+(?:при\\s+выписке|выписной))?|выписка\\s+из\\s+(?:истории|медицинск|мед|карты)\\p{L}*\\.?(?:\\s+(?:карт|болезн|стационарн|больно|пациент)\\p{L}*)*|шығару\\p{L}*\\s+эпикриз\\p{L}*|шығарылу\\p{L}*\\s+эпикриз\\p{L}*|қорытынды\\s+эпикриз\\p{L}*'],
    ['pathology', '(?:протокол\\p{L}*\\s+)?(?:пат(?:олого|\\.)?[\\s-]*анатомическ\\p{L}*|патоморфологическ\\p{L}*)(?:\\s+(?:вскрыти\\p{L}*|исследовани\\p{L}*|диагноз\\p{L}*|заключени\\p{L}*))?|протокол\\s+вскрытия|патологоанатомиялық\\s+\\p{L}+'],
    ['transf', 'протокол\\p{L}*\\s+(?:гемо)?(?:трансфузи\\p{L}*|переливани\\p{L}*)|(?:гемо)?трансфузия(?=\\s*(?:№|\\d|:|\\.|эр|сзп|тромб|отм|компон))|переливание\\s+(?:компонент\\p{L}*|эр\\p{L}*|крови|СЗП|тромбо\\p{L}*|плазмы)|(?:қан\\s+)?құю\\s+хаттамасы|трансфузия\\s+хаттамасы'],
    ['op', 'протокол\\p{L}*\\s+(?:оперативн\\p{L}*\\s+)?(?:операци\\p{L}*|вмешательства|кесарев\\p{L}*)|операция\\s*(?:№|:)|ход\\s+операции|опера(?:ция|тивное\\s+вмешательство)(?=\\s+\\d)|ота\\s+хаттамасы|операция\\s+хаттамасы'],
    ['resus', '(?:протокол\\p{L}*\\s+)?(?:проведени\\p{L}*\\s+)?(?:сердечно-?\\s?л[её]гочн\\p{L}*\\s+реанимаци\\p{L}*|реанимационн\\p{L}*\\s+мероприяти\\p{L}*)|(?:протокол\\p{L}*\\s+)?констатаци\\p{L}*\\s+(?:биологическ\\p{L}*\\s+)?смерти|өлімді\\s+анықтау\\p{L}*|запись\\s+о\\s+смерти|реанимациялық\\s+шара\\p{L}*'],
    ['cons', '(?:заключени\\p{L}*\\s+|решени\\p{L}*\\s+|протокол\\p{L}*\\s+)?консилиум\\p{L}*'],
    ['head', '(?:совместн\\p{L}*\\s+)?' + EXAM + '\\s+(?:совместно\\s+)?(?:с\\s+)?(?:и\\.?\\s?о\\.?\\s+)?зав(?:едующ\\p{L}*|\\.)?(?!\\p{L})(?:\\s*отд\\p{L}*)?|зав(?:едующ\\p{L}*|\\.)\\s*(?:отд\\p{L}*\\.?)?\\s*[:\\-–]?\\s*осмотр\\p{L}*|бөлім(?:ше)?\\s+меңгеруші\\p{L}*(?:нің|мен)?\\s+(?:бірлескен\\s+)?' + EXAM + '|бөлім(?:ше)?\\s+меңгерушісі\\s+[^\\n:;]{0,30}?\\s*қара(?:ды|у\\p{L}*)'],
    ['just', '(?:клиническ\\p{L}*\\s+)?диагноз\\p{L}*(?:\\s*[,/]\\s*|\\s+и\\s+)(?:его\\s+)?обоснован\\p{L}*|(?:запись\\s+)?обосн\\p{L}*\\.?\\s+(?:(?:заключ|клин|предвар)\\p{L}*\\.?\\s+)*(?:диагн\\p{L}*\\.?|д-за|Ds(?!\\p{L})\\.?)|(?:клиникалық\\s+)?диагноз\\p{L}*\\s+негізде\\p{L}*|установлени\\p{L}*\\s+клиническ\\p{L}*\\s+диагноз\\p{L}*'],
    ['consent', '(?:информированн\\p{L}*\\s+)?(?:добровольн\\p{L}*\\s+)?(?:информированн\\p{L}*\\s+)?согласи[ея](?!\\p{L})|(?:ақпараттандырылған\\s+)?(?:ерікті\\s+)?келісім\\p{L}*'],
    ['adm', 'первичн\\p{L}*\\s+(?:врачебн\\p{L}*\\s+)?осмотр\\p{L}*|осмотр\\p{L}*\\s+(?:(?:' + DOC + '|дежурн\\p{L}*)\\s+)*(?:при\\s+поступлении|в\\s+при[её]мн\\p{L}*|при[её]мн\\p{L}*)(?:\\s+(?:отделени\\p{L}*|поко\\p{L}*))?|при[её]мн(?:ый\\s+покой|ое\\s+отделение)|при\\s+поступлении(?=\\s*[—–:(,-]?\\s*\\d{1,2}[.\\/]\\d)|қабылдау\\s+(?:кез\\p{L}*\\s+)?(?:қара|бөлме)\\p{L}*|(?:алғашқы|бастапқы|біріншілік)\\s+қара\\p{L}*|қабылдау\\s+бөлім\\p{L}*|түскен(?:де|\\s+кез\\p{L}*)\\p{L}*\\s+қара\\p{L}*|осмотр\\s+при\\s+рождении'],
    ['consult', '(?:консультаци\\p{L}*|осмотр)\\s+(?:врача[\\s-]*)?(?:невролог|невропатолог|окулист|офтальмолог|кардиолог|генетик|нефролог|эндокринолог|ЛОР|инфекционист|нейрохирург|трансфузиолог|кардиохирург|уролог|пульмонолог|гематолог|гинеколог)\\p{L}*|консультаци\\p{L}*(?=\\s*(?::|\\n|$))|(?:детск\\p{L}*\\s+)?(?:невролог|окулист|офтальмолог|кардиолог|генетик|нефролог|эндокринолог|ЛОР|инфекционист|нейрохирург|хирург|уролог|пульмонолог|гематолог|гинеколог)\\p{L}*\\s*[,:]?\\s+(?:осмотр|консультаци)\\p{L}*'],
    ['diary', 'ведение(?=\\s*(?:\\n|$))|дневник\\p{L}*(?:\\s+(?:наблюдени\\p{L}*|запис\\p{L}*))?|дневников\\p{L}*\\s+запис\\p{L}*|күнделік\\p{L}*|(?:(?:ежедневн|повторн|вечерн|утренн|ночн|совместн|плановый)\\p{L}*\\s+)?' + EXAM + '(?:\\s+(?:(?:деж(?:урн\\p{L}*|\\.)|леч(?:ащ\\p{L}*|\\.)|кезекші|емдеуші)\\s*)*(?:' + DOC + '))?|(?:кезекші|емдеуші)\\s+дәрігер\\p{L}*(?:\\s+қара\\p{L}*)?|(?:деж(?:урн\\p{L}*|\\.)|леч(?:ащ\\p{L}*|\\.))\\s*врач\\p{L}*|динамическ\\p{L}*\\s+наблюдени\\p{L}*|(?:\\d+|перв\\p{L}*|втор\\p{L}*|трет\\p{L}*)[\\s-]*(?:е|ые|я|й|ші|шы)?\\s+(?:сутки|день|тәулік|күн)\\p{L}*(?:\\s+(?:жизни|пребывани\\p{L}*|лечени\\p{L}*|после\\s+операции))?(?=\\s*[.,:(–-]|\\s+\\d)'],
    ['orders', 'лист\\p{L}*\\s+(?:врачебн\\p{L}*\\s+)?назначени\\p{L}*|врачебн\\p{L}*\\s+назначени\\p{L}*|дәрігер\\p{L}*\\s+тағайында\\p{L}*(?:\\s+парағы)?|тағайында\\p{L}*\\s+парағы|назначения(?=\\s*(?::|\\n|$))|тағайындаулар?(?=\\s*(?::|\\n|$))'],
    ['newborn', '(?:история|карта)\\s+развития\\s+новорожд\\p{L}*|сведени\\p{L}*\\s+о\\s+(?:новорожд\\p{L}*|рождении|реб[её]нке)|данн\\p{L}*\\s+(?:при\\s+рождении|о\\s+рождении)|жаңа\\s+туған\\s+нәресте\\p{L}*\\s+\\p{L}+'],
    ['mother', 'анамнез\\s+(?:матери|беременности)|акушерск\\p{L}*(?:-гинекологическ\\p{L}*)?\\s+анамнез|сведени\\p{L}*\\s+о\\s+матери|данн\\p{L}*\\s+матери|мать\\s*(?=:)|ана(?:сы)?\\p{L}*\\s+(?:анамнез\\p{L}*|туралы)|ана(?:сы|мнезі)\\s*(?=:)|перинатальн\\p{L}*\\s+анамнез|беременность\\s*(?=:)|жүктілік\\s*(?=:)'],
    ['labs', 'данн\\p{L}*\\s+(?:исслед|обслед)\\p{L}*|(?:данные\\s+|результат\\p{L}*\\s+)?(?:клинико-)?лабораторн\\p{L}*(?:[\\s-]+(?:инструментальн\\p{L}*\\s+)?(?:данные|исследовани\\p{L}*|обследовани\\p{L}*|показател\\p{L}*))?|результат\\p{L}*(?=\\s*(?:[:/]|\\n|$))|(?:тексеру|зерттеу)\\p{L}*(?:\\s+нәтиже\\p{L}*)?(?=\\s*(?:[:/]|\\n|$))|нәтиже\\p{L}*(?=\\s*(?:[:/]|\\n|$))|результат\\p{L}*\\s+(?:анализ|обслед|исслед)\\p{L}*|анализы?(?=\\s*(?::|\\n|\\s+от|\\s+крови|$))|зертханалық\\s+\\p{L}+|(?:данные\\s+)?(?:обследовани|инструментальн\\p{L}*\\s+исследовани)\\p{L}*(?=\\s*(?::|\\n|$))|талдау\\p{L}*(?:\\s+нәтиже\\p{L}*)?|исследования(?=\\s*(?::|\\n|$))|лаборатория(?=\\s*(?::|\\n|$))'],
    ['recom', 'рекомендаци\\p{L}*|рекомендовано|ұсыны\\p{L}*'],
    ['obs', '(?:лист|карта)\\s+(?:(?:динамическ|почасов|ежечасн)\\p{L}*\\s+)?наблюдения|(?:почасов|ежечасн)\\p{L}*\\s+\\p{L}+|карта\\s+интенсивной\\s+терапии|партограмма|лист\\s+интенсивной\\s+терапии'],
    ['passport', 'паспортн\\p{L}*\\s+\\p{L}+|медицинская\\s+карта\\s+(?:стационарн\\p{L}*\\s+)?(?:пациент\\p{L}*|больн\\p{L}*)|карта\\s+стационарного\\s+\\p{L}+|история\\s+болезни|стационарлық\\s+науқас\\p{L}*\\s+\\p{L}+'],
  ].map(([type, src]) => ({ type, re: new RegExp('^(?:' + src + ')', 'iu') }));
  // Запись с датой и временем: вид определяется по словам в её начале, где бы они ни стояли
  // («10.30 — смотрел зав. отд. …», «Заведующий ОРИТ … осмотрел», «Қабылдау қарауы»)
  const ANY = [
    ['resus', 'протокол\\p{L}*\\s+реанимаци\\p{L}*|констатаци\\p{L}*\\s+(?:\\p{L}+\\s+)?смерти'], ['cons', 'консилиум\\p{L}*'],
    ['epi', '(?:выписн|посмертн)\\p{L}*\\s+эпикриз\\p{L}*|эпикриз\\p{L}*\\s+выписн\\p{L}*'], ['anesth', '(?:врач[\\s-]*)?анестезиолог\\p{L}*\\s+\\p{Lu}'],
    ['just', 'обосновани\\p{L}*\\s+(?:\\p{L}+\\.?\\s+){0,2}(?:диагноз\\p{L}*|Ds)'],
    ['head', 'завотд\\p{L}*|зав(?:едующ\\p{L}*|\\.)?\\s*(?:отд|о?а?рит|реаним|центр|блок)\\p{L}*|заведующ\\p{L}*|меңгеруші\\p{L}*'],
    ['adm', 'первичн\\p{L}*\\s+осмотр\\p{L}*|осмотр\\p{L}*\\s+при\\s+поступлении|в\\s+при[её]мн\\p{L}*\\s+(?:отд|пок)\\p{L}*|қабылдау\\p{L}*'],
  ].map(([type, src]) => ({ type, re: new RegExp('(?<!\\p{L})(?:' + src + ')', 'iu') }));
  const FINDING = /(?<!\p{L})(?:ЧСС|ЧДД|ЧД|АД|АҚ|ЖСЖ|ТАЖ|пульс\p{L}*|SpO|жалоб|состояни|сост\.|шағым|жағдай|T\s*\d)/iu;
  const DIARYLIKE = new Set(['diary', 'adm', 'head', 'cons', 'consult', 'just', 'anesth', 'stageEpi', 'preop', 'pretransf', 'resus', 'epi', 'deathEpi', 'transf', 'op']);
  const STATE = /(?:состояни|(?<!\p{L})сост\.|ШКГ|(?<!\p{L})(?:АД|АҚ|ЖСЖ|ТАЖ)(?!\p{L})|жалоб|объектив|самочувств|на\s+ивл|находится|в\s+динамике|дыхани|чсс|чдд|жағдай|шағым|температур|динамик|ребенок|реб[её]нок|пациент|б\/о|без\s+перемен|аускульт|кожн)/iu;

  const FIELDS = [
    ['complaints', 'жал\\.|жалоб\\p{L}*|ж-бы|жалу\\p{L}*|шағым\\p{L}*'], ['vitae', 'ан(?:амнез\\p{L}*|\\.)\\s+(?:жизни|vitae)|an(?:amnesis|\\.)?\\s*vitae|истори\\p{L}*\\s+жизни|өмір\\p{L}*\\s+(?:тарихы|анамнезі)'],
    ['mother', 'анамнез\\s+(?:матери|беременности)|акушерск\\p{L}*(?:-гинекологическ\\p{L}*)?\\s+анамнез|перинатальн\\p{L}*\\s+анамнез|беременност\\p{L}*|жүктілік\\p{L}*|мать|ана(?:сы)?\\p{L}*\\s+анамнез\\p{L}*|анасы'],
    ['allergy', 'аллерг\\p{L}*(?:\\s*(?:-|–)?\\s*анамнез\\p{L}*)?(?:\\s+(?:анамнез\\p{L}*|реакци\\p{L}*))?|непереносимост\\p{L}*(?:\\s+\\p{L}+){0,2}'],
    ['morbi', 'анамнез\\p{L}*(?:\\s+(?:болезни|заболевания|morbi|настоящ\\p{L}*(?:\\s+заболевания)?))?|an(?:amnesis|\\.)?\\s*morbi|из\\s+анамнеза|ан\\.\\s+(?:заболев|болезни)\\p{L}*|истори\\p{L}*\\s+(?:настоящего\\s+)?заболевания|ауру\\p{L}*\\s+(?:тарихы|анамнезі)'],
    ['objective', 'осмотр\\p{L}*(?=\\s*:)|st\\.?\\s*(?:pr|loc)\\p{L}*|status(?=\\s*:)|объективн\\p{L}*(?:\\s+(?:статус|данн\\p{L}*|осмотр\\p{L}*|состояни\\p{L}*))?|status\\s+praesens(?:\\s+\\p{L}+)?|общее\\s+состояние|состояние|объективті\\p{L}*(?:\\s+\\p{L}+)?|(?:жалпы\\s+)?жағдайы'],
    ['planBoth', 'жүргізу\\s+жоспары|(?:план|жоспар)\\s*\\((?=вед)|план(?=\\s*[:.–—-])|план\\p{L}*\\s+обследования\\s+и\\s+лечения|план\\p{L}*\\s+ведения|тексеру\\s+(?:және|мен)\\s+ем\\p{L}*\\s+жоспары'],
    ['planExam', 'пл\\.?\\s*(?:до)?обсл\\p{L}*\\.?|обсл\\p{L}{0,3}\\.|обследовать|(?:план|жоспар)\\p{L}*\\s*\\(\\s*(?:обсл|тексеру)\\p{L}*\\)|план\\p{L}*\\s+(?:до)?обсл\\p{L}*\\.?|план\\p{L}*\\s+диагност\\p{L}*|тексеру\\s+жоспары|зерттеу\\s+жоспары|обследование|назначено\\s+обследование|рекомендовано\\s+обследование'],
    ['planTreat', 'пл\\.?\\s*леч\\p{L}*\\.?|леч\\.|лечить|(?:план|жоспар)\\p{L}*\\s*\\(\\s*(?:леч|ем)\\p{L}*\\)|план\\p{L}*\\s+леч\\p{L}*\\.?|план\\p{L}*\\s+терапи\\p{L}*|ем(?:деу)?\\s+жоспары\\p{L}*'],
    ['treat', '(?:проведен\\p{L}*|проведён\\p{L}*|проводим\\p{L}*|получен\\p{L}*)\\s+(?:лечени\\p{L}*|терапи\\p{L}*)|лечение|терапия|получал\\p{L}*|жүргізілген\\s+ем\\p{L}*|ем(?:і|деу)?'],
    ['recom', 'рек\\.|рекомендаци\\p{L}*|рекомендовано|ұсыны\\p{L}*'], ['orders', 'назначени\\p{L}*|назначено|тағайында\\p{L}*'],
    ['dx', '(?:(?:основн|сопутств|предв|клин|заключ|оконч|посмертн|направительн|выписн|патолого-?анатомическ|патоморфологическ|негізгі|қорытынды|клиникалық|алдын\\s+ала|болжам)\\p{L}*\\.?\\s+){0,4}(?:диагноз\\p{L}*|Ds\\.?|Д-з)(?:\\s+(?:основн|клин|заключ|предв|при\\s+поступлении|при\\s+выписке|посмертн|патолого-?анатомическ)\\p{L}*){0,3}|осложнени\\p{L}*|сопутствующ\\p{L}*|основн\\p{L}*|фонов\\p{L}*|асқыну\\p{L}*|қосымша|қосалқы'],
    ['labs', 'лабораторно|анализы|обследован\\p{L}*|ОАК|БАК|результат\\p{L}*|зертханалық\\p{L}*|талдау\\p{L}*'], ['outcome', 'исход|нәтижесі'],
  ].map(([name, src]) => ({ name, re: new RegExp('^(?:' + src + ')(?=\\s*[:.–—-]|\\s*\\n|\\s*$|\\s+(?:на|нет|не|от|активно|при|в|и|без|отрица|средн|крайне|тяж|удовл|стабил|жоқ|\\())', 'iu') }));

  /** Логические строки: переводы строк плюс начало датированной записи в середине сплошного текста. */
  function lines(text, dates) {
    const starts = new Set([0]);
    for (const m of all(/\n/g, text)) starts.add(m.index + 1);
    const HEADWORD = /^(?:дневник|осмотр|обход|состояни|консилиум|обосновани|эпикриз|выписной|күнделік|жалоб|совместн|зав|протокол|қарау|на\s+ивл|деж|леч)/iu;
    for (const d of dates) {
      if (!d.valid) continue;
      const before = text.slice(Math.max(0, d.start - 3), d.start);
      if (!/[.;!?|]\s+$/u.test(before)) continue;
      const after = text.slice(d.end, d.end + 40).replace(/^[\s,.г|–—-]*(?:в\s+)?(?:\d{1,2}\s*(?:[:.\-]|ч\.?\s*)\s*\d{2}(?:\s*мин\.?)?)?[\s,.|–—:-]*/iu, '');
      if (HEADWORD.test(after)) starts.add(d.start);
    }
    const s = [...starts].sort((a, b) => a - b), out = [];
    for (let i = 0; i < s.length; i++) { const end = i + 1 < s.length ? s[i + 1] : text.length; out.push({ start: s[i], end }); }
    return out;
  }

  /** Датированная строка результата: «24.10.2026 Рентген ОГК …», «18.05.2026 КЩС: pH …» — это обследование, а не осмотр врача. */
  const LABSTART = new RegExp('^[\\s|:–—-]*(?:(?:общ|клинич|биохим)\\p{L}*\\s+)?(?:' + [...D.LABS, ...D.STUDIES].map(x => x.re).join('|') + '|анализ\\p{L}*|посев\\p{L}*|мокрот\\p{L}*|гистологи\\p{L}*|рентген\\p{L}*|Rg|R-гр\\p{L}*|УЗИ|УДЗ|КТ|МРТ|ФГДС|ЭКГ|Эхо-?КГ|НСГ|ЭЭГ|КТГ|СМАД|холтер\\p{L}*|спирограф\\p{L}*|спирометр\\p{L}*|допплер\\p{L}*|гастроскоп\\p{L}*|колоноскоп\\p{L}*|бронхоскоп\\p{L}*|липидограмм\\p{L}*|группа\\s+крови|гр\\.\\s*крови|(?:нәресте\\p{L}*\\s+|ананың\\s+)?қан(?:ның)?\\s+(?:тобы|себінді|талдау)\\p{L}*|кеуде\\s+қуысы\\p{L}*\\s+рентген\\p{L}*|(?:жалпы\\s+)?(?:қан|зәр)\\s+(?:анализ|талдау)\\p{L}*|аудио\\p{L}*)', 'iu');
  /** Запись врача, а не строка анализа: описано состояние или жалобы, либо не меньше двух показателей осмотра. */
  const examLike = s => /(?:состояни|(?<!\p{L})сост\.|жалоб|самочувств|дневник|осмотр|обход|в\s+сознании|жағдай|шағым|қара(?:у|ды))/iu.test(s) || new Set((s.match(/(?<!\p{L})(?:ЧСС|ЧДД|ЧД|АД|ЖСЖ|ТАЖ|АҚ|пульс)(?!\p{L})/giu) || []).map(x => x.toUpperCase())).size > 1;
  // Приставки заголовков: маркеры, «===», номера «3.», «15.1.», «Лист 4.», «Документ:», «Раздел 2 —». Номер не съедает дату.
  const LEAD = /^[\s#*•№\-–—|\[=~_>+]*(?:(?:\d{1,2}|[IVX]{1,4})[.)]\s*(?!\d)|\d{1,2}(?:\.\d{1,2}){0,2}[.)]?\s+(?=\d{1,2}[./]\d{1,2}[./]\d{2}|\d{4}-\d\d-\d\d)|\d{1,2}(?:\.\d{1,2}){1,2}[.)]?\s+(?=\p{L}))?(?:(?:вкладн\p{L}*\s+)?(?:лист|раздел|документ|форма|бланк|часть|приложение|парақ|бөлім|құжат)\p{L}{0,2}\s*(?:№?\s*\d{1,3}\s*[.:)—–-]?\s+|[:]\s*))?[\s#*•|«"\[=~_]*/iu;
  const DECOR = /[\s:.,;=~_*#|()\[\]«»"\/–—-]+/gu, NAMES = /(?<!\p{L})(?:\p{Lu}[\p{Ll}-]+\s+\p{Lu}\.\s?(?:\p{Lu}\.)?|\p{Lu}\.\s?(?:\p{Lu}\.\s?)?\p{Lu}\p{Ll}+)/gu;
  const ROLE = new RegExp('(?<!\\p{L})(?:' + DOC + '|дежурн\\p{L}*|леч(?:ащ\\p{L}*)?|зав\\p{L}*|отд\\p{L}*|г|ж|ч|мин|в|от|время|дата|начало|күні|уақыты|№)(?!\\p{L})', 'giu');
  /** Строка назначения: препарат или доза с путём либо кратностью, без осмотра и подписи врача. */
  const DRUGSTART = new RegExp('^[\\s|:–—;,-]*(?:р-р\\s+|раствор\\s+|таб\\p{L}*\\.?\\s+|sol\\.?\\s+)?(?:' + D.DRUGS.map(x => x.re).join('|') + ')(?!\\p{L})', 'iu');
  const DOSE = /\d\s*(?:мг|мкг|мл|г|ЕД|МЕ|ХБ|ммоль|таб\p{L}*|капс?\p{L}*)(?!\p{L})/iu, HOW = /(?:в\/в|в\/м|п\/к|к\/т|б\/[іе]|т\/[іа]|внутрь|ішке|тамыр|бұлшық|тері\s+астына|местно|ингал|капельно|болюс|раз\p{L}*\s+в|р\s*\/|\d\s*(?:раза?|рет)|однократ|кажд\p{L}*\s+\d|тәулігіне|күніне|\/сут|мл\/ч)/iu;
  const orderLike = s => (DRUGSTART.test(s) || (DOSE.test(s) && HOW.test(s))) && !examLike(s) && !/(?:врач|дәрігер|жалоб|(?<!\p{L})(?:получает|продолжает|переносит|на\s+фоне)(?!\p{L}))/iu.test(s);
  function build(text) {
    const dates = T.findDates(text), times = T.findTimes(text, dates);
    const datesIn = (a, b) => dates.filter(d => d.start >= a && d.end <= b);
    const timesIn = (a, b) => times.filter(t => t.start >= a && t.end <= b);
    const ls = lines(text, dates), records = [];
    let cur = { type: 'passport', start: 0, headEnd: 0, dates: null, date: null, time: null };
    const open = r => { cur.end = r.start; if (text.slice(cur.start, cur.end).trim()) records.push(cur); cur = r; };
    const BARE = new Set(['adm', 'just', 'cons', 'consult', 'epi', 'deathEpi', 'stageEpi', 'op', 'transf', 'preop', 'pretransf', 'anesth', 'resus', 'pathology', 'head']);
    const DIARY_SECTION = new Set(['diary', 'adm', 'head', 'cons', 'just', 'consult', 'obs', 'stageEpi', 'resus', 'anesth']);
    // Подпись закрывает эпикриз: всё, что идёт ниже, — отдельные записи
    const SIGNED = /(?:врач|дәрігер|леч\.|зав\p{L}*|меңгеруші)[^\n]{0,40}?\p{Lu}\p{Ll}+[^\n]*(?:\n|$)/iu, epiClosed = pos => ['epi', 'deathEpi'].includes(cur.type) && pos - cur.headEnd > 60 && SIGNED.test(text.slice(Math.max(cur.headEnd, pos - 220), pos));
    let section = 'passport', seenDay = false, lastDay = null, lastDate = null, lastTime = null;
    for (const ln of ls) {
      const raw = text.slice(ln.start, ln.end), lead = LEAD.exec(raw)[0].length;
      let p = ln.start + lead;
      // Дата и время в начале строки: «06.03.2026 08:30 Дневник», «08:30 06.03.2026», «2-е сутки. 06.03.2026»
      let d = dates.find(x => x.start >= ln.start && x.start <= p + 1 && x.valid), t = null;
      if (!d) { const t0 = times.find(x => x.start >= p && x.start <= p + 1); if (t0) { const d1 = dates.find(x => x.valid && x.start >= t0.end && x.start - t0.end <= 5 && x.start < ln.end); if (d1) { t = t0; d = d1; } } }
      if (d) {
        let q = Math.max(d.end, t ? t.end : 0);
        if (!t) { const t1 = times.find(x => x.start >= d.end && x.start < ln.end && /^[\s,.г(|вж–—-]*(?:(?:время|сағат|осмотр)\p{L}*[\s:]*)?$/iu.test(text.slice(d.end, x.start))); if (t1) { t = t1; q = t1.end; } }
        p = q + /^[\s,.гжч|–—:;)\]-]*(?:года?[\s,.]*)?/iu.exec(text.slice(q, ln.end))[0].length;
      } else { const t0 = times.find(x => x.start >= p && x.start <= p + 3 && x.valid); if (t0 && /^(?:в\s+)?$/iu.test(text.slice(p, t0.start))) { t = t0; p = t0.end + /^[\s,.ч|–—:;)\]-]*/iu.exec(text.slice(t0.end, ln.end))[0].length; } }
      const rest = text.slice(p, ln.end);
      const h = rest.trim() ? HEADS.find(x => x.re.test(rest)) : null;
      let type = null, headEnd = p; const closed = ['epi', 'deathEpi'].includes(section) && epiClosed(ln.start);
      const bare = s => { let z = s; for (const x of [...dates, ...times].filter(x => x.start >= ln.start && x.end <= ln.end).sort((a, b) => b.start - a.start)) { const i = z.indexOf(text.slice(x.start, x.end)); if (i >= 0) z = z.slice(0, i) + ' ' + z.slice(i + x.end - x.start); } return z.replace(NAMES, ' ').replace(ROLE, ' ').replace(DECOR, ' ').trim(); };
      if (h) {
        const hm = h.re.exec(rest)[0], after = rest.slice(hm.length);
        const titleLike = /^\s*(?:[:.№(–—\-|,\[\]=~*_#»]|$|\n|\/|\d|и\s|от(?!\p{L})|за(?!\p{L})|совместно|при\s|врача|отделени|бөлім|пациента|в\s|дежурн|леч|на\s|законного|\p{Lu}|\p{L}+\s*(?:$|[:.]))/u.test(after) || /^\p{Lu}{4,}/u.test(rest);
        const sub = ['recom', 'orders', 'labs', 'mother', 'consent'].includes(h.type);
        // Подразделы внутри осмотра («Назначения:», «Анализы:») остаются полями записи, если это не отдельный заголовок.
        const alone = !after.replace(DECOR, '') || (!sub && !bare(after)) || /^\p{Lu}{4,}/u.test(rest) || /^(?:лист|врачебн|дәрігер|результат|лаборатор|зертхан|информ|ақпарат)/iu.test(rest);
        if (titleLike && (!sub || alone || !DIARY_SECTION.has(section) || h.type === 'mother')) { type = h.type; headEnd = p + hm.length; }
        if (h.type === 'consent' && !/^(?:информ|добров|соглас|ақпарат|ерікті|келісім)/iu.test(rest)) type = null;
        if (type === 'diary' && !d && !t && /^(?:леч|деж|кезекші|емдеуші)/iu.test(rest)) type = null; // это подпись врача, а не запись
        // «Осмотр лечащего врача при поступлении» — первичный осмотр, как бы ни был назван врач
        if (type === 'diary' && /^[^\n.:]{0,80}(?:при\s+поступлении|в\s+при[её]мн|қабылдау\s+бөлім|түскен\s+кез)/iu.test(rest)) type = 'adm';
        if (type === 'diary' && !d && !t && cur.date && /^осмотр\s*:/iu.test(rest)) type = null; // «Осмотр: …» — объективные данные внутри той же записи
        if (['mother', 'newborn'].includes(type) && !d && cur.date && (cur.type === 'adm' || (cur.type === 'diary' && !records.some(r => r.type === 'diary' && r.date)))) type = null;
        if (type === 'mother' && section === 'adm' && !alone) type = null; // «Анасы: …», «Анамнез матери: …» внутри осмотра — поле осмотра
        if (type === 'recom' && (section === 'epi' || section === 'cons' || section === 'consult')) type = null; // рекомендации — поле эпикриза
        if (type === 'labs' && section === 'epi' && !/^\p{Lu}{4,}/u.test(rest)) type = null;
        // Внутри эпикриза «Операция 13.10.2026 — …», «Консультация невролога» — содержание эпикриза, а не отдельный документ
        if (['epi', 'deathEpi'].includes(section) && type && !['pathology', 'epi', 'deathEpi', 'stageEpi'].includes(type) && !/^(?:протокол|лист)/iu.test(rest) && !/^\p{Lu}{4,}/u.test(rest) && !alone && !closed) type = null;
        if (type === 'pathology' && /^\s*\p{L}*\s*диагноз/iu.test(rest) === false && section === 'pathology') type = null;
      }
      // Заголовок, где название стоит не первым: «НЕВРОЛОГТЫҢ АЛҒАШҚЫ ҚАРАУЫ, 18.02», «БАСТАПҚЫ ҚАРАУ / ПЕРВИЧНЫЙ ОСМОТР», «Послеродовой дневник»
      if (!type && rest.trim().length <= 120 && (!/[.;,]\s*$/.test(rest) || d)) {
        for (const part of rest.split(/\s+\/\s+|\s\|\s/)) { const z = bare(part), q = z.split(' '); if (!z || q.length > 7) continue;
          const x = HEADS.find(k => !['passport', 'mother', 'newborn', 'consent', 'consult', 'recom'].includes(k.type) && [0, 1, 2].some(i => { const s = q.slice(i).join(' '), m = k.re.exec(s); return m && !/^\p{Ll}/u.test(part.trim()) && s.slice(m[0].length).trim().split(' ').filter(Boolean).length <= 1 && !(m[0].length < 5 || /^\p{L}/u.test(s.slice(m[0].length))); }));
          if (x && !(['epi', 'deathEpi'].includes(section) && !closed && !/^\p{Lu}{4,}/u.test(rest) && !['epi', 'deathEpi', 'pathology'].includes(x.type)) && !(x.type === 'labs' && DIARY_SECTION.has(section) && !/^\p{Lu}{4,}/u.test(rest) && /:\s*$/.test(rest))) { type = x.type; headEnd = p + rest.trimEnd().length; if (type === 'diary' && !d && !t && /қарау|осмотр/iu.test(z) && /при\s+поступлении|қабылдау/iu.test(z)) type = 'adm'; break; } }
      }
      if (d && t && (!type || type === 'diary') && !['epi', 'deathEpi', 'orders'].includes(section)) { const z = rest.slice(0, 110), f = FINDING.exec(z), a = ANY.find(x => x.re.test(f ? z.slice(0, f.index) : z)); if (a) type = a.type; }
      if (closed && d && !type && (examLike(rest.slice(0, 250)) || FINDING.test(rest.slice(0, 120))) && !LABSTART.test(rest)) type = 'diary';
      const lab = d && !h && LABSTART.test(rest) && !examLike(rest.slice(0, 300));
      if (d && !type && !lab && !(t && section === 'diary') && orderLike(rest.slice(0, 260))) { if (!['orders', 'epi', 'deathEpi', 'recom'].includes(section) || closed) type = 'orders'; else continue; }
      if (!type && lab) { if (!['labs', 'epi', 'deathEpi', 'orders'].includes(section)) type = 'labs'; else continue; }
      // Дата стоит строкой ниже заголовка: «ПРОТОКОЛ ОПЕРАЦИИ № 611 ⏎ 14.09.2026, начало 18.50» — это одна запись
      if (!type && d && BARE.has(cur.type) && !cur.date && /^[\s№\d:.,/\-–—]*$/u.test(text.slice(cur.headEnd, ln.start))) { cur.date = d; cur.time = t; seenDay = true; continue; }
      if (!type && d && (DIARY_SECTION.has(section) || STATE.test(rest.slice(0, 160))) && !['labs', 'orders', 'epi', 'mother', 'obs'].includes(section)) type = 'diary';
      // «16.06.2026, результаты. ОАК…», «Запись 4 | лаборатория» — раздел анализов; «10.03.2026 дневник невролога» — дневник
      if ((type === 'diary' || (!type && d)) && /^[\s:;|.,–—-]*(?:запись\s*№?\s*\d+\s*[|.:–—-]\s*)?(?:результаты(?!\s+(?:осмотр|консил))|лаборатори|данные\s+(?:лаборатор|обследован)|(?:лабораторн|инструментальн)\p{L}*\s+(?:и\s+\p{L}+\s+)?(?:данны|исследов|обследов))/iu.test(rest)) type = 'labs';
      if (!type && d && /^\s*(?:дневник|күнделік)(?!\p{L}*\s+(?:наблюдени|питани))/iu.test(rest)) type = 'diary';
      if (!type && d && ['labs', 'orders'].includes(section) && (/^(?:состояни|сост\.|жалоб|дневник|самочувств|осмотр|в\s+сознании|жағдай|шағым)/iu.test(rest) || ((section === 'labs' || t) && examLike(rest.slice(0, 250))))) type = 'diary';
      if (!type && !d && t && section === 'diary' && STATE.test(rest.slice(0, 160)) && seenDay) type = 'diary';
      if (type === 'head' && !d && !t && cur && cur.type !== 'passport' && /^\s*(?:осмотрен\p{L}*\s+(?:совместно|с\s+зав)|совместн\p{L}*\s+(?:осмотр|обход)|(?:осмотр|обход)\s+совместн)/iu.test(rest)) continue;
      if (['cons', 'transf'].includes(type) && !d && /^[^:\n]{0,40}[:–—-]?\s*(?:не\s+(?:провод|требов|показан|назнач)|жүргізілме|в\s+(?:19|20)\d\d)/iu.test(rest)) continue;
      if (!type) continue;
      open({ type, start: ln.start + (raw.length - raw.trimStart().length), headEnd, date: d || null, time: t || null, end: null });
      section = type; if (d) seenDay = true;
    }
    cur.end = text.length; if (text.slice(cur.start).trim()) records.push(cur);

    const NOT_REC = /(?<!\p{L})(?:рожден\p{L}*|поступ\p{L}*|госпитализ\p{L}*|выписк\p{L}*|туған|туылған|түскен|шығарыл\p{L}*|роды|родил\p{L}*|анализ\p{L}*|посев\p{L}*|ОАК|БАК|УЗИ|с|менструац\p{L}*|операци\p{L}*\s+от)(?!\p{L})[^\n\d]{0,25}$/iu;
    for (const r of records) {
      r.text = text.slice(r.start, r.end);
      if (!r.date) {
        const lim = Math.min(r.end, r.start + 260);
        for (const d of datesIn(r.start, lim)) {
          if (!d.valid) continue;
          const before = text.slice(r.start, d.start);
          const near = d.start - r.headEnd <= 45 && !/\n.*\n.*\n/.test(before);
          const labelled = /(?:дата|күні|осмотр\p{L}*|қара\p{L}*|от|установлен\p{L}*|проведен\p{L}*|собран\p{L}*|начал\p{L}*|выписан\p{L}*|смерт\p{L}*)[^\n\d]{0,30}$/iu.test(before);
          if ((near || labelled) && !(NOT_REC.test(before.slice(-40)) && !(['epi', 'adm'].includes(r.type) && /(?:поступ|түскен|госпитализ|выписк|шығарыл)/iu.test(before.slice(-40)) && ((r.type === 'adm') === /(?:поступ|түскен|госпитализ)/iu.test(before.slice(-40)))))) { r.date = d; break; }
        }
      }
      if (r.date && !r.time) {
        const t = times.find(x => x.start >= r.date.end && x.start < r.end && x.start - r.date.end <= 40 && !/\n.*\n/.test(text.slice(r.date.end, x.start)) && !/(?:поступ|рожд|операци|смерт)\p{L}*[^\n]{0,20}$/iu.test(text.slice(r.date.end, x.start)))
          || times.find(x => x.end <= r.date.start && r.date.start - x.end <= 6 && x.start >= r.start);
        if (t) r.time = t;
      }
      if (!r.date && r.time && lastDate) { // запись только со временем внутри дневника: дата предыдущей, после полуночи — следующий день
        r.inheritedDate = true; r.day = lastDay + (lastTime !== null && r.time.min < lastTime - 360 ? 1 : 0);
      } else r.day = r.date ? r.date.day : null;
      if (r.day !== null) { lastDate = r.date || lastDate; lastDay = r.day; if (r.time) lastTime = r.time.min; }
      r.fields = fieldsOf(text, r);
      if (r.type === 'diary' && !text.slice(r.headEnd, r.end).replace(/^\s*\/[^\n]*/, '').replace(/[\s:.–—-]/g, '')) r.type = 'section'; // заголовок раздела без содержания
    }

    // Первичный осмотр мог быть озаглавлен иначе: узнаём его по содержанию — жалобы, анамнез, объективные данные, план
    if (!records.some(r => r.type === 'adm')) { const KEY = ['complaints', 'morbi', 'vitae', 'allergy', 'objective', 'mother', 'planExam', 'planTreat', 'planBoth'], r = records.find(x => x.date && ['diary', 'consult'].includes(x.type) && new Set(x.fields.map(f => f.name).filter(n => KEY.includes(n))).size >= 4); if (r) r.type = 'adm'; }

    const recAt = pos => records.find(r => pos >= r.start && pos < r.end) || null;
    const fieldAt = pos => { const r = recAt(pos); if (!r) return null; let f = null; for (const x of r.fields) if (x.start <= pos) f = x; return f && pos < f.end ? f : null; };
    const lineStart = pos => text.lastIndexOf('\n', pos - 1) + 1;
    const lineEnd = pos => { const i = text.indexOf('\n', pos); return i < 0 ? text.length : i; };
    const isMother = pos => {
      const r = recAt(pos); if (r && r.type === 'mother') { const f = fieldAt(pos); if (!f || f.name === 'mother' || f.name === 'dx') return true; }
      const f = fieldAt(pos); if (f && f.name === 'mother') return true;
      const pre = text.slice(lineStart(pos), pos); let last = -1, child = -1;
      for (const m of all(new RegExp(T.MOTHER.source, 'giu'), pre)) last = m.index;
      for (const m of all(/(?:реб[её]н\p{L}*|новорожд\p{L}*|мальчик\p{L}*|девочк\p{L}*|нәресте\p{L}*|бала\p{L}*|пациент\p{L}*)/giu, pre)) child = m.index;
      return last >= 0 && last > child;
    };
    const model = { text, dates, times, records, datesIn, timesIn, recAt, fieldAt, isMother, lineStart, lineEnd, diaryLike: DIARYLIKE };
    model.facts = facts(model);
    return model;
  }

  function fieldsOf(text, r) {
    const out = [], body = text.slice(r.start, r.end);
    const at = new Set([Math.max(0, Math.min(r.headEnd, r.end) - r.start)]);
    for (const m of all(/(?:\n|[.;:|]\s+|^)(?=[^\S\n]*[\p{L}\d])/gu, body)) at.add(m.index + m[0].length);
    for (const p0 of [...at].sort((a, b) => a - b)) {
      let p = p0; const lead = /^[\s:.\-–—|,]*(?:\d{1,2}[.)]\s+)?/u.exec(body.slice(p))[0].length; p += lead;
      const rest = body.slice(p, p + 120);
      for (const f of FIELDS) { const m = f.re.exec(rest); if (m) {
        if (out.length && out[out.length - 1].start === r.start + p) break;
        out.push({ name: f.name, start: r.start + p, labelEnd: r.start + p + m[0].length, label: m[0] }); break; } }
    }
    for (let i = 0; i < out.length; i++) out[i].end = i + 1 < out.length ? out[i + 1].start : r.end;
    return out;
  }

  // ── Факты ────────────────────────────────────────────────────────────────────
  const EVENTS = {
    birth: '(?:дата|время|дата\\s+и\\s+время)\\s+рождения|рождение(?=\\s*[:|;])|род(?:ился|илась|илось)|род\\.(?=\\s*\\d)|д\\/р|д\\.?\\s?р\\.|г\\.\\s?р\\.|туған\\s+(?:күні|уақыты)|туылған\\s+(?:күні)?|дүниеге\\s+келген',
    admission: '(?:дата|время)(?:\\s+и\\s+время)?\\s+(?:поступления|госпитализации)|пост\\.(?=\\s*\\d)|госпитализация(?=\\s*[:|;]?\\s*\\d)|поступил\\p{L}*|госпитализирован\\p{L}*|(?:дата\\s+)?поступлени[ея]|түсті(?=\\s*:)|қабылданды(?=\\s*:)|түскен\\s+(?:күні|уақыты)(?:\\s+(?:мен|және)\\s+\\p{L}+)?|жатқызылған\\s+(?:күні)?|ауруханаға\\s+түс\\p{L}*',
    discharge: '(?:дата|время)(?:\\s+и\\s+время)?\\s+выписки|выписан\\p{L}*|выписка(?=\\s*[:|;–-]?\\s*\\d)|шығарыл\\p{L}*\\s+(?:күні)?|шығару\\s+күні|(?:шыққан|ауыстырылған)\\s+(?:күні|уақыты)|шықты(?=\\s*:)|выбыл\\p{L}*|переведен\\p{L}*(?=\\s*:?\\s*\\d)|дата\\s+перевода',
    death: '(?:дата|время)(?:\\s+и\\s+время)?\\s+(?:наступления\\s+)?(?:биологической\\s+)?смерти|(?:констатирован\\p{L}*\\s+)(?:биологическ\\p{L}*\\s+)?смерть|(?:биологическ\\p{L}*\\s+)?смерть\\s+(?:констатирован\\p{L}*|наступил\\p{L}*)|умер(?:ла|ло)?|скончал\\p{L}*|қайтыс\\s+бол\\p{L}*(?:\\s+уақыты|\\s+күні)?|өлім\\p{L}*\\s+(?:уақыты|анықталды)',
  };
  function facts(M) {
    const { text } = M, out = {};
    for (const [k, src] of Object.entries(EVENTS)) {
      out[k] = [];
      for (const m of all(word(src), text)) {
        const s = m.index, e = s + m[0].length, end = Math.min(M.lineEnd(e), e + 70);
        // между меткой и датой не должно быть другой метки события
        let d = M.datesIn(e, Math.min(text.length, end + 1))[0] || (/^\s*:?\s*$/.test(text.slice(e, M.lineEnd(e))) ? M.datesIn(e, Math.min(text.length, e + 40))[0] : null);
        if (d && new RegExp(Object.entries(EVENTS).filter(([x]) => x !== k).map(([, v]) => v).join('|') + '|анализ|посев|операци|планир|прошл|предыдущ|ранее|туберкул|следующ|мат(?:ери|ь)(?!\\p{L})|отц|отец|реб[её]нк|плода|супруг|муж', 'iu').test(text.slice(e, d.start))) d = null;
        const tm = d ? M.times.find(t => t.start >= d.end && t.start - d.end <= 22 && !/[\n;]/.test(text.slice(d.end, t.start)) && !/(?:осмотр|выписк|поступ)/iu.test(text.slice(d.end, t.start))) || M.times.find(t => t.start >= e && t.end <= d.start) : M.times.find(t => t.start >= e && t.start - e <= 24 && !/[\n;.]/.test(text.slice(e, t.start)));
        if (!d && k !== 'death') continue; if (!d && !tm) continue;
        if (T.negated(text, s, e) && k !== 'birth') continue;
        const before = text.slice(Math.max(M.lineStart(s), s - 60), s);
        if (k === 'admission' && (/(?:ранее|предыдущ|прошл\p{L}*|повторно\s+в|до\s+этого|предшеств|в\s+анамнезе|бұрын)[^.;]{0,60}[.;:]?\s*(?:дата\s+)?$|(?:прошл|предыдущ|предшеств)\p{L}*\s+госпитализ[^\n]*$/iu.test(text.slice(M.lineStart(s), s)) || /^\s*(?:в|во)\s+[^\n\d]{0,40}отделение/iu.test(text.slice(e, e + 60)) || /^(?:[^\n]{0,60})(?:ранее|в\s+роддом)/iu.test(text.slice(e, d ? d.start : e)))) continue;
        if (k === 'discharge' && /(?:планир|после|предыдущ|прошл|ранее|при\s+предыдущ|до\s+)[^.;]*$/iu.test(before) || /(?:прошл|предыдущ|предшеств)\p{L}*\s+госпитализ[^\n]*$/iu.test(text.slice(M.lineStart(s), s))) continue;
        const f = M.fieldAt(s), anam = f && ['morbi', 'vitae'].includes(f.name);
        if (d && !d.valid) { out[k].push({ start: s, end: d.end, date: d, day: null, time: tm || null, invalid: true, mother: M.isMother(s) }); continue; }
        const mother = M.isMother(s) || (k === 'birth' && /^[^\n]{0,30}(?:отца|матери|реб[её]нка|супруг|мужа|плода|новорожд)/iu.test(text.slice(s, d ? d.start : e)) && !/реб[её]нка|новорожд|плода/iu.test(text.slice(0, 200))) || (k === 'birth' && /(?:мат|ана)/iu.test(before) && T.MOTHER.test(before));
        out[k].push({ start: s, end: tm && tm.start > (d ? d.end : 0) ? tm.end : (d ? d.end : tm.end), date: d || null, day: d ? d.day : null, time: tm || null, mother, anam });
      }
    }
    // Казахский порядок слов: «11.02.2026 күні … түсті», «13.02.2026 күні шығарылды»
    for (const d of M.dates) { if (!d.valid) continue; const q = /^\s*(?:ж\.\s*)?(?:күні|жылы)[^.;\n\d]{0,45}?(?<!\p{L})(түсті|түскен|жатқызылды|шығарылды|шықты|қайтыс\s+болды)(?!\p{L})/iu.exec(text.slice(d.end, d.end + 80)); if (!q) continue;
      const k = /^(?:түс|жат)/iu.test(q[1]) ? 'admission' : /^ш/iu.test(q[1]) ? 'discharge' : 'death', f = M.fieldAt(d.start);
      if (out[k].some(x => x.date === d)) continue; out[k].push({ start: d.start, end: d.end + q[0].length, date: d, day: d.day, time: null, mother: M.isMother(d.start), anam: !!f && ['morbi', 'vitae'].includes(f.name) }); }
    // «Находился на лечении с 05.03.2026 по 12.03.2026»
    for (const m of all(/(?:наход\p{L}*|лечен\p{L}*|пребыван\p{L}*|срок\p{L}*|период\p{L}*|госпитализац\p{L}*|емдел\p{L}*)[^\n.;]{0,60}?(?:с|:)\s*(?=\d)/giu, text)) {
      const e = m.index + m[0].length, ds = M.datesIn(e, Math.min(text.length, e + 40)).filter(d => d.valid);
      if (ds.length >= 2 && ds[0].start - e <= 2 && /^\s*(?:г\.?|года?)?[\s,]*(?:(?:в\s+)?\d{1,2}[:.]\d{2}\s*)?(?:по|до|–|—|-)\s*$/iu.test(text.slice(ds[0].end, ds[1].start)) && !/(?:перелив|антиб|ранее|прошл|предыдущ|курс|фототерап|ИВЛ)/iu.test(text.slice(M.lineStart(m.index), e))) {
        const f = M.fieldAt(m.index); if (f && ['morbi', 'vitae', 'mother'].includes(f.name)) continue;
        out.admission.push({ start: m.index, end: ds[0].end, date: ds[0], day: ds[0].day, time: null, mother: M.isMother(m.index) });
        out.discharge.push({ start: m.index, end: ds[1].end, date: ds[1], day: ds[1].day, time: null, mother: M.isMother(m.index) });
      }
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => a.start - b.start);
    const own = (k, pref) => { const l = out[k].filter(x => !x.mother && !x.anam && x.day !== null); return (pref && l.find(x => pref.test(text.slice(x.start, x.end)))) || l[0] || out[k].find(x => !x.mother && x.day !== null) || null; };
    out.adm = own('admission', /дата|күні|время/iu); out.dis = own('discharge', /дата|күні/iu); out.dea = own('death'); out.born = own('birth', /дата|күні|рожд/iu);
    if (!out.dea) out.deaTime = out.death.find(x => x.time) || null;
    return out;
  }
  return { build, HEADS, FIELDS };
}));
