/* Антидефект — точка входа для Node: ядро со всеми правилами. В браузере файлы подключаются в том же порядке. */
'use strict';
const E = require('./engine.js');
require('./rules-dates.js'); require('./rules-records.js'); require('./rules-consistency.js'); require('./rules-meds.js');
module.exports = E;
