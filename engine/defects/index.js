/* Антидефект — точка входа для Node: ядро со всеми правилами. В браузере файлы подключаются в том же порядке. */
'use strict';
const E = require('./engine.js');
for (const f of ['./rules-dates.js', './rules-records.js', './rules-consistency.js', './rules-meds.js']) require(f);
module.exports = E;
