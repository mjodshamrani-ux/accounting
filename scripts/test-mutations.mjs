// Deliberate accounting faults must be caught by assertion failures in the real
// regression suite. Every mutant runs in a disposable copy; source is untouched.
import {
  cp,
  symlink,
  readFile,
  writeFile,
  rm,
  mkdir,
  readdir,
  lstat,
  rmdir,
} from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { completedSuccessfully, isAssertionKill, createPrivateTree, removePrivateTree } from './mutation-runner-support.mjs';

const root = resolve(import.meta.dirname, '..');
const tests = [
  'tests/reconciliation-integrity.test.ts',
  'tests/currency-display-guard.test.ts',
  'tests/ordinary-excel.test.ts',
  'tests/excel-display-facts.test.ts',
  'tests/declared-csv-delimiter.test.ts',
  'tests/bank.test.ts',
  'tests/ar.test.ts',
  'tests/gl-tb.test.ts',
  'tests/allocation.test.ts',
  'tests/clearing.test.ts',
  'tests/explanation-evidence.test.ts',
  'tests/unknown-credit-role.test.ts',
  'tests/related-invoice-roles.test.ts',
  'tests/typed-short-documents.test.ts',
  'tests/core.test.ts',
  'tests/pdf-stream-integrity.test.ts',
  'tests/visual-boundary.test.ts',
  'tests/visual-png.test.ts',
  'tests/visual-review.test.ts',
  'tests/visual-region.test.ts',
  'tests/visual-table.test.ts',
  'tests/visual-accounting-source.test.ts',
  'tests/visual-split-source.test.ts',
  'tests/review-effort.test.ts',
  'tests/reliability.test.ts',
  'tests/assistant-adversarial.test.ts',
  'tests/supplier-layouts.test.ts',
  'tests/excel-import-regression.test.ts',
  'tests/import-selection.test.ts',
  'tests/hidden-sheets.test.ts',
  'tests/company-templates.test.ts',
  'tests/printed-document.test.ts',
  'tests/statement-shapes.test.ts',
  'tests/statement-columns.test.ts',
  'tests/statement-sides.test.ts',
  'tests/statement-lines.test.ts',
  'tests/statement-opening.test.ts',
  'tests/statement-above-balance.test.ts',
  'tests/stated-balance.test.ts',
  'tests/numbered-column.test.ts',
  'tests/lone-rows.test.ts',
  'tests/settlement.test.ts',
  'tests/learned-numbering.test.ts',
  'tests/balance-witness.test.ts',
  'tests/witness-offer.test.ts',
  'tests/left-out-lines.test.ts',
  'tests/statement-totals.test.ts',
  'tests/same-number.test.ts',
  'tests/printed-document-match.test.ts',
  'tests/difference-level.test.ts',
  'tests/accepted-difference.test.ts',
  'tests/objection.test.ts',
  'tests/session-lock.test.ts',
  'tests/pdf-adversarial.test.ts',
  'tests/ordinary-statements.test.ts',
  'tests/simplicity-safety.test.ts',
  'tests/statement-direction.test.ts',
  'tests/xlsx-namespaces.test.ts',
  'tests/pdf-column-suggestions.test.ts',
  'tests/layout-inference-audit.test.ts',
  'tests/xlsx-diversity-audit.test.ts',
  'tests/pdf-diversity-audit.test.ts',
  'tests/matching-diversity-audit.test.ts',
  'tests/ai-evidence-boundary.test.ts',
  'tests/import-proposals.test.ts',
  'tests/local-ai-context.test.ts',
  'tests/reliability-import-045.test.ts',
  'tests/reliability-core-045.test.ts',
  'tests/reliability-scope-045.test.ts',
  'tests/reliability-groups-046.test.ts',
  'tests/template-session-046.test.ts',
  'tests/input-readiness-046.test.ts',
  'tests/format-choice-provenance-047.test.ts',
  'tests/ambiguity-gate-acceptance-047.test.ts',
  'tests/hard-cases.test.ts',
  'tests/same-source.test.ts',
  'tests/reference-interactions.test.ts',
  'tests/reference-resolution.test.ts',
  'tests/payment-components.test.ts',
  'tests/p2-group-lifecycle.test.ts',
  'tests/unmapped-reference.test.ts',
  'tests/pdf-composite.test.ts',
  'tests/pdf-paint-order.test.ts',
  'tests/pdf-capacity-guards.test.ts',
  'tests/partial-format.test.ts',
  'tests/localized-read-errors.test.ts',
  'tests/partial-result-lifecycle.test.ts',
  'tests/excluded-source-integrity.test.ts',
  'tests/layered-xlsx-headers.test.ts',
  'tests/payment-missing-identity-review.test.ts',
  'tests/pdf-wrapped-reference.test.ts',
  'tests/pdf-header-separators.test.ts',
  'tests/pdf-arabic-supplier-lines.test.ts',
  'tests/pdf-column-proposals.test.ts',
  'tests/ar-statement-pdf.test.ts',
  'tests/ar-statement-match.test.ts',
  'tests/ar-statement-lifecycle.test.ts',
  'tests/amount-marks.test.ts',
  'tests/value-shapes.test.ts',
  'tests/non-movement.test.ts',
  'tests/pair-evidence.test.ts',
  'tests/text-file.test.ts',
  'tests/prepare-table.test.ts',
  'tests/payroll.test.ts',
  'tests/document-codes.test.ts',
  'tests/payment-gateway-batches.test.ts',
  'tests/scope-inference.test.ts',
];
const mutations = [
  {"name": "m67-codes-ask-about-balances", "file": "lib/reconciliation/document-codes.ts", "changes": [["if (summaryLabel.test(normalizeHeaderLabel(code))) continue;", ""]]},
  {"name": "m67-balance-ignores-sign", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["value: stated.value * mapping.multiplier || 0,", "value: stated.value,"]]},
  {"name": "m67-nonmove-dated-closing-unproven", "file": "lib/reconciliation/non-movement.ts", "changes": [["      closing.test(normalizeHeaderLabel(words[0])) &&\n", ""]]},
  {"name": "m67-payroll-post-after-pay", "file": "lib/reconciliation/payroll.ts", "changes": [["periodStart <= posting && posting <= paid", "periodStart <= posting"]]},
  {"name": "m67-codes-guess-usual", "file": "lib/reconciliation/document-codes.ts", "changes": [["return STATED_DOCUMENT_TYPES.includes(role) ? role : undefined;", "return role;"]]},
  {"name": "m67-codes-any-heading", "file": "lib/reconciliation/document-codes.ts", "changes": [["stated.header !== header ||", "false ||"]]},
  {"name": "m67-codes-list-known-labels", "file": "lib/reconciliation/document-codes.ts", "changes": [["!labelledDocumentType(code)", "true"]]},
  {"name": "m67-codes-list-undated-lines", "file": "lib/reconciliation/document-codes.ts", "changes": [["if (!code || !(row[mapping.date] ?? '').trim()) continue;", "if (!code) continue;"]]},
  {"name": "m67-codes-template-carries-meaning", "file": "lib/reconciliation/mapping-template.ts", "changes": [["    documentTypes: undefined,\n", ""]]},
  {"name": "m67-group-name-below-first", "file": "lib/reconciliation/core.ts", "changes": [["rn > first ||", "false ||"]]},
  {"name": "m67-group-foreign-total", "file": "lib/reconciliation/core.ts", "changes": [["(total && identityKey(total) !== identityKey(cell(heading)))", "false"]]},
  {"name": "m67-group-second-name", "file": "lib/reconciliation/core.ts", "changes": [["if (total === value || (total && ", "if ((total !== value && total && "]]},
  {"name": "m67-direction-reversed-pair", "file": "lib/reconciliation/pair-evidence.ts", "changes": [["if (opposite >= 2 && opposite > same)", "if (false)"]]},
  {"name": "m67-direction-one-row-is-enough", "file": "lib/reconciliation/pair-evidence.ts", "changes": [["opposite >= 2 &&", "opposite >= 1 &&"]]},
  {"name": "m67-internal-number-known", "file": "lib/reconciliation/pair-evidence.ts", "changes": [["if (own.some((t) => known.has(identity(t.documentReference)))) return false;", ""]]},
  {"name": "m67-internal-number-minority", "file": "lib/reconciliation/pair-evidence.ts", "changes": [["return named.length * 2 > own.length;", "return true;"]]},
  {"name": "m67-nonmove-total-unproven", "file": "lib/reconciliation/non-movement.ts", "changes": [["(several(count) &&\n            (same(line.amounts!, before) ||\n              same(line.amounts!, add(before, opened)))) ||", "several(count) ||"]]},
  {"name": "m67-nonmove-closing-unproven", "file": "lib/reconciliation/non-movement.ts", "changes": [["if (size(value) === size(net(all)))", "if (true)"]]},
  {"name": "m67-nonmove-two-headings", "file": "lib/reconciliation/non-movement.ts", "changes": [["else if (at < first && headings.length === 1)", "else if (at < first)"]]},
  {"name": "m67-nonmove-single-by-chance", "file": "lib/reconciliation/non-movement.ts", "changes": [["n > 1 || (n === 1 && labels.some((label) => totalWords.test(label)))", "n >= 1"]]},
  {"name": "m67-text-guess-arabic", "file": "lib/reconciliation/text-file.ts", "changes": [["return header ? arabic : undefined;", "return arabic;"]]},
  {"name": "m67-prepare-total-by-word", "file": "lib/reconciliation/prepare-table.ts", "changes": [["        stated.length &&\n        out.rows.length > 1 &&\n        (equals(sinceStart) || equals(sums))", "        stated.length &&\n        out.rows.length > 1"]]},
  {"name": "m67-prepare-ambiguous-format", "file": "lib/reconciliation/prepare-table.ts", "changes": [["proven:\n        candidates.length > 0 &&\n        readable.every((r) =>\n          candidates.every((f) => r[formats.indexOf(f)] === r[first]),\n        ),", "proven: candidates.length > 0,"]]},
  {"name": "m67-prepare-foreign-currency", "file": "lib/reconciliation/prepare-table.ts", "changes": [["if (stated.currency && currency && stated.currency !== currency)", "if (false)"]]},
  {"name": "m67-prepare-unknown-word", "file": "lib/reconciliation/prepare-table.ts", "changes": [["if (options && value && !options.includes(value))", "if (false)"]]},
  {"name": "m67-prepare-unstated-field", "file": "lib/reconciliation/prepare-table.ts", "changes": [["? !Object.hasOwn(choice.constants, field.name)", "? false"]]},
  {"name": "m67-batches-early-credit", "file": "lib/reconciliation/payment-gateway-batches.ts", "changes": [["return date && p.credit!.valueDate < date", "return date && p.credit!.valueDate > date"]]},
  {"name": "excel65-part-namespace", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["return tag.uri === own;", "return OFFICE.has(tag.uri);"]]},
  {"name": "excel65-styles-elsewhere", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["if (kind === 'styles' && path !== 'xl/styles.xml')", "if (false)"]]},
  {"name": "excel65-negative-unsigned", "file": "lib/reconciliation/io.ts", "changes": [["value < 0 && numberFormatSections(format).length > 1;", "false;"]]},
  {"name": "excel65-text-part-for-number", "file": "lib/reconciliation/scope-labels.ts", "changes": [["const numbers = numberFormatSections(format).length;", "const numbers = sections.length;"]]},
  {"name": "excel65-two-colours", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["argb: !second && colors", "argb: colors"]]},
  {"name": "excel65-unapplied-currency", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["          taken &&\n", "          false &&\n"]]},
  {"name": "excel65-white-day", "file": "lib/reconciliation/io.ts", "changes": [["value instanceof Date ? 1 : value,", "value,"]]},
  {"name": "excel65-written-day", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (!dayFormat(format)) fail();\n          continue;", "continue;"]]},
  {"name": "excel65-extension-sibling", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["extension.at(-1) === 'ext' &&", "extension.length === 2 && false &&"]]},
  {"name": "excel65-note-layer-elsewhere", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["/\\.vml$/i.test(attrs.Target)", "true"]]},
  {"name": "excel65-merge-width", "file": "lib/reconciliation/io.ts", "changes": [["if (right > lastFilled) lastFilled = right;", ""]]},
  {"name": "excel65-language-tag-text", "file": "lib/reconciliation/io.ts", "changes": [["|\\[\\$-[^\\]]*\\]/gu", "/gu"]]},
  {"name": "excel65-fixed-space", "file": "lib/reconciliation/io.ts", "changes": [["_.|\\*[ \\u00a0]/gu, '');\n", "_.|\\* /gu, '');\n"]]},
  {"name": "excel65-foreign-attribute", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["if (!a.uri) own[a.local] = a.value;", "if (!RELATIONSHIPS.includes(a.uri)) own[a.local] = a.value;"]]},
  {"name": "excel65-foreign-tag", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["if (foreign || !isOwn(tag)) foreign++;", "if (foreign) foreign++;"]]},
  {"name": "excel65-foreign-1904", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["isOwn(tag) ? tag.local : `{${tag.uri}}${tag.local}`", "tag.local"]]},
  {"name": "excel65-unapplied-own-font", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["[rawStyles[i], ownStyles[i]]", "[rawStyles[i]]"]]},
  {"name": "excel65-column-look", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["info?.columnStyles.get(column), 0]", "0]"]]},
  {"name": "excel65-text-section", "file": "lib/reconciliation/xlsx-display.ts", "changes": [[": textFormatSection(format ?? '');", ": undefined;"]]},
  {"name": "excel65-text-format-short", "file": "lib/reconciliation/scope-labels.ts", "changes": [["return sections.length > 3 || holdsText(last) ? last : undefined;", "return sections.length > 3 ? last : undefined;"]]},
  {"name": "excel65-number-repeat", "file": "lib/reconciliation/io.ts", "changes": [["_.|\\*[ \\u00a0]/gu, '');\n", "_.|\\*./gu, '');\n"]]},
  {"name": "excel65-text-repeat", "file": "lib/reconciliation/io.ts", "changes": [["/_.|\\*[ \\u00a0]|\\\\ |", "/_.|\\*.|\\\\ |"]]},
  {"name": "excel65-minus-after", "file": "lib/reconciliation/io.ts", "changes": [["else if (section.endsWith('-')) section = section.slice(0, -1);", ""]]},
  {"name": "excel65-pattern-colours", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["(fill.pattern === 'gray125' && !fill.fgColor && !fill.bgColor)", "fill.pattern === 'gray125'"]]},
  {"name": "excel65-contrast-low", "file": "lib/reconciliation/xlsx-display.ts", "changes": [[">= 2.4;", ">= 1.2;"]]},
  {"name": "excel65-contrast-high", "file": "lib/reconciliation/xlsx-display.ts", "changes": [[">= 2.4;", ">= 3;"]]},
  {"name": "excel65-theme-transform", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["            theme[slot] = '[unsupported]';", "            void slot;"]]},
  {"name": "excel65-theme-part", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["if (kind === 'theme') themePath = path;", "if (kind === 'theme') void path;"]]},
  {"name": "excel65-dark-table", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["/TableStyleDark/i.test(await table.async('string'))", "false"]]},
  {"name": "excel65-system-time", "file": "lib/reconciliation/amount-display.ts", "changes": [["(?!f[48]00)", ""]]},
  {"name": "excel65-day-rounding", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["Date.parse(text!) / 864e5 + 25569 !== Math.floor(n)", "false"]]},
  {"name": "excel65-day-1900", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["n < 61 ||", "false ||"]]},
  {"name": "excel65-deep-indent", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["Number(a.indent ?? 0) > 15", "false"]]},
  {"name": "excel65-crossed-cell", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["style.crossed ||", "false ||"]]},
  {"name": "excel65-sign-charset", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["font?.charset === SIGN_CHARSET ||", "false ||"]]},
  {"name": "excel65-extension-content", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (extension.at(-1) === 'ext' && tag.local !== 'dataValidations') fail();", ""]]},
  {"name": "excel65-hidden-table-column", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["!(Number(a.min) > width)", "!(Number(a.min) > 0)"]]},
  {"name": "excel65-gateway-empty-header", "file": "lib/reconciliation/payment-gateway-native.ts", "changes": [["c.row === 1 && c.filled", "c.row === 1"]]},
  {"name": "excel65-field-written-text", "file": "lib/reconciliation/native-fields.ts", "changes": [["['s', 'inlineStr', 'str']", "['s', 'inlineStr']"]]},
  {"name": "excel65-empty-columns-counted", "file": "lib/reconciliation/io.ts", "changes": [["while (columnCount > lastFilled &&", "while (false &&"]]},
  {"name": "excel65-note-layer-ignored", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["EMPTY_LAYER.has(name)", "true"]]},
  {"name": "excel65-no-style-part", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["        numberFormat: 'General',\n      },\n    ];", "        numberFormat: '[unsupported]',\n      },\n    ];"]]},
  {"name": "excel65-repeated-content", "file": "lib/reconciliation/xlsx-display.ts", "changes": [["!displaced.has(index) &&", ""]]},
  {"name": "excel65-visible-font-ignored", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["!display.visible(font, style.fill) ||", "false ||"]]},
  {"name": "excel65-strike-ignored", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["font?.strike ||", "false ||"]]},
  {"name": "excel65-tiny-font-ignored", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["(font?.size ?? 11) < LEAST.font", "false"]]},
  {"name": "excel65-sign-font-ignored", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["SIGN_FONT.test(font?.name ?? '')", "false"]]},
  {"name": "excel65-custom-table-style", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (tag.local === 'tableStyle') fail();", ""]]},
  {"name": "excel65-misleading-number-format", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (!day && !transparentNumericFormat(format, n)) fail();", ""]]},
  {"name": "excel65-day-reading-disagreement", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (text !== undefined && read !== day) fail();", ""]]},
  {"name": "excel65-rounded-number", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["if (options.exactNumbers && rounded) fail();", ""]]},
  {"name": "excel65-comment-overlay", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["    'legacyDrawing',\n", ""]]},
  {"name": "excel65-conditional-overlay", "file": "lib/reconciliation/bank-native-display.ts", "changes": [["    'conditionalFormatting',\n", ""]]},
  {"name": "excel65-bank-exact-numbers", "file": "lib/reconciliation/bank-io.ts", "changes": [["exactNumbers: true", "exactNumbers: false"]]},
  {"name": "excel65-field-money-text", "file": "lib/reconciliation/native-fields.ts", "changes": [["if (!numeric || day || rounded) fail();", "if (day || rounded) fail();"]]},
  {"name": "excel65-field-money-rounded", "file": "lib/reconciliation/native-fields.ts", "changes": [["if (!numeric || day || rounded) fail();", "if (!numeric || day) fail();"]]},
  {"name": "excel65-field-day-fraction", "file": "lib/reconciliation/native-fields.ts", "changes": [["!Number.isSafeInteger(Number(value))", "false"]]},
  {"name": "excel65-field-text-as-day", "file": "lib/reconciliation/native-fields.ts", "changes": [["if (!literal || day) fail();", "if (!literal) fail();"]]},
  {"name": "excel65-field-formula", "file": "lib/reconciliation/native-fields.ts", "changes": [["if (t.local === 'f') fail();", ""]]},
  {"name": "excel65-currency-intercompany", "file": "lib/reconciliation/intercompany.ts", "changes": [["currencyDisplayConflict(sheet, o.row, c, scope.currency)", "false"]]},
  {"name": "excel65-currency-gateway", "file": "lib/reconciliation/payment-gateway.ts", "changes": [["currencyDisplayConflict(f.sheets[0], row, c, scope.currency)", "false"]]},
  {"name": "excel65-currency-financial", "file": "lib/reconciliation/tb-financial.ts", "changes": [["currencyDisplayConflict(sheet, row, c, scope.currency)", "false"]]},
  {"name": "excel65-day-other-calendar", "file": "lib/reconciliation/amount-display.ts", "changes": [["[0-9a-f]{1,4}|en", "[0-9a-f]+|en"]]},
  {"name": "excel65-day-time-part", "file": "lib/reconciliation/amount-display.ts", "changes": [["/^[dmy ,،/.-]+$/", "/^[dmyhs: ,،/.-]+$/"]]},
  {"name": "display65-currency-section-ignored", "file": "lib/reconciliation/scope-labels.ts", "changes": [["if (value === undefined || ", "if (value !== null || "]]},
  {"name": "display65-currency-repeated-sign", "file": "lib/reconciliation/scope-labels.ts", "changes": [["[\\\\*](.)|_.|", "\\\\(.)|[_*].|"]]},
  {"name": "display65-currency-statement-table", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["if ([4, 5, 6].some(", "if ([].some("]]},
  {"name": "display65-currency-statement-balance", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["if ([4, 5, 6].some(", "if ([4, 5].some("]]},
  {"name": "display65-statement-hidden-row", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["...(sheet.hiddenRows.includes(at) ? ['hidden row'] : []),", ""]]},
  {"name": "display65-statement-cell-issue", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["            k < 4 || issue !==", "            false && issue !=="]]},
  {"name": "display65-statement-reference", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["...(sheet.referenceIssues?.[`${at}:4`] ?? []),", ""]]},
  {"name": "display65-statement-typed-decimals", "file": "lib/reconciliation/bank-statement-native.ts", "changes": [["(m[3] ?? '').padEnd(decimals, '0')", "(m[3] ?? '')"]]},
  {"name": "display65-currency-gateway-batches", "file": "lib/reconciliation/payment-gateway-batches.ts", "changes": [["MONEY[side].some((h) =>", "[].some((h) =>"]]},
  {"name": "display65-currency-gateway-batches-net", "file": "lib/reconciliation/payment-gateway-batches.ts", "changes": [["['Gross sales', 'Refunds', 'Fees', 'Net'],\n  ['Amount'],", "['Gross sales', 'Refunds', 'Fees'],\n  ['Amount'],"]]},
  {"name": "display65-cashbook-hidden-row", "file": "lib/reconciliation/bank-statement-match.ts", "changes": [["...(sheet.hiddenRows.includes(at) ? ['hidden row'] : []),", ""]]},
  {"name": "display65-mapped-cashbook-hidden-row", "file": "lib/reconciliation/bank-statement-match.ts", "changes": [["...(sheet.hiddenRows.includes(row) ? ['hidden row'] : []),", ""]]},
  {"name": "display65-ar-rounded", "file": "lib/reconciliation/ar.ts", "changes": [["if (roundedAmountDisplay(sheet, row, r.amount, amount, decimals))", "if (false)"]]},
  {"name": "display65-ar-scope-rounded", "file": "lib/reconciliation/ar-scope-details.ts", "changes": [["roundedAmountDisplay(sheet, row, reading.amount, amount, decimals)", "false"]]},
  {"name": "display65-ar-scope-date-amount", "file": "lib/reconciliation/ar-scope-details.ts", "changes": [["            !native.format &&", "            false &&"]]},
  {"name": "display65-rounded-any-format", "file": "lib/reconciliation/amount-display.ts", "changes": [["        places < decimals &&", "        false &&"]]},
  {"name": "display65-currency-computed-balance", "file": "lib/reconciliation/io.ts", "changes": [["if (typeof value.result === 'number')", "if (false)"]]},
  {"name": "display65-delimiter-guess-when-mixed", "file": "lib/reconciliation/declared-csv-delimiter.ts", "changes": [["if (present !== 1) return ',';", "if (present === 0) return ',';"]]},
  {"name": "display65-delimiter-count-quoted", "file": "lib/reconciliation/declared-csv-delimiter.ts", "changes": [["      quoted = true;\n", "      quoted = false;\n"]]},
  {"name": "display65-delimiter-ignored-payment-gateway", "file": "lib/reconciliation/payment-gateway-csv.ts", "changes": [["if (c === delimiter) {", "if (c === ',') {"]]},
  {"name": "display65-delimiter-ignored-inventory-register", "file": "lib/reconciliation/inventory-register-csv.ts", "changes": [["if (c === delimiter) {", "if (c === ',') {"]]},
  {"name": "display65-delimiter-ignored-fixed-assets", "file": "lib/reconciliation/fixed-assets-csv.ts", "changes": [["if (c === delimiter) {", "if (c === ',') {"]]},
  {"name": "display65-delimiter-guessed-asset-sections", "file": "lib/reconciliation/fixed-assets-sections-io.ts", "changes": [["return assetCSV(original, ',');", "return assetCSV(original);"]]},
  {"name": "display65-delimiter-ignored-payroll", "file": "lib/reconciliation/payroll-csv.ts", "changes": [["if (c === delimiter) {", "if (c === ',') {"]]},
  {"name": "display65-currency-sign-ignored", "file": "lib/reconciliation/scope-labels.ts", "changes": [["sign.test(shown) && !codes.includes(declared)", "false"]]},
  {"name": "display65-currency-effective-format-ignored", "file": "lib/reconciliation/scope-labels.ts", "changes": [["sheet.numericDisplayFormats?.[address] ?? (cell ? [cell.format] : [])", "(cell ? [cell.format] : [])"]]},
  {"name": "display65-currency-supplier-balance", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["currencyDisplayConflict(sheet, row + 1, column, scope.currency)", "false"]]},
  {"name": "display65-currency-ar", "file": "lib/reconciliation/ar.ts", "changes": [["if (currencyDisplayConflict(sheet, row, r.amount, s.currency))", "if (false)"]]},
  {"name": "display65-ar-amount-as-reference", "file": "lib/reconciliation/ar.ts", "changes": [["(c !== r.amount &&", "(true &&"]]},
  {"name": "display65-currency-ar-scope", "file": "lib/reconciliation/ar-scope-details.ts", "changes": [["if (currencyDisplayConflict(sheet, row, reading.amount, scope.currency))", "if (false)"]]},
  {"name": "display65-currency-allocation", "file": "lib/reconciliation/allocation.ts", "changes": [["currencyDisplayConflict(s, row, col[h], input.scope.currency)", "false"]]},
  {"name": "display65-currency-gl-tb", "file": "lib/reconciliation/gl-tb.ts", "changes": [["if (currencyDisplayConflict(sheet, row, columns[h], scope.currency))", "if (false)"]]},
  {"name": "display65-currency-bank", "file": "lib/reconciliation/bank.ts", "changes": [["currencyDisplayConflict(sheet, row, col[h], input.scope.currency)", "false"]]},
  {"name": "display65-currency-bank-split-columns", "file": "lib/reconciliation/bank.ts", "changes": [["['Amount', 'Withdrawal', 'Deposit'].some(", "['Amount'].some("]]},
  {"name": "display65-currency-bank-balance", "file": "lib/reconciliation/bank-balance.ts", "changes": [["currencyDisplayConflict(sheet, row, columns.Amount, bank.scope.currency)", "false"]]},
  {"name": "display65-currency-bank-adjustment", "file": "lib/reconciliation/bank-adjustment.ts", "changes": [["currencyDisplayConflict(\n            sheet,\n            row,\n            col[source ? 'Signed amount' : 'Amount'],\n            balance.scope.currency,\n          )", "false"]]},
  {"name": "display65-currency-cashbook", "file": "lib/reconciliation/bank-statement-match.ts", "changes": [["if (currencyDisplayConflict(sheet, at, column - 1, currency))", "if (false)"]]},
  {"name": "display65-currency-mapped-cashbook", "file": "lib/reconciliation/bank-statement-match.ts", "changes": [["if (currencyDisplayConflict(sheet, row, column - 1, currency))", "if (false)"]]},
  {"name": "display65-currency-clearing", "file": "lib/reconciliation/clearing.ts", "changes": [["amountColumns.some(c => currencyDisplayConflict(sheet, row, c, s.currency))", "false"]]},
  {"name": "display65-currency-clearing-groups", "file": "lib/reconciliation/clearing-groups.ts", "changes": [["currencyDisplayConflict(sheet, row, c, s.currency)", "false"]]},
  {
    name: 'scope65-allow-wrong-amount-role',
    file: 'lib/reconciliation/clearing.ts',
    changes: [['if (amountColumns.includes(column) &&', 'if (false &&']],
  },
  {
    name: 'scope65-unselected-currency',
    file: 'lib/reconciliation/core.ts',
    changes: [["if (!columns.length) continue;\n    const values = new Map<string, string>();", "if (!columns.length || key === 'currency') continue;\n    const values = new Map<string, string>();"]],
  },
  {
    name: 'scope65-ignore-supplier-name',
    file: 'lib/reconciliation/core.ts',
    changes: [["side === 'ledger' && key === 'supplierName'", "false && key === 'supplierName'"]],
  },
  {
    name: 'scope65-ignore-format',
    file: 'lib/reconciliation/core.ts',
    changes: [['if (currencyDisplayConflict(sheet, rn, col, scope.currency))', 'if (false)']],
  },
  {
    name: 'scope65-propose-despite-contradiction',
    file: 'lib/reconciliation/scope-inference.ts',
    changes: [["if (field === 'currency' && distinct.size === 1)", "if (false)"]],
  },
  {
    name: 'scope65-ignore-company-ledger',
    file: 'lib/reconciliation/clearing.ts',
    changes: [['scopeColumns.some(({ column, value }) => cleanId(cell(column)) !== value)', 'false']],
  },
  {
    name: 'scope65-treat-closing-as-wrapped',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['!verifiedBalances?.has(line)', 'true']],
  },
  {
    name: 'scope65-ignore-cover',
    file: 'lib/reconciliation/io.ts',
    changes: [['if (!rivals.length) return tables[0].rows;', 'if (false) return tables[0].rows;']],
  },
{"name": "bank-ignore-scope", "file": "lib/reconciliation/bank.ts", "changes": [["if (get(h) !== input.scope[BANK_SCOPE_FIELDS[i]]) fail('ROW_SCOPE');", "if (false) fail('ROW_SCOPE');"]]},
{"name": "bank-wrong-cash-perspective", "file": "lib/reconciliation/bank.ts", "changes": [["reading.perspective !== 'company-cash' ||", "false ||"]]},
{"name": "bank-ignore-posting-status", "file": "lib/reconciliation/bank.ts", "changes": [["if (status !== (side ? 'posted' : 'booked')) fail('STATUS');", "if (false) fail('STATUS');"]]},
{"name": "bank-ignore-fee-parent", "file": "lib/reconciliation/bank.ts", "changes": [["parent.settlement !== r.settlement ||", "false ||"], ["parent.policy !== r.policy ||", "false ||"]]},
{"name": "bank-wrong-fee-sign", "file": "lib/reconciliation/bank.ts", "changes": [["(direction !== 'outflow' || !parent)", "(!parent)"], [": r.direction !== 'outflow'),", ": false),"]]},
{"name": "bank-ignore-policy", "file": "lib/reconciliation/bank.ts", "changes": [["[...bank, ...cash].some((r) => r.policy !== policy) ||", "false ||"]]},
{"name": "bank-extra-individual-members", "file": "lib/reconciliation/bank.ts", "changes": [["bank.length !== 1 ||\n      cash.length !== 1 ||", "false ||"]]},
{"name": "bank-ignore-reversal-members", "file": "lib/reconciliation/bank.ts", "changes": [["!sameIds(\n            originals.map((r) => r.id),\n            originalMembers.map((r) => r.id),\n          )", "false"]]},
{"name": "bank-exchange-reversal-origins", "file": "lib/reconciliation/bank.ts", "changes": [["originKeys.size !== 1", "false"], ["!sameIds(\n            originals.map((r) => r.id),\n            originalMembers.map((r) => r.id),\n          )", "false"]]},
{"name": "bank-reuse-reversed-origin", "file": "lib/reconciliation/bank.ts", "changes": [["for (const field of ['Record ID', 'Reverses record ID']) {", "for (const field of ['Record ID', 'Reverses record ID']) { if(field==='Reverses record ID')continue;"]]},
{"name": "bank-partial-reversal", "file": "lib/reconciliation/bank.ts", "changes": [["r.amount !== original.amount ||", "false ||"]]},
{"name": "bank-same-direction-reversal", "file": "lib/reconciliation/bank.ts", "changes": [["r.direction === original.direction ||", "false ||"]]},
{"name": "bank-earlier-reversal-booking", "file": "lib/reconciliation/bank.ts", "changes": [["r.movementDate < original.movementDate ||", "false ||"]]},
{"name": "bank-earlier-reversal-value", "file": "lib/reconciliation/bank.ts", "changes": [["r.valueDate < original.valueDate", "false"]]},
{"name": "bank-ignore-source-errors", "file": "lib/reconciliation/bank.ts", "changes": [["const sourceError = inventory.some((i) => i.kind === 'error');", "const sourceError = false;"]]},
{"name": "bank-erase-timing-items", "file": "lib/reconciliation/bank.ts", "changes": [["iso(valueDate) &&", "false &&"]]},
{"name": "bank-ignore-booking-timing", "file": "lib/reconciliation/bank.ts", "changes": [["new Set(members.map((r) => r.movementDate)).size !== 1 ||", "false ||"]]},
{"name": "bank-ignore-value-timing", "file": "lib/reconciliation/bank.ts", "changes": [["new Set(members.map((r) => r.valueDate)).size !== 1 ||", "false ||"]]},
{"name": "bank-erase-timing-after-accept", "file": "lib/reconciliation/bank.ts", "changes": [["found.status = 'matched-manual';", "found.status = 'matched-manual'; timingItems.length=0;"]]},
{"name": "bank-undo-reattaches", "file": "lib/reconciliation/bank.ts", "changes": [["found.status = 'needs-review';", "found.status = 'matched-evidence';"]]},
{"name": "bank-human-reference-override", "file": "lib/reconciliation/bank.ts", "changes": [["b.settlement ||\n        c.settlement ||", "false ||"]]},
{"name": "bank-stale-event", "file": "lib/reconciliation/bank.ts", "changes": [["e.context !== context ||", "false ||"]]},
{"name": "bank-human-without-reason", "file": "lib/reconciliation/bank.ts", "changes": [["visible(e.note, 2000);", "void 0;"]]},
{"name": "bank-trust-cache", "file": "lib/reconciliation/bank-io.ts", "changes": [["const file = await readFile(source.name, source.original);", "const file = source;"]]},
{"name": "bank-stale-export", "file": "lib/reconciliation/bank-io.ts", "changes": [["if (JSON.stringify(result) !== JSON.stringify(expected))", "if (false)"]]},
{"name": "bank-formula-money", "file": "lib/reconciliation/bank.ts", "changes": [["sheet.formulaCells?.[`${row}:${c + 1}`] ||", "false ||"], ["sheet.cellIssues?.[`${row}:${c + 1}`]?.length,", "sheet.cellIssues?.[`${row}:${c + 1}`]?.filter(issue=>!issue.includes('صيغة Excel')).length,"]]},
{"name": "bank-formula-header", "file": "lib/reconciliation/bank.ts", "changes": [["[sheet.cellIssues, sheet.referenceIssues].some((m)", "[{}, {}].some((m)"], ["Object.keys(sheet.formulaCells ?? {}).some((k) => k.startsWith('1:'))", "false"]]},
  {"name": "allocation-formula-money", "file": "lib/reconciliation/allocation.ts", "changes": [["s.formulaCells?.[`${row}:${c + 1}`] ||", "false ||"], ["s.cellIssues?.[`${row}:${c + 1}`]?.length,", "s.cellIssues?.[`${row}:${c + 1}`]?.filter(issue => !issue.includes('صيغة Excel')).length,"]]},
  {"name": "allocation-formula-header", "file": "lib/reconciliation/allocation.ts", "changes": [["[s.cellIssues, s.referenceIssues].some((m)", "[{}, {}].some((m)"], ["Object.keys(s.formulaCells ?? {}).some((k) => k.startsWith('1:'))", "false"]]},
  {"name": "allocation-overrun", "file": "lib/reconciliation/allocation.ts", "changes": [["if (total > item.available) fail('OVER_AVAILABLE');", "if (false) fail('OVER_AVAILABLE');"], ["b.remaining < 0 ||", "false ||"]]},
  {"name": "allocation-skip-payment-proof", "file": "lib/reconciliation/allocation.ts", "changes": [["p.payment !== pay.reference ||", "false ||"]]},
  {"name": "allocation-skip-invoice-proof", "file": "lib/reconciliation/allocation.ts", "changes": [["p.invoice !== inv.reference ||", "false ||"]]},
  {"name": "allocation-skip-amount-proof", "file": "lib/reconciliation/allocation.ts", "changes": [["p.amount !== l.amount ||", "false ||"]]},
  {"name": "allocation-reuse-proof", "file": "lib/reconciliation/allocation.ts", "changes": [["proofsUsed.has(p.id)", "false"]]},
  {"name": "allocation-human-without-reason", "file": "lib/reconciliation/allocation.ts", "changes": [["text(b.reason, 2000);", "void 0;"]]},
  {"name": "allocation-partial-batch", "file": "lib/reconciliation/allocation.ts", "changes": [["for (const l of e.links) {", "for (const l of e.links.slice(0,1)) {"], ["active.set(e.id, e.links);", "active.set(e.id, e.links.slice(0,1));"]]},
  {"name": "allocation-stale-event", "file": "lib/reconciliation/allocation.ts", "changes": [["e.context !== context ||", "false ||"]]},
  {"name": "allocation-broken-undo", "file": "lib/reconciliation/allocation.ts", "changes": [["active.delete(e.target);", "active.get(e.target)!.pop();"]]},
  {"name": "allocation-original-as-capacity", "file": "lib/reconciliation/allocation.ts", "changes": [["available,\n          traces:", "available: original,\n          traces:"]]},
  {"name": "allocation-ignore-global-errors", "file": "lib/reconciliation/allocation.ts", "changes": [["if (status === 'source-error' && input.events.length)", "if (false)"]]},
  {"name": "allocation-hide-scope-error", "file": "lib/reconciliation/allocation.ts", "changes": [["if (get(metadata[i]) !== input.scope[key]) fail('ROW_SCOPE');", "if (false) fail('ROW_SCOPE');"]]},
  {"name": "allocation-trust-cache", "file": "lib/reconciliation/allocation-io.ts", "changes": [["const file = await readFile(source.name, source.original);", "const file = source;"]]},
  {"name": "allocation-stale-export", "file": "lib/reconciliation/allocation-io.ts", "changes": [["if (JSON.stringify(result) !== JSON.stringify(expected))", "if (false)"]]},
  {"name": "gl-tb-allow-formula-money", "file": "lib/reconciliation/gl-tb.ts", "changes": [["sheet.formulaCells?.[`${row}:${c + 1}`] ||", "false ||"], ["sheet.cellIssues?.[`${row}:${c + 1}`]?.length,", "sheet.cellIssues?.[`${row}:${c + 1}`]?.filter(issue => !issue.includes('صيغة Excel')).length,"]]},
  {"name": "gl-tb-hide-identity-format-issues", "file": "lib/reconciliation/gl-tb.ts", "changes": [["referenceColumns.some(\n          (c) => sheet.referenceIssues?.[`${row}:${c + 1}`]?.length,\n        )", "false"]]},

  {"name": "gl-tb-net-only", "file": "lib/reconciliation/gl-tb.ts", "changes": [["BALANCE_FIELDS.some((f) => differences[f] !== 0)", "BALANCE_FIELDS.some((f) => !['periodDebit','periodCredit'].includes(f) && differences[f] !== 0) || differences!.periodDebit !== differences!.periodCredit"]]},
  {"name": "gl-tb-skip-gl-bridge", "file": "lib/reconciliation/gl-tb.ts", "changes": [["glBridge !== 0 || tbBridge !== 0", "tbBridge !== 0"]]},
  {"name": "gl-tb-skip-tb-bridge", "file": "lib/reconciliation/gl-tb.ts", "changes": [["glBridge !== 0 || tbBridge !== 0", "glBridge !== 0"]]},
  {"name": "gl-tb-hide-scope-errors", "file": "lib/reconciliation/gl-tb.ts", "changes": [["if (get(scopeHeaders[i]) !== scope[k]) fail('ROW_SCOPE');", "if (false) fail('ROW_SCOPE');"]]},
  {"name": "gl-tb-allow-duplicate-balances", "file": "lib/reconciliation/gl-tb.ts", "changes": [["(r.kind !== 'movement' && kinds.get(r.kind)! > 1)", "false"]]},
  {"name": "gl-tb-ignore-source-errors", "file": "lib/reconciliation/gl-tb.ts", "changes": [["inventory.some((i) => i.kind === 'error')", "false"]]},
  {"name": "gl-tb-hide-unreadable-header", "file": "lib/reconciliation/gl-tb.ts", "changes": [["badHeader(sheet)", "false"]]},
  {"name": "gl-tb-hide-formula-blank-row", "file": "lib/reconciliation/gl-tb.ts", "changes": [["    try {\n      if (", "    if (!values.some(v=>v.trim())) {inventory.push({side,row,kind:'blank',values});continue;}\n    try {\n      if ("]]},
  {"name": "gl-tb-trust-parsed-cache", "file": "lib/reconciliation/gl-tb-io.ts", "changes": [["const file = await readFile(source.name, source.original);", "const file = input.files[files.length];"]]},
  {"name": "gl-tb-accept-stale-export", "file": "lib/reconciliation/gl-tb-io.ts", "changes": [["if (JSON.stringify(result) !== JSON.stringify(expected))", "if (false)"]]},

  {"name": "ar-hide-unreadable-header", "file": "lib/reconciliation/ar.ts", "changes": [["cell.startsWith('1:') && issues.length > 0", "false"], ["Object.keys(sheet.formulaCells ?? {}).some((cell) =>\n        cell.startsWith('1:'),\n      )", "false"]]},
  {"name": "ar-hide-unselected-related-evidence", "file": "lib/reconciliation/ar.ts", "changes": [["const relatedConflict = relatedIds.size > 1;", "const relatedConflict = false;"]]},
  {"name": "ar-hide-alternate-identity-columns", "file": "lib/reconciliation/ar.ts", "changes": [["if (candidates.length !== 1 || candidates[0] !== r[key])", "if (false)"]]},
  {"name": "ar-hide-uncached-formula-row", "file": "lib/reconciliation/ar.ts", "changes": [["      try {\n        if (", "      if (!values.some(v=>v.trim())) {inventory.push({side,row,kind:'blank',values});continue;}\n      try {\n        if ("]]},
  {"name": "ar-ignore-seller-perspective", "file": "lib/reconciliation/ar.ts", "changes": [["r.perspective !== 'seller-receivable' ||", "false ||"]]},
  {"name": "ar-ignore-source-errors", "file": "lib/reconciliation/ar.ts", "changes": [["const reason: ArCase['reason'] = errors", "const reason: ArCase['reason'] = false"]]},
  {"name": "ar-ignore-document-role", "file": "lib/reconciliation/ar.ts", "changes": [[": !documentRole", ": false"]]},
  {"name": "ar-ignore-duplicate-documents", "file": "lib/reconciliation/ar.ts", "changes": [[": left.length > 1 || right.length > 1", ": false"]]},
  {"name": "ar-accept-stale-export", "file": "lib/reconciliation/ar-io.ts", "changes": [["if (JSON.stringify(result) !== JSON.stringify(capturedExpected))", "if (false)"]]},
  {"name": "ar-accept-stale-decisions", "file": "lib/reconciliation/ar.ts", "changes": [["event.context !== context ||", "false ||"]]},
  {"name": "ar-ignore-document-type", "file": "lib/reconciliation/ar.ts", "changes": [["JSON.stringify([row.kind, row.document])", "JSON.stringify([row.document])"]]},
  {
    name: 'clearing-hide-uncached-formulas-as-blank',
    file: 'lib/reconciliation/clearing.ts',
    changes: [
      [
        '    try {\n      if (',
        "    if (!values.some((v) => v.trim())) { inventory.push({ row, kind: 'blank', values }); continue; }\n    try {\n      if (",
      ],
    ],
  },
  {name:'clearing-ignore-reference-role',file:'lib/reconciliation/clearing.ts',changes:[['referenceRole &&','true &&']]},
  {name:'clearing-ignore-source-errors',file:'lib/reconciliation/clearing.ts',changes:[['!errors &&','true &&']]},
  {name:'clearing-accept-nonzero-group',file:'lib/reconciliation/clearing.ts',changes:[['net === 0 &&','true &&']]},
  {name:'clearing-accept-stale-export',file:'lib/reconciliation/clearing-io.ts',changes:[['if (JSON.stringify(result) !== JSON.stringify(expected))','if (false)']]},
  {name:'clearing-manual-partial-bucket',file:'lib/reconciliation/clearing.ts',changes:[["if (intersecting.some((c) => c.ids.some((id) => !selectedIds.has(id))))","if (false)"]]},
  {name:'p6-effort-include-paused-time',file:'lib/review-effort.ts',changes:[['if (paused) pausedMs[paused] += duration;', 'if (paused) firstMs[stage] += duration;']]},
  {name:'p6-effort-lose-rework-time',file:'lib/review-effort.ts',changes:[['else (rework ? reworkMs : firstMs)[stage] += duration;', 'else firstMs[stage] += duration;']]},
  {name:'p6-effort-ignore-idle-deadline',file:'lib/review-effort.ts',changes:[['if (!state.paused && atMs >= deadline)', 'if (false)']]},
  {name:'p6-split-accept-mixed-amount-basis',file:'lib/reconciliation/visual-table.ts',changes:[['!validAmountRoles(input.roles)','false']]},
  {name:'p6-split-ignore-table-version',file:'lib/reconciliation/visual-table.ts',changes:[['p.version !== current.version ||','false ||']]},
  {name:'p6-split-ignore-source-version',file:'lib/reconciliation/visual-accounting-source.ts',changes:[['if (p.version !== table.version) fail();','if (false) fail();']]},
  {
    name:'p6-source-ignore-excluded-facts',file:'lib/reconciliation/core.ts',
    changes:[["isolation: visualRowFactsRetained(file, i - 1)","isolation: true"]],
  },
  {
    name:'p6-source-certify-unproved-exclusion',file:'lib/reconciliation/core.ts',
    changes:[["const proven = visualNonMovementProven(file, i - 1, mapping);","const proven = true;"]],
  },

  {
    name: 'p6-source-ignore-bound-mapping',file:'lib/reconciliation/visual-accounting-source.ts',
    changes:[["if (mapping[k] !== expected[k]) fail();", "if (false) fail();"]],
  },
  {
    name: 'p6-source-ignore-interpretation-receipt',file:'lib/reconciliation/visual-accounting-source.ts',
    changes:[["if (p.review.fingerprint !== fresh.review.fingerprint) fail();", "if (false) fail();"]],
  },
  {
    name: 'p6-source-accept-missing-currency-proof',file:'lib/reconciliation/visual-accounting-source.ts',
    changes:[["if (!table.grid.roles.includes('currency') && currencyProof === null) fail();", "if (false) fail();"]],
  },
  {
    name: 'p6-source-ignore-replayed-sheet-literals',file:'lib/reconciliation/visual-accounting-source.ts',
    changes:[[" ||\n    JSON.stringify(file.sheets) !== JSON.stringify(fresh.sheets)", ""]],
  },
  {
    name: 'p6-source-hide-damaged-cell',file:'lib/reconciliation/visual-accounting-source.ts',
    changes:[["if (!readable) sheet.cellIssues!", "if (false) sheet.cellIssues!"]],
  },
  {
    name: 'p6-source-false-balance-certification',file:'lib/reconciliation/core.ts',
    changes:[["    result.balanceValid = false;\n    result.balanceArithmeticStatus = 'BALANCE_ROW_NOT_FOUND';", "    result.balanceValid = true;\n    result.balanceArithmeticStatus = 'BALANCE_ROW_NOT_FOUND';"]],
  },

  {
    name: 'p6-table-retain-coverage-after-row-edit',
    file: 'lib/reconciliation/visual-table.ts',
    changes: [['rows: value.rows.map((r, i) => (i === index ? row : r)),\n    coverage: null,', 'rows: value.rows.map((r, i) => (i === index ? row : r)),\n    coverage: value.coverage,']],
  },
  {
    name: 'p6-table-swap-neighboring-amount-and-balance',
    file: 'lib/reconciliation/visual-table.ts',
    changes: [['c.region.x0 >= value.grid.columnCuts[column] &&', 'true &&'], ['c.region.x1 <= value.grid.columnCuts[column + 1] &&', 'true &&']],
  },
  {
    name: 'p6-table-ignore-known-unassigned-crops',
    file: 'lib/reconciliation/visual-table.ts',
    changes: [['counts.unassignedCrops ||', 'false ||']],
  },
  {
    name: 'p6-table-skip-coverage-fingerprint',
    file: 'lib/reconciliation/visual-table.ts',
    changes: [['p.coverage.fingerprint !== (await coverageHash(current))', 'false']],
  },
  {
    name: 'p6-table-launder-table-inventory-into-accounting',
    file: 'lib/reconciliation/source-boundary.ts',
    changes: [["source.kind === 'visual-table'", 'false']],
  },
  {
    name: 'p6-retain-manual-region-review-after-edit',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [['region: box,\n    review: null,', 'region: box,\n    review: visualRegions(value).find(r => r.id === id)?.review ?? null,']],
  },
  {
    name: 'p6-ignore-manual-region-observations',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [['JSON.stringify(cell.observed) !== JSON.stringify(raw.observed)', 'false']],
  },
  {
    name: 'p6-skip-manual-region-fingerprint',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [['raw.review.fingerprint !==\n            (await regionFingerprint(base.revision, cell))', 'false']],
  },
  {
    name: 'p6-accept-outside-image-manual-region',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [['region.x1 > page.width ||', 'false ||']],
  },
  {
    name: 'p6-ignore-png-chunk-crc',
    file: 'lib/reconciliation/visual-png.ts',
    changes: [
      [
        'crc32(bytes.subarray(offset + 4, end - 4)) !== view.getUint32(end - 4)',
        'false',
      ],
    ],
  },
  {
    name: 'p6-trust-a-substituted-image-preview',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [['native.pixelSha256 !== displayed.pixelSha256', 'false']],
  },
  {
    name: 'p6-retain-reviewed-status-after-value-edit',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [
      [
        'region: { ...box },\n    review: null,',
        'region: { ...box },\n    review: value.cells.find(c => c.wordId === wordId)?.review ?? null,',
      ],
    ],
  },
  {
    name: 'p6-skip-cell-fingerprint-on-restore',
    file: 'lib/reconciliation/visual-review.ts',
    changes: [
      [
        'raw.review.fingerprint !== (await fingerprint(base.revision, cell))',
        'false',
      ],
    ],
  },
  {
    name: 'p6-launder-cell-review-into-accounting',
    file: 'lib/reconciliation/source-boundary.ts',
    changes: [["source.kind === 'visual-review'", 'false']],
  },
  {
    name: 'f02-discard-excluded-movement-membership',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [['...excludedKeys,', '/* Fault: drop excluded competitors. */']],
  },
  {
    name: 'f02-ignore-unknown-excluded-identity',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [
      ["row.kind === 'manual' && !validIsolation(row.isolation)", 'false'],
    ],
  },
  {
    name: 'f02-hide-compatible-currency-glyphs',
    file: 'lib/reconciliation/header-view.ts',
    changes: [
      ['...normalizeHeaderLabel(label).matchAll(', '...label.matchAll('],
    ],
  },
  {
    name: 'partial-drop-reading-issue-details-from-export',
    file: 'lib/reconciliation/io.ts',
    changes: [['if (readingIssues.length) {', 'if (false) {']],
  },
  {
    name: 'partial-treat-untrusted-cells-as-format-proof',
    file: 'lib/reconciliation/format-inference.ts',
    changes: [['if (!evidence.unsafe)', 'if (true)']],
  },
  {
    name: 'partial-accept-stale-format-selection',
    file: 'lib/reconciliation/input-readiness.ts',
    changes: [
      [
        "assessment.status === 'proven' &&",
        "false && assessment.status === 'proven' &&",
      ],
    ],
  },
  {
    name: 'partial-ignore-isolated-error-membership',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [['members.every((row) => !taintedIds.has(row.id))', 'true']],
  },
  {
    name: 'partial-drop-transitive-error-impact',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [
      [
        'queue.push(member);',
        '/* Fault: do not propagate the discovered identity edge. */',
      ],
    ],
  },
  {
    name: 'partial-drop-displaced-literal-identities',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [
      [
        '...row.flatMap((value) => referenceEnvelopeKeys({ reference: value })),',
        '/* Fault: discard identities displaced into non-reference cells. */',
      ],
    ],
  },
  {
    name: 'p4-silently-stop-after-twenty-pages',
    file: 'lib/reconciliation/pdf.ts',
    changes: [
      ['pageNo <= doc.numPages', 'pageNo <= Math.min(20, doc.numPages)'],
    ],
  },
  {
    name: 'p2-reject-explicit-numeric-payment-identities',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      ['usableDiscriminator(claim.value) &&', 'strong(claim.value) &&'],
    ],
  },
  {
    name: 'p2-promote-placeholder-payment-identities',
    file: 'lib/reconciliation/cases.ts',
    changes: [['usableDiscriminator(claim.value) &&', 'true &&']],
  },
  {
    name: 'p2-waive-voucher-conflicts-without-a-certified-document-partition',
    file: 'lib/reconciliation/cases.ts',
    changes: [[/\(partition && sharedPO\)/, 'sharedPO']],
  },
  {
    name: 'p2-ignore-overlapping-payment-identity-memberships',
    file: 'lib/reconciliation/payment-components.ts',
    changes: [
      [
        /competing:\s*!!\(a.length && b.length\)/,
        'competing: false && !!(a.length && b.length)',
      ],
    ],
  },
  {
    name: 'p2-drop-primary-only-competing-members',
    file: 'lib/reconciliation/payment-components.ts',
    changes: [
      ['const related = primary.get(normalized) ?? [];', 'const related = [];'],
    ],
  },
  {
    name: 'p2-let-an-exact-payment-consume-a-group-member-first',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /groupedPaymentRows\.has\(m\.supplierId\)\s*\|\|\s*groupedPaymentRows\.has\(m\.ledgerId\)/,
        'false',
      ],
    ],
  },
  {
    name: 'p2-accept-inferred-payment-role-as-explicit-proof',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /t\.paymentIdentityFields\?\.includes\(claim\.field\)\s*&&\s*t\[claim\.field\] === claim\.value/,
        't[claim.field] === claim.value',
      ],
    ],
  },
  {
    name: 'p2-accept-duplicate-postings-in-nm-groups',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /const duplicatePosting = \[a, b\]\.some\(\s*\(rows\) => new Set\(rows\.map\(postingIdentity\)\)\.size !== rows\.length,?\s*\);/,
        'const duplicatePosting = false;',
      ],
    ],
  },
  {
    name: 'p2-ignore-whole-group-date-span',
    file: 'lib/reconciliation/cases.ts',
    changes: [['!(span <= scope.dateWindow)', 'false']],
  },
  {
    name: 'p2-approve-groups-beyond-the-member-limit',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      ['Math.max(a.length, b.length) > MAX_AUTOMATIC_GROUP_MEMBERS', 'false'],
    ],
  },
  {
    name: 'p2-ignore-group-member-rejection',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /rejectedGroup\(a, b\)\s*\? \['رفض المراجع رابطًا داخل المجموعة؛ أُوقف اعتماد المجموعة كاملة.'\]/,
        "false ? ['رفض المراجع رابطًا داخل المجموعة؛ أُوقف اعتماد المجموعة كاملة.']",
      ],
    ],
  },
  {
    name: 'p1-accept-formula-or-spreadsheet-error-reference-text',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        'export function isUnsafeReferenceText(value: string): boolean {',
        'export function isUnsafeReferenceText(value: string): boolean {\n  return false;',
      ],
    ],
  },
  {
    name: 'p1-accept-placeholder-category-or-zero-as-a-discriminator',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [['    usableDiscriminator(value) &&', '']],
  },
  {
    name: 'p1-reject-valid-contextual-numeric-or-alphabetic-discriminators',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [
      [
        '    usableDiscriminator(value) &&',
        '    value.length >= 4 && /\\p{L}/u.test(value) && /\\p{Nd}/u.test(value) &&',
      ],
    ],
  },
  {
    name: 'p1-disable-document-pair-resolution',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'const documentPairs = certifiedDocumentPairs(supplier, ledger);',
        'const documentPairs = [];',
      ],
    ],
  },
  {
    name: 'p1-grant-document-role-to-another-selected-column',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        /headerMatches\(\s*statedReferencePattern,\s*headers\[mapping\.reference\] \?\? '',\s*\) &&\s*/,
        '',
      ],
    ],
  },
  {
    name: 'p1-choose-first-repeated-discriminator',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [
      [
        'if (candidates.length === 1 && counterparts?.length === 1)',
        'if (candidates.length && counterparts?.length)',
      ],
    ],
  },
  {
    name: 'p1-ignore-unsafe-discriminator-competitors',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [
      [
        'const a = index(supplier.transactions,',
        'const a = index(supplier.transactions.filter(strongDiscriminator),',
      ],
      [
        'const b = index(ledger.transactions,',
        'const b = index(ledger.transactions.filter(strongDiscriminator),',
      ],
    ],
  },
  {
    name: 'p1-use-normalized-document-identity',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [
      [
        '          t.documentReference === document &&\n          t.reference === document &&',
        '          true &&',
      ],
    ],
  },
  {
    name: 'p1-ignore-document-pair-amount-difference',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        '      s.amount === 0 ||\n      s.amount !== l.amount ||\n      (explicitNumericDocument(s)',
        '      s.amount === 0 ||\n      false ||\n      (explicitNumericDocument(s)',
      ],
    ],
  },
  {
    name: 'p1-restore-a-rejected-document-pair',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        '      usedB.has(l.id) ||\n      rejectedSet.has(`${s.id}|${l.id}`)\n    )',
        '      usedB.has(l.id) ||\n      false\n    )',
      ],
    ],
  },
  {
    // Removing the guard must not look like a passing candidate.
    name: '047-accept-unanswered-format-ambiguity',
    file: 'lib/reconciliation/input-readiness.ts',
    changes: [
      [
        "      if (\n        assessment.status === 'ambiguous' &&",
        "      if (\n        false &&\n        assessment.status === 'ambiguous' &&",
      ],
    ],
  },
  {
    // Nor must a guard that throws something other than its own refusal: an
    // unrelated fault is a defect, and must never be credited as protection.
    name: '047-ambiguity-guard-throws-unrelated-error',
    file: 'lib/reconciliation/input-readiness.ts',
    changes: [
      [
        '        throw new InputReadinessError(\n          `${file.name}: صيغة ${fieldLabel(field)} تحتمل',
        '        throw new TypeError(\n          `${file.name}: صيغة ${fieldLabel(field)} تحتمل',
      ],
    ],
  },
  {
    // A choice must stay bound to the reading it was given for.
    name: '047-reuse-format-choice-across-context',
    file: 'lib/reconciliation/input-readiness.ts',
    changes: [
      [
        "  if (!choice || typeof choice !== 'object') return false;",
        '  return true;',
      ],
    ],
  },
  {
    name: '046-disable-all-supported-groups',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        'const readErrors = localizedReadErrors(supplier, ledger);',
        'const readErrors = { ...localizedReadErrors(supplier, ledger), canMatch: () => false };',
      ],
    ],
  },
  {
    name: '046-accept-payment-groups-without-explicit-identity',
    file: 'lib/reconciliation/cases.ts',
    changes: [['? !!paymentIdentity', '? true']],
  },
  {
    name: 'hard-t01-read-any-label-ending-in-invoice',
    file: 'lib/reconciliation/document-codes.ts',
    changes: [
      ["new RegExp(`^${source}$`, 'i')", "new RegExp(`${source}$`, 'i')"],
    ],
  },
  {
    name: 'v11-read-carried-forward-as-a-transaction',
    file: 'lib/reconciliation/row-labels.ts',
    changes: [
      [
        'balance carried forward|carried forward|brought forward|',
        'balance carried forward|',
      ],
    ],
  },
  {
    name: 'v11-refuse-black-text-grazed-by-a-table-rule',
    file: 'lib/reconciliation/pdf-paint-order.ts',
    changes: [
      ['if (thin && share <= 0.1 && (rules += share) <= 0.2) continue;', ''],
    ],
  },
  {
    name: 'v11-let-stripes-hide-text',
    file: 'lib/reconciliation/pdf-paint-order.ts',
    changes: [['(rules += share) <= 0.2', '(rules += share) <= 1']],
  },
  {
    name: 'v11-approve-a-source-compared-with-itself',
    file: 'lib/reconciliation/core.ts',
    changes: [['sameSource ? SAME_SOURCE_MESSAGE : undefined', 'undefined']],
  },
  {
    name: 'v11-take-a-renamed-copy-for-another-source',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'supplier.sourceOrigin === ledger.sourceOrigin &&',
        'supplier.sourceName === ledger.sourceName &&',
      ],
    ],
  },
  {
    name: 'hard-s01-drop-a-source-without-a-role',
    file: 'lib/reconciliation/source-preparation.ts',
    changes: [['files.length !== roles.length ||', '']],
  },
  {
    name: 'hard-r01-rank-own-voucher-before-chosen-reference',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        /documentReference \|\|\s*mappedIdentity \|\|\s*voucherReference \|\|\s*poReference;/,
        'documentReference || voucherReference || mappedIdentity || poReference;',
      ],
    ],
  },
  {
    name: 'hard-r01-let-a-voucher-hide-a-po-only-identity',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        'primaryReference === poReference &&\n    (!mapped || mapped === poReference)',
        'primaryReference === poReference &&\n    !voucherReference &&\n    (!mapped || mapped === poReference)',
      ],
    ],
  },
  {
    name: 'v11-take-a-document-number-equal-to-the-order-as-proof',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        'primaryReference === poReference &&\n    (!mapped || mapped === poReference)',
        'primaryReference === poReference &&\n    !documentReference &&\n    (!mapped || mapped === poReference)',
      ],
    ],
  },
  {
    name: 'v11-approve-on-a-voucher-with-no-chosen-reference',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        '(mapping.reference < 0 || mappedRelated) &&\n    !documentReference &&',
        'false &&',
      ],
    ],
  },
  {
    name: 'v11-take-a-batch-for-a-document',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['if (mapped && batch && mapped === batch)', 'if (false)']],
  },
  {
    name: 'v11-let-a-document-number-outvote-the-chosen-references',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      ['a.chosenReference.trim() !== b.chosenReference.trim()', 'false'],
    ],
  },
  {
    name: 'h03-let-a-document-number-outvote-unselected-references',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        '    a.statedReference.trim() !== b.statedReference.trim() &&',
        '    false &&',
      ],
    ],
  },
  {
    name: 'v11-read-only-bare-labels-in-descriptions',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        "new RegExp(`^${DOCUMENT_LABELS[role]}(?=\\\\s|[:：-]|$)`, 'i')",
        "new RegExp(`^${DOCUMENT_LABELS[role].replace(/\\(\\?:\\(\\?:[^)]*\\)\\?/, '(?:')}(?=\\\\s|[:：-]|$)`, 'i')",
      ],
    ],
  },
  {
    name: 'v11-leave-blocked-exact-pairs-as-unrelated-rows',
    file: 'lib/reconciliation/cases.ts',
    changes: [['unverified.length &&', 'false &&']],
  },
  {
    name: 'hard-g08-accept-payment-parts-beyond-the-date-window',
    file: 'lib/reconciliation/cases.ts',
    changes: [['groupSpan <= scope.dateWindow', 'true']],
  },
  {
    name: 'hard-g08-accept-any-group-across-dates',
    file: 'lib/reconciliation/cases.ts',
    changes: [['sameGroupDate ||', 'true ||']],
  },
  {
    name: '045-ignore-declared-aging-report',
    file: 'lib/reconciliation/report-scope.ts',
    changes: [[/if\s*\(title\)/, 'if (false)']],
  },
  {
    name: '045-skip-generic-account-scope-evidence',
    file: 'lib/reconciliation/report-scope.ts',
    changes: [
      [
        /export function collectGenericAccounts\([\s\S]*?\)\s*\{/,
        (match) =>
          `${match}\n  return; // deliberate loss of source account evidence`,
      ],
    ],
  },
  {
    name: '045-allow-a-second-sheetdata-to-drop-earlier-rows',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [['if (sheetDataSeen)', 'if (false)']],
  },
  {
    name: '045-concatenate-conflicting-xlsx-cell-payloads',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [
      [
        /if\s*\(\s*cell\.hasInline\s*\|\|\s*cell\.hasValue\s*\|\|\s*cell\.hasFormula\s*\|\|\s*cell\.type !== 'inlineStr'\s*\)/,
        'if (false)',
      ],
    ],
  },
  {
    name: 'accept-a-partial-pdf-operator-stream',
    file: 'lib/reconciliation/pdf.ts',
    changes: [
      [
        'await streamGuard.assertComplete();',
        '/* deliberately skip completeness */',
      ],
    ],
  },
  {
    name: 'allow-visual-drafts-into-accounting',
    file: 'lib/reconciliation/source-boundary.ts',
    changes: [["source.kind === 'visual-draft'", 'false']],
  },
  {
    name: 'reuse-an-ai-column-proposal-after-settings-change',
    file: 'lib/reconciliation/import-proposals.ts',
    changes: [['input.baseline !== context.baseline', 'false']],
  },
  {
    name: 'trust-stale-case-member-evidence',
    file: 'lib/reconciliation/assistant.ts',
    changes: [['!sameTransactionEvidence(t, member)', 'false']],
  },
  {
    name: 'allow-ai-proposals-outside-the-evidence-window',
    file: 'lib/reconciliation/local-ai.ts',
    changes: [
      ['suppliedIds && proposed.some((id) => !suppliedIds.has(id))', 'false'],
    ],
  },
  {
    name: 'skip-an-earlier-table-for-a-richer-later-header',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'const firstTable = headerRows.findIndex(',
        'const firstTable = -1; const ignoredFirstTable = headerRows.findIndex(',
      ],
    ],
  },
  {
    name: 'ignore-known-document-evidence-conflicts',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'if (automaticConflicts(s, l).length) continue;',
        'if (false) continue;',
      ],
    ],
  },
  {
    name: 'accept-duplicate-posting-lines-as-a-group',
    file: 'lib/reconciliation/cases.ts',
    changes: [['!duplicatePosting &&', 'true &&']],
  },
  {
    name: 'refuse-core-properties-under-another-prefix',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [
      [
        "if (core && renamedCoreProperties(await core.async('string')))",
        'if (false)',
      ],
    ],
  },
  {
    name: 'drop-core-properties-holding-anything-else',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [
      [
        'if (literal === undefined) known = false;',
        'if (literal === undefined) known = true;',
      ],
    ],
  },
  {
    name: 'ignore-xlsx-overwritten-cell-addresses',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [['if (address && seenCells.has(address))', 'if (false)']],
  },
  {
    name: 'silently-round-original-xlsx-numeric-lexemes',
    file: 'lib/reconciliation/xlsx-namespaces.ts',
    changes: [[/if\s*\(inspected\.numericIssues\.length\)/, 'if (false)']],
  },
  {
    name: 'ignore-pdf-overlap-between-separate-baselines',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['if (overlapRows.has(lineIndex))', 'if (false)']],
  },
  {
    name: 'reject-supported-multisheet-workpapers',
    file: 'lib/reconciliation/types.ts',
    changes: [
      ['export const MAX_SHEETS = 255;', 'export const MAX_SHEETS = 40;'],
    ],
  },
  {
    name: 'reject-unused-helper-formulas',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'if (!sheet.cellIssues && formulaRows.has(rn))',
        'if (formulaRows.has(rn))',
      ],
    ],
  },
  {
    name: 'treat-pdf-table-edges-as-filled-area',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['if (overlaps === false) continue;', 'if (false) continue;']],
  },
  {
    name: 'count-total-rows-as-transactions',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'if (labelCell === first) return labelCell.value;',
        'if (labelCell === first) return undefined;',
      ],
    ],
  },
  {
    name: 'drop-classified-rows-without-a-reason',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        `reason: \`صف إجمالي أو رصيد — استُبعد تلقائيًا («\${label.trim()}»)\`,`,
        "reason: '',",
      ],
    ],
  },
  {
    name: 'accept-a-timestamp-as-a-read-issue',
    file: 'lib/reconciliation/io.ts',
    changes: [
      [
        'const note = (row: number, column: number, message: string) => {\n      (cellNotes[`${row}:${column}`] ??= []).push(message);',
        'const note = (row: number, column: number, message: string) => {\n      (cellIssues[`${row}:${column}`] ??= []).push(message);',
      ],
    ],
  },
  {
    name: 'automatically-match-with-unread-potential-duplicates',
    file: 'lib/reconciliation/localized-read-errors.ts',
    changes: [
      [
        'canMatch: (_rows: readonly Transaction[]) => false',
        'canMatch: (_rows: readonly Transaction[]) => true',
      ],
    ],
  },
  {
    name: 'classify-any-summary-word-as-a-nontransaction',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        /const label = structuralSummaryLabel\([\s\S]*?\);/,
        'const label = row.find(value => summaryLabel.test(value.trim()));',
      ],
    ],
  },
  {
    name: 'ignore-date-and-reference-in-reordered-summary-rows',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        /if\s*\(\s*\(date && date !== labelCell\.value\)\s*\|\|\s*references\.some\(\(?value\)?\s*=>\s*value !== labelCell\.value\)\s*\)\s*return;/,
        'if (false) return;',
      ],
    ],
  },
  {
    name: 'prove-direction-from-a-single-movement',
    file: 'lib/reconciliation/statement-direction.ts',
    changes: [['nonzeroSteps < 2', 'nonzeroSteps < 1']],
  },
  {
    name: 'reverse-proven-ap-direction',
    file: 'lib/reconciliation/statement-direction.ts',
    changes: [['delta === -net ? -1', 'delta === -net ? 1']],
  },
  {
    name: 'ignore-contradictory-closing-footer-in-direction-proof',
    file: 'lib/reconciliation/statement-direction.ts',
    changes: [['footerAmounts[0] !== previousBalance', 'false']],
  },
  {
    name: 'reverse-source-sign',
    file: 'lib/reconciliation/core.ts',
    changes: [
      ['amount *= mapping.multiplier;', 'amount *= -mapping.multiplier;'],
    ],
  },
  {
    name: 'fuzzy-reference-auto-match',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'if (s.reference.trim() !== l.reference.trim()) continue;',
        'if (false) continue;',
      ],
    ],
  },
  {
    name: 'ignore-date-window',
    file: 'lib/reconciliation/core.ts',
    changes: [['if (days <= scope.dateWindow)', 'if (true)']],
  },
  {
    name: 'ignore-reference-duplicates',
    file: 'lib/reconciliation/core.ts',
    changes: [
      ['bc?.length !== 1 ||\n      refA.get(s.normalizedReference)?.length !== 1', 'bc?.length !== 1 ||\n      false'],
      ['refB.get(s.normalizedReference)?.length !== 1', 'false'],
    ],
  },
  {
    name: 'allow-unconfirmed-coverage',
    file: 'lib/reconciliation/core.ts',
    changes: [
      [
        'scope.coverageConfirmed &&\n    !unverifiedExclusions(result).length',
        'true &&\n    !unverifiedExclusions(result).length',
      ],
    ],
  },
  {
    name: 'promote-ai-hypothesis',
    file: 'lib/reconciliation/assistant.ts',
    changes: [
      ["status: 'needs-review' as const", "status: 'confirmed' as const"],
    ],
  },
  {
    name: 'typed-short-disable-required-positive-proof',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['    ref.length <= 3 &&', '    ref.length < 2 &&']],
  },
  {
    name: 'typed-short-infer-type-without-explicit-label',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        "    (t.documentType === 'Invoice' || t.documentType === 'Credit Note') &&\n    t.documentReference",
        '    true &&\n    t.documentReference',
      ],
    ],
  },
  {
    name: 'typed-short-grant-document-number-role-to-generic-reference',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      ['    numberRole &&\n', ''],
      [
        '    t.documentReference === t.reference &&\n    t.primaryReference === t.documentReference &&\n    (!t.chosenReference ||\n      t.chosenReference === t.documentReference ||\n      chosenRelatedInvoice(t)) &&\n',
        '',
      ],
    ],
  },
  {
    name: 'typed-short-ignore-canonical-type-sign',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        "    (t.documentType === 'Invoice' ? t.amount > 0 : t.amount < 0) &&",
        '    t.amount !== 0 &&',
      ],
    ],
  },
  {
    name: 'typed-short-allow-neighbouring-dates',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['    a.date === b.date', '    true']],
  },
  {
    name: 'typed-short-ignore-selected-reference-conflict',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        '    (!t.chosenReference ||\n      t.chosenReference === t.documentReference ||\n      chosenRelatedInvoice(t)) &&\n',
        '',
      ],
    ],
  },
  {
    name: 'typed-short-use-original-invoice-number-as-credit-note-number',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        "  const invoiceIsRelated = ['Credit Note', 'Payment', 'Journal'].includes(\n    documentType,\n  );",
        '  const invoiceIsRelated = false;',
      ],
    ],
  },
  {
    name: 'f03-ignore-related-credit-invoice-conflict',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      ['a.relatedInvoiceReference !== b.relatedInvoiceReference', 'false'],
    ],
  },
  {
    name: 'f03-drop-own-credit-note-header',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [
      [
        "...(documentType === 'Credit Note' ? [creditNumberPattern.source] : []),",
        '/* Fault: omit explicit own credit-note number. */',
      ],
    ],
  },
  {
    name: 'f03-promote-related-invoice-discriminator',
    file: 'lib/reconciliation/document-pairs.ts',
    changes: [
      [
        "t.chosenReferenceEvidence?.role === 'document-reference'",
        '!!t.chosenReferenceEvidence',
      ],
    ],
  },
  {
    name: 'f03-ai-ignore-related-invoice-contradiction',
    file: 'lib/reconciliation/assistant.ts',
    changes: [['if (relatedCreditInvoices.size > 1)', 'if (false)']],
  },
  {
    name: 'f03-drop-exported-related-invoice',
    file: 'lib/reconciliation/io.ts',
    changes: [["        t.relatedInvoiceReference ?? '',", "        '',"]],
  },
  {
    name: 'f03-silent-unmatched-unverified-identity',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        "s.referenceEvidenceIssues?.length ? 'Needs Review' : 'Unmatched'",
        "'Unmatched'",
      ],
    ],
  },
  {
    name: 'unknown-credit-remove-role-review-gate',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['  if (unverifiedCreditNumber)\n', '  if (false)\n']],
  },
  {
    name: 'unknown-credit-drop-native-audit-cue',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['    ...(unverifiedCreditNumber\n', '    ...(false\n']],
  },
  {
    name: 'p5-bypass-canonical-explanation-check',
    file: 'lib/reconciliation/assistant.ts',
    changes: [
      [
        '    const { canonical } = proposalEvidence(result, true);',
        '    if (result) return true;\n    const { canonical } = proposalEvidence(result, true);',
      ],
    ],
  },
  {
    name: 'p5-drop-audit-identifier-lookup',
    file: 'lib/reconciliation/assistant.ts',
    changes: [
      [
        "      ...(t.retainedEvidence ?? [])\n        .filter((e) => e.field !== 'documentTypeLabel')\n        .map((e) => e.value),",
        '      /* Fault: lose audit-only lookup cues. */',
      ],
    ],
  },
  {
    name: 'p5-drop-native-cues-from-model-context',
    file: 'lib/reconciliation/local-ai.ts',
    changes: [
      [
        '      retainedEvidence: t.retainedEvidence,',
        '      retainedEvidence: undefined,',
      ],
    ],
  },
  {
    name: 'p5-disable-utf8-evidence-budget',
    file: 'lib/reconciliation/local-ai.ts',
    changes: [
      ['if (new TextEncoder().encode(data).byteLength > 32768)', 'if (false)'],
    ],
  },
  {
    name: 'p5-invent-model-case-total',
    file: 'lib/reconciliation/local-ai.ts',
    changes: [
      [
        '        supplierTotalMinor: c.supplierTotal,',
        '        supplierTotalMinor: c.supplierTotal + 1,',
      ],
    ],
  },
  {
    name: 'p5-ignore-bridge-delta-drift',
    file: 'lib/reconciliation/assistant.ts',
    changes: [
      ['        b.delta !== safeSum([s.closing!, -l.closing!]) ||\n', ''],
    ],
  },
  {
    name: 'corrupt-exported-amount',
    file: 'lib/reconciliation/io.ts',
    changes: [['t.amount / 10 ** dp,', '(t.amount + 1) / 10 ** dp,']],
  },
  // SUP-2: the parts of one payment without its identity are a review
  // candidate, whole and unique, never a match.
  {
    name: 'sup2-approve-a-payment-without-its-identity',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        "'Needs Review',\n      a,\n      b,\n      'PAYMENT_GENERAL_REFERENCE_GROUP_REVIEW_V1',",
        "'Matched',\n      a,\n      b,\n      'PAYMENT_GENERAL_REFERENCE_GROUP_REVIEW_V1',",
      ],
    ],
  },
  {
    name: 'sup2-ignore-unequal-group-totals',
    file: 'lib/reconciliation/cases.ts',
    changes: [['safeSum(group.map((t) => t.amount)) !== single.amount', 'false']],
  },
  {
    name: 'sup2-ignore-a-competing-whole-payment',
    file: 'lib/reconciliation/cases.ts',
    changes: [['!group.includes(t) &&', 'false &&']],
  },
  {
    name: 'sup2-accept-a-single-counterpart',
    file: 'lib/reconciliation/cases.ts',
    changes: [['group.length < 2 ||', 'group.length < 1 ||']],
  },
  {
    name: 'sup2-ignore-another-holder-of-the-identity',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /paymentIdentityIndex\.get\(`\$\{field\}\\u0000\$\{single\[field\]\}`\)\?\.length !==\s*1 \|\|/,
        'false ||',
      ],
    ],
  },
  {
    name: 'sup2-ignore-the-single-side-under-the-general-reference',
    file: 'lib/reconciliation/cases.ts',
    changes: [[/\|\|\s*same\.has\(general\)/, '']],
  },
  {
    name: 'sup2-ignore-the-group-date-span',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        /\(Math\.max\(\.\.\.dates\) - Math\.min\(\.\.\.dates\)\) \/ 86400000 >\s*scope\.dateWindow \|\|/,
        '',
      ],
    ],
  },
  {
    name: 'sup2-ignore-read-errors-in-the-group',
    file: 'lib/reconciliation/cases.ts',
    changes: [['!readErrors.canMatch([single, ...group]) ||', '']],
  },
  {
    name: 'sup2-accept-non-payment-parts',
    file: 'lib/reconciliation/cases.ts',
    changes: [
      [
        "t.documentType !== 'Payment' ||\n          t.referenceEvidenceIssues?.length ||\n          !compatible(single, t, scope),",
        't.referenceEvidenceIssues?.length ||\n          !compatible(single, t, scope),',
      ],
    ],
  },
  {
    name: 'sup2-ignore-part-compatibility',
    file: 'lib/reconciliation/cases.ts',
    changes: [[/\|\|\s*!compatible\(single, t, scope\)/, '']],
  },  // SUP-2 S2: a reference beside the rest of its wrapped PDF cell is flagged,
  // never matching evidence.
  {
    name: 'sup2-wrap-not-flagged',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [[/referenceEvidenceIssues\.push\(\s*`قد يكون مرجع الصف/, '[].push(\n          `قد يكون مرجع الصف']],
  },
  {
    name: 'sup2-wrap-flag-a-csv-row-too',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['sheet.rowPages?.[String(line)] &&', 'true &&']],
  },
  {
    name: 'sup2-wrap-only-the-line-below',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['for (const line of [rn - 1, rn + 1]) {', 'for (const line of [rn + 1]) {']],
  },
  {
    name: 'sup2-wrap-only-the-line-above',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['for (const line of [rn - 1, rn + 1]) {', 'for (const line of [rn - 1]) {']],
  },
  {
    name: 'sup2-wrap-any-line-without-date-or-amount',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [[/rest &&\s*!summaryLabel/, '!summaryLabel']],
  },
  {
    name: 'sup2-wrap-ignore-the-date',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['[mapping.date, ...money].every(', '[...money].every(']],
  },
  {
    name: 'sup2-wrap-ignore-the-amount',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['[mapping.date, ...money].every(', '[mapping.date].every(']],
  },
  {
    name: 'sup2-wrap-signed-amount-in-split-columns',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [["mapping.mode === 'split' ? [mapping.debit, mapping.credit] : [mapping.amount];", '[mapping.amount];']],
  },
  {
    name: 'sup2-wrap-ignore-the-credit-column',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['[mapping.debit, mapping.credit]', '[mapping.debit]']],
  },
  {
    name: 'sup2-wrap-ignore-the-debit-column',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['[mapping.debit, mapping.credit]', '[mapping.credit]']],
  },
  // SUP-2 S3: the mark between labelled header fields is not part of a value.
  {
    name: 'sup2-s3-keep-the-field-separator',
    file: 'lib/reconciliation/statement-metadata.ts',
    changes: [["    value = value.replace(/[\\s·•|;؛]+$/u, '');\n", '']],
  },
  // SUP-2 S3: right-to-left supplier statements read by glyph, and their
  // balance lines found where the row leads.
  {
    name: 'sup2-s3-supplier-pdf-without-glyph-order',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['  }, false, false, true);', '  }, false, false, false);']],
  },
  {
    name: 'sup2-s3-glyph-order-recorded-as-numeric',
    file: 'lib/reconciliation/pdf.ts',
    changes: [["            token.extractionRule = 'verified-rtl-glyph-order';\n", '']],
  },
  {
    name: 'sup2-s3-rtl-label-not-looked-for',
    file: 'lib/reconciliation/core.ts',
    changes: [['    : /\\p{Script=Arabic}/u.test(last.value) &&', '    : false &&']],
  },
  {
    name: 'sup2-s3-last-cell-label-in-any-script',
    file: 'lib/reconciliation/core.ts',
    changes: [['    : /\\p{Script=Arabic}/u.test(last.value) &&', '    : true &&']],
  },
  {
    name: 'sup2-wrap-flag-a-balance-line',
    file: 'lib/reconciliation/transaction-references.ts',
    changes: [['      !summaryLabel.test(normalizeHeaderLabel(rest)) &&\n', '']],
  },
  {
    name: 'sup2-s4-balance-heading-unknown',
    file: 'lib/reconciliation/pdf-column-suggestions.ts',
    changes: [['running ap balance|balance|due date|', 'running ap balance|due date|']],
  },
  {
    name: 'sup2-s4-side-line-not-evidence',
    file: 'lib/reconciliation/pdf-column-suggestions.ts',
    changes: [['  if (row.length > header.length) return null;', '  if (row.length !== header.length) return null;']],
  },
  {
    name: 'sup2-s4-side-line-read-by-order',
    file: 'lib/reconciliation/pdf-column-suggestions.ts',
    changes: [[
      '    const column = header.findIndex(\n      (heading) =>\n        word.x < heading.x + heading.width && word.x + word.width > heading.x,\n    );',
      '    const column = previous + 1;',
    ]],
  },
  {
    name: 'sup2-s4-any-heading-left-empty',
    file: 'lib/reconciliation/pdf-column-suggestions.ts',
    changes: [['  return cells.every((cell, i) => cell || sideHeader.test(header[i].text))', '  return cells.every(() => true)']],
  },
  {
    name: 'sup2-s4-crossing-run-split',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['      const column = crossingRuns.has(runs[i]) ? runColumn.get(runs[i])! : col;', '      const column = col;']],
  },
  {
    name: 'sup2-s4-every-run-kept-whole',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['      const column = crossingRuns.has(runs[i]) ? runColumn.get(runs[i])! : col;', '      const column = runColumn.get(runs[i])!;']],
  },
  {
    name: 'sup2-s4-transform-names-its-own-column',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['          column: placed.get(token)! + 1,', '          column: cuts.filter((c) => (token.x / width) * 100 >= c).length + 1,']],
  },
  {
    name: 'ar-pdf-any-header-continues',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["          if (section !== undefined && next === key && scope) {", "          if (section !== undefined && scope) {"]],
  },
  {
    name: 'ar-pdf-continuation-by-customer',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["            (['customer', 'name', 'account', 'currency', 'period'] as const).map(", "            (['customer'] as const).map("]],
  },
  {
    name: 'ar-pdf-orphan-line-unreported',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["        error('AR_PDF_ORPHAN_LINE', at.page, at.line);\n", ""]],
  },
  {
    name: 'ar-pdf-value-first-in-any-direction',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["    if (rtl && (text.endsWith(`:${label}`) || text.endsWith(`: ${label}`)))", "    if ((text.endsWith(`:${label}`) || text.endsWith(`: ${label}`)))"]],
  },
  {
    name: 'ar-pdf-unknown-heading-accepted',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["          known.length !== roles.length ||\n", ""]],
  },
  {
    name: 'ar-pdf-required-heading-optional',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["          REQUIRED.some((r) => !known.includes(r))", "          false"]],
  },
  {
    name: 'ar-pdf-sign-not-checked',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["      if (kind === 'invoice' ? amount < 0 : amount > 0) {", "      if (false) {"]],
  },
  {
    name: 'ar-pdf-zero-is-an-amount',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["  if (!Number.isSafeInteger(value) || value === 0) return undefined;", "  if (!Number.isSafeInteger(value)) return undefined;"]],
  },
  {
    name: 'ar-pdf-period-unchecked',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["      if (date < s.scope.start || date > s.scope.end) {", "      if (false) {"]],
  },
  {
    name: 'ar-pdf-repeated-header-field-accepted',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["        if (pending.fields[field] !== undefined) pending.bad = true;\n", ""]],
  },
  {
    name: 'ar-pdf-document-header-change-ignored',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["          error('AR_PDF_DOCUMENT_HEADER', at.page, at.line);\n", ""]],
  },
  {
    name: 'ar-pdf-value-outside-columns-dropped',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    // Re-anchored in A5: the placement loop moved one level out, the fault unchanged.
    changes: [["        if (!role) outside = true;", "        if (!role) continue;"]],
  },
  {
    name: 'ar-pdf-period-dates-sorted',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["  const [start, end] = dates as string[];", "  const [start, end] = (dates as string[]).sort();"]],
  },
  {
    name: 'ar-pdf-period-backwards-accepted',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["  if (start > end) return null;\n", ""]],
  },
  {
    name: 'ar-pdf-sign-never-joined',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["    if (mark.text !== '-') continue;", "    continue;"]],
  },
  {
    name: 'ar-pdf-sign-either-side',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["        columns.direction === 'rtl' ? mark.x0 - q.x1 : q.x0 - mark.x1;", "        Math.max(mark.x0 - q.x1, q.x0 - mark.x1);"]],
  },
  {
    name: 'ar-pdf-sign-at-any-distance',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["        gap >= -0.5 &&\n        gap <= 0.15 * Math.min(q.height, mark.height)", "        gap >= -0.5"]],
  },
  {
    name: 'ar-pdf-reading-issues-ignored',
    file: 'lib/reconciliation/ar-statement-pdf.ts',
    changes: [["  if (source.readingIssues.length)\n    throw new ArStatementReadError(", "  if (false)\n    throw new ArStatementReadError("]],
  },
  {
    name: "ar-pdf-scope-any-document-header",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["  const sameDocument =\n    reading.document.entity === scope.entity &&\n    reading.document.ledger === scope.ledger;", "  const sameDocument = true;"]],
  },
  {
    name: "ar-pdf-scope-customer-only",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["(Object.keys(wanted) as (keyof ArStatementScope)[]).every(\n      (k) => s.scope![k] === wanted[k],\n    )", "s.scope.customer === wanted.customer"]],
  },
  {
    name: "ar-pdf-scope-first-of-repeated-compared",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["  const compared = chosen.length === 1 ? chosen[0] : null;", "  const compared = chosen.length >= 1 ? chosen[0] : null;"]],
  },
  {
    name: "ar-pdf-scope-repeat-unreported",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["  if (chosen.length > 1)\n    issues.push({", "  if (false)\n    issues.push({"]],
  },
  {
    name: "ar-pdf-scope-not-found-unreported",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["    !chosen.length &&\n", "    false &&\n"]],
  },
  {
    name: "ar-pdf-scope-not-found-despite-unreadable-header",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["    reading.sections.every((s) => s.scope) &&\n", ""]],
  },
  {
    name: "ar-pdf-scope-other-section-members",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["    if (line.section !== compared) {", "    if (false) {"]],
  },
  {
    name: "ar-pdf-scope-errors-isolated-to-compared-section",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["  for (const e of reading.errors) {\n    const issue", "  for (const e of reading.errors.filter((x) => reading.lines.find((l) => l.page === x.page && l.line === x.line)?.section === compared)) {\n    const issue"], ["  for (const e of reading.errors)\n    codesAt.set(", "  for (const e of reading.errors.filter((x) => reading.lines.find((l) => l.page === x.page && l.line === x.line)?.section === compared))\n    codesAt.set("], ["    if (line.kind === 'error' && !codes.includes(line.code!)) {", "    if (line.kind === 'error' && line.section === compared && !codes.includes(line.code!)) {"]],
  },
  {
    name: "ar-pdf-scope-header-lines-counted-apart",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["      const owner =\n", "      const owner = false &&\n"]],
  },
  {
    name: "ar-pdf-scope-structural-total-shown",
    file: "lib/reconciliation/ar-statement-scope.ts",
    changes: [["  const structural = issues.some((i) => i.code.startsWith('AR_PDF_'));", "  const structural = false;"]],
  },
  {
    name: "ar-pdf-statement-reading-not-bound",
    file: "lib/reconciliation/ar.ts",
    changes: [["    file.reading.sha256 !== file.sha256 ||\n", ""]],
  },
  {
    name: "ar-pdf-statement-reading-unconfirmed",
    file: "lib/reconciliation/ar.ts",
    changes: [["    r.confirmed !== true\n  )", "    false\n  )"]],
  },
  {
    name: "ar-pdf-statement-beside-other-ledger-family",
    file: "lib/reconciliation/ar.ts",
    changes: [["  if (statement && (!plain(input.readings[0]) || 'family' in input.readings[0]))", "  if (false)"]],
  },
  {
    name: 'ar-pdf-statement-perspective-ignored',
    file: 'lib/reconciliation/ar.ts',
    changes: [["    !(r.perspective === 'seller-receivable' && r.basis === 'original-movement') ||\n", ""]],
  },
  {
    name: "ar-pdf-life-bytes-parsed-before-hash",
    file: "lib/reconciliation/ar-io.ts",
    changes: [["  if ((await hex(original)) !== sha256) throw new Error('AR_SOURCE_HASH');\n", ""]],
  },
  {
    name: "ar-pdf-life-any-source-name",
    file: "lib/reconciliation/ar-io.ts",
    changes: [["  statement && side === 1 ? /\\.pdf$/i : /\\.(csv|xlsx)$/i;", "  /\\.(csv|xlsx|pdf)$/i;"]],
  },
  {
    name: "ar-pdf-life-session-family-ignored",
    file: "lib/reconciliation/ar-io.ts",
    changes: [["  const familyVersion = statement\n", "  const familyVersion = false\n"]],
  },
  {
    name: "ar-pdf-life-sections-not-exported",
    file: "lib/reconciliation/ar-io.ts",
    changes: [["  if (printed)\n    table(\n      'Statement sections',", "  if (false)\n    table(\n      'Statement sections',"]],
  },
  {
    name: "ar-pdf-life-movement-place-not-exported",
    file: "lib/reconciliation/ar-io.ts",
    changes: [["      ...(printed ? [place(r.pdf)] : []),", "      ...(printed ? [''] : []),"]],
  },
  {
    name: "ar-pdf-life-reply-statement-as-table",
    file: "lib/reconciliation/ar-worker-binding.ts",
    changes: [["      if (file.kind !== 'ar-statement-pdf') assertSourceFile(file);", "      assertSourceFile(file);"]],
  },
  {
    name: "ar-pdf-life-statement-reading-on-ledger-side",
    file: "lib/reconciliation/ar-worker-binding.ts",
    changes: [["    side === 1 && isRecord(reading) && reading.family === 'ar-statement-pdf-1';", "    isRecord(reading) && reading.family === 'ar-statement-pdf-1';"]],
  },
  {
    name: "ar-pdf-life-envelope-any-family",
    file: "lib/reconciliation/protocol.ts",
    changes: [["      !['ar-limited-1', 'ar-scope-details-1', 'ar-statement-pdf-1'].includes(", "      !['ar-limited-1', 'ar-scope-details-1', 'ar-statement-pdf-1', 'ar-statement-pdf-2'].includes("]],
  },
  {
    name: 'sup2-s4-run-across-a-column-gap',
    file: 'lib/reconciliation/pdf.ts',
    changes: [['      runs.push(i > 0 && wordGap(ordered[i - 1], ordered[i]) ? runs[i - 1] : i);', '      runs.push(i > 0 ? runs[i - 1] : i);']],
  },
  {"name": "structure72-side-sheet-always-lenient", "file": "lib/reconciliation/io.ts", "changes": [["setLargeSheetsAside ? unread : undefined,", "unread,"]]},
  {"name": "structure72-large-visible-sheet-in-silence", "file": "lib/reconciliation/import-selection.ts", "changes": [["sheet.unread && !sheet.unread.hidden", "false"]]},
  {"name": "structure72-hidden-large-sheet-blocks", "file": "lib/reconciliation/import-selection.ts", "changes": [["sheet.unread && !sheet.unread.hidden", "sheet.unread"]]},
  {"name": "structure72-all-sheets-large-accepted", "file": "lib/reconciliation/io.ts", "changes": [["if (large && !sheets.some((sheet) => sheet.rows.length))", "if (false)"]]},
  {"name": "structure72-cells-limit-not-set-aside", "file": "lib/reconciliation/io.ts", "changes": [["if (sheet.rowCount * sheet.columnCount > 1000000)\n        unread", "if (false)\n        unread"]]},
  {"name": "structure72-damage-treated-as-size", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["if (!tooLargeSheets || !(error instanceof SheetTooLarge)) throw error;", "if (!tooLargeSheets) throw error;"]]},
  {"name": "structure72-unread-sheet-may-claim-rows", "file": "lib/reconciliation/protocol.ts", "changes": [["(sheet.rows.length > 0 ||\n            !isRecord(sheet.unread)", "(!isRecord(sheet.unread)"]]},
  {"name": "structure72-unread-sheet-can-be-picked", "file": "lib/reconciliation/sheet-visibility.ts", "changes": [["if (sheet.unread) return;", ""]]},
  {"name": "structure72-workpaper-omits-unread", "file": "lib/reconciliation/io.ts", "changes": [[".filter((sheet) => sheet.unread)\n", ".filter(() => false)\n"]]},
  {"name": "structure72-restore-refuses-unread", "file": "lib/reconciliation/session.ts", "changes": [["      4096,\n      true,\n", "      4096,\n      false,\n"]]},
  {"name": "structure72-rival-column-ignored", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["named.length === 1 && like.every((i) => i === named[0])", "named.length === 1"]]},
  {"name": "structure72-two-abbreviations-first-wins", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["named.length === 1 && like", "named.length >= 1 && like"], ["like.every((i) => i === named[0])", "like.every((i) => named.includes(i))"]]},
  {"name": "structure72-two-currencies-ignored", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["competes('currencyColumn', label)).length > 1", "competes('currencyColumn', label)).length > 99"]]},
  {"name": "structure72-heading-settles-on-a-line", "file": "lib/reconciliation/core.ts", "changes": [["((above < m.header && statesDay(settled))", "((false && statesDay(settled))"]]},
  {"name": "structure72-second-own-table-ignored", "file": "lib/reconciliation/core.ts", "changes": [["(isHeader(row) || ownNames(row))", "isHeader(row)"]]},
  {"name": "structure72-remaining-taken-as-movement", "file": "lib/reconciliation/core.ts", "changes": [["/^(?:outstanding|remaining|المتبقي|الرصيد المتبقي)", "/^(?:none)"]]},
  {"name": "structure72-net-beside-discount", "file": "lib/reconciliation/core.ts", "changes": [["(?:vat|tax|discount|gross|total|ضريبة|الضريبة|القيمة المضافة|(?:قيمة )?(?:ال)?خصم|", "(?:vat|tax|gross|total|ضريبة|الضريبة|القيمة المضافة|"]]},
  {"name": "structure72-quick-look-misses-abbreviation", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["*(?:a\\P{L}*t\\P{L}*e|t)", "*a\\P{L}*t\\P{L}*e"]]},
  {"name": "structure72-template-any-sheet", "file": "lib/reconciliation/mapping-template.ts", "changes": [["return found.length === 1 ?", "return found.length ?"]]},
  {"name": "structure72-template-hidden-sheet", "file": "lib/reconciliation/mapping-template.ts", "changes": [["if (sheet.unread || isHiddenSheet(sheet)) return [];", "if (sheet.unread) return [];"]]},
  {"name": "structure72-template-mark-ignores-order", "file": "lib/reconciliation/mapping-template.ts", "changes": [["const text = JSON.stringify(names);", "const text = JSON.stringify([...names].sort());"]]},
  {"name": "structure72-template-keeps-words", "file": "lib/reconciliation/mapping-template.ts", "changes": [["return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');", "return names.join('|');"]]},
  {"name": "structure72-neighbour-read-as-a-name", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["competes(field, wholeWords(label.replace(/[-/\\\\]+/g, ' ')))", "competes(field, label)"]]},
  {"name": "structure72-stated-line-as-names", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [[" || /[:：]/.test(cell))", ")"]]},
  {"name": "structure72-separator-line-as-names", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["return below.length > 0 && !underNames(below);", "return below.length > 0;"]]},
  {"name": "structure72-heading-currency-unstated", "file": "lib/reconciliation/scope-inference.ts", "changes": [[": headingCurrency(raw)?.code;", ": undefined;"]]},
  {"name": "structure72-two-heading-currencies", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["        .size > 1)", "        .size > 99)"]]},
  {"name": "structure72-ambiguous-currency-word", "file": "lib/reconciliation/header-labels.ts", "changes": [["[/^رس$/, 'SAR']", "[/^(?:رس|ريال)$/, 'SAR']"]]},
  {"name": "structure72-balance-beside-sides", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["  if (besideSides && everyPart(remains, whole[picked] ?? '')) return -1;\n", ""]]},
  {"name": "structure72-net-beside-sides", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["return own.length || besideSides ? -1", "return own.length ? -1"]]},
  {"name": "structure72-stored-amount-any-digits", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["decimalIdentity(text) === decimalIdentity(value.toPrecision(17));", "text.length > 0;"]]},
  {"name": "structure72-stored-amount-unsafe-integer", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["Math.abs(value) <= Number.MAX_SAFE_INTEGER &&\n  decimalIdentity(text)", "decimalIdentity(text)"]]},
  {"name": "structure72-stored-amount-refused", "file": "lib/reconciliation/stored-number.ts", "changes": [["!sheet.numericCells?.[key]?.fullSpelling) return issues;", "true) return issues;"]]},
  {"name": "structure72-stored-document-number", "file": "lib/reconciliation/core.ts", "changes": [["amounts.includes(column) && column !== mapping.reference", "true"]]},
  {"name": "structure72-stored-amount-format-unread", "file": "lib/reconciliation/format-inference.ts", "changes": [["amountColumns.includes(column) && column !== mapping.reference", "false"]]},
  {"name": "structure72-opening-without-proof", "file": "lib/reconciliation/core.ts", "changes": [["      running.length === 1 &&\n      stated.length === 1 &&\n      (row[running[0]]?.trim() ?? '').replace(/^[-−]/, '') ===\n        stated[0].replace(/^[-−]/, '')", "      running.length === 1"]]},
  {"name": "structure72-opening-anywhere", "file": "lib/reconciliation/core.ts", "changes": [["    leading &&\n    date &&\n    openingLine.test(openingText(reference))", "    date &&\n    openingLine.test(openingText(reference))"]]},
  {"name": "structure72-printed-number-any-tail", "file": "lib/reconciliation/printed-document.ts", "changes": [["(?=$|\\s*\\()/;\nconst start", "/;\nconst start"]]},
  {"name": "structure72-printed-number-repeated", "file": "lib/reconciliation/printed-document.ts", "changes": [["return a.length === 1 && b.length === 1", "return a.length && b.length"]]},
  {"name": "structure72-printed-number-no-year", "file": "lib/reconciliation/printed-document.ts", "changes": [["([/_-])((?:19|20)\\d{2})", "([/_-])(\\d{4})"]]},
  {"name": "structure72-printed-pair-approved", "file": "lib/reconciliation/cases.ts", "changes": [["      'Needs Review',\n      [s],\n      [l],\n      PRINTED_DOCUMENT_RULE,", "      'Matched',\n      [s],\n      [l],\n      PRINTED_DOCUMENT_RULE,"]]},
  {"name": "structure72-printed-pair-any-sign", "file": "lib/reconciliation/cases.ts", "changes": [["Math.sign(s.amount) !== Math.sign(l.amount) ||\n      rejectedGroup([s], [l])", "rejectedGroup([s], [l])"]]},
  {"name": "structure72-printed-pair-after-refusal", "file": "lib/reconciliation/cases.ts", "changes": [["Math.sign(s.amount) !== Math.sign(l.amount) ||\n      rejectedGroup([s], [l])", "Math.sign(s.amount) !== Math.sign(l.amount)"]]},
  {"name": "structure72-printed-pair-same-text", "file": "lib/reconciliation/cases.ts", "changes": [["      s.reference.trim() === l.reference.trim() ||\n      s.amount === 0 ||\n      Math.sign", "      s.amount === 0 ||\n      Math.sign"]]},
  {"name": "structure72-document-number-with-gaps", "file": "lib/reconciliation/import-selection.ts", "changes": [["dated.every((row) => row[documents[0]]?.trim())", "dated.some((row) => row[documents[0]]?.trim())"]]},
  {"name": "structure72-document-number-beside-rival", "file": "lib/reconciliation/import-selection.ts", "changes": [["at(otherNumber).some((column) => column !== documents[0]) ||", "false ||"]]},
  {"name": "structure72-document-number-left-open", "file": "lib/reconciliation/import-selection.ts", "changes": [["? { ...mapping, reference: documents[0] }", "? mapping"]]},
  {"name": "structure72-stored-amount-listed-as-issue", "file": "lib/reconciliation/import-selection.ts", "changes": [["const kept = amount ? amountIssues(sheet, row, column - 1) : messages;", "const kept = messages;"]]},
  {"name": "structure72-missing-texts-read", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["if (textsNeeded > texts)", "if (false)"]]},
  {"name": "structure72-missing-last-text-read", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["Number(raw) + 1,", "Number(raw),"]]},
  {"name": "structure72-stretched-heading-unread", "file": "lib/reconciliation/header-labels.ts", "changes": [["value.normalize('NFKC').replace(/\\u0640/g, '')", "value.normalize('NFKC')"]]},
  {"name": "structure72-weak-name-wins", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["return own.length || besideSides ? -1 : picked", "return besideSides ? -1 : picked"]]},
  {"name": "structure72-unknown-rival-ignored", "file": "lib/reconciliation/core.ts", "changes": [["if (unknownRival(", "if (false && unknownRival("]]},
  {"name": "structure72-every-column-a-rival", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["        !elsewhere[field].test(", "        !/^$/.test("]]},
  {"name": "structure72-pair-word-alone", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["    pairWord.test(whole[named[0]]) &&", "    false &&"]]},
  {"name": "structure72-supplier-number-not-preferred", "file": "lib/reconciliation/import-selection.ts", "changes": [["    supplierDocument.test(wholeWords(name)) &&", "    /^external document number$/.test(wholeWords(name)) &&"]]},
  {"name": "structure72-amount-before-tax", "file": "lib/reconciliation/core.ts", "changes": [["    says(/^(?:vat|tax|", "    says(/^(?:never|"], ["|(?:قيمة )?(?:ال)?ضريبة|القيمة المضافة)(?=$|[\\s\\d(%_])", "|none)(?=$|[\\s\\d(%_])"]]},
  {"name": "structure72-document-number-as-rival", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["        !(documents.test(label) && !money.test(label)) &&\n", ""]]},
  {"name": "structure72-bank-day-wins", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["if (field === 'date' && own.length === 1) return own[0];", "if (field === 'date') return picked;"]]},
  {"name": "structure72-shape-opening-hamza-as-another-word", "file": "lib/reconciliation/header-labels.ts", "changes": [["    .replace(/[أإآ]/g, alef);", "    .replace(/[أآ]/g, alef);"]]},
  {"name": "structure72-shape-opening-beside-another-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (still || size(net(start.amounts!)) === brought) &&\n", ""]]},
  {"name": "structure72-shape-opening-next-line-not-checked", "file": "lib/reconciliation/non-movement.ts", "changes": [["      leadsTo(brought, next)\n", "      true\n"]]},
  {"name": "structure72-shape-opening-with-a-document-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (openingNumber.test(number) || saysOpening(number)) &&\n", ""], ["        openingNumber.test(text) ||\n", "        openingNumber.test(text) ||\n        column === mapping.reference ||\n"]]},
  {"name": "structure72-shape-dated-total-balance-moves", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (stays === balanceOf(prior))\n", "        if (true as boolean)\n"]]},
  {"name": "structure72-shape-dated-total-any-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["(known && numberless && turned === (order !== lines)) || summed", "true"]]},
  {"name": "structure72-shape-dated-total-without-a-sum", "file": "lib/reconciliation/non-movement.ts", "changes": [["return numberless && summed && (known || twoSided(line));", "return numberless && (known || twoSided(line));"]]},
  {"name": "structure72-shape-dated-total-numbered-invoice", "file": "lib/reconciliation/non-movement.ts", "changes": [["return numberless && summed && (known || twoSided(line));", "return summed && (known || twoSided(line));"]]},
  {"name": "structure72-shape-branch-total-from-the-start", "file": "lib/reconciliation/non-movement.ts", "changes": [["          (several(parts) && same(line.amounts!, part)) ||\n", ""]]},
  {"name": "structure72-shape-page-line-on-a-broken-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["        follows(from, next) &&\n        (!beside", "        (!beside"]]},
  {"name": "structure72-shape-page-line-with-another-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["(!beside(line) || balanceOf(line) === from)", "true"]]},
  {"name": "structure72-shape-party-name-as-a-page-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (ofThePage(line) || within(line, at)) &&\n      // Beside", "      // Beside"]]},
  {"name": "structure72-shape-page-title-spacing", "file": "lib/reconciliation/non-movement.ts", "changes": [["value.trim().replace(/\\s+/g, ' ')).filter", "value.trim()).filter"]]},
  {"name": "structure72-shape-sum-in-a-merged-note", "file": "lib/reconciliation/non-movement.ts", "changes": [["says(column)) && !statesSum(value)", "says(column))"]]},
  {"name": "structure72-shape-sum-in-a-lone-note", "file": "lib/reconciliation/non-movement.ts", "changes": [["      if (statesSum(once(line.row))) return;\n", ""]]},
  {"name": "structure72-shape-closing-under-any-words", "file": "lib/reconciliation/non-movement.ts", "changes": [["      balanceOf(line) === balanceOf(lines[last]) &&", "      true &&"]]},
  {"name": "structure72-shape-turned-days-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (turned.length)", "  if (false)"]]},
  {"name": "structure72-shape-turned-days-without-an-order", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["    certain.some(({ date }, i) => i > 0 && date < certain[i - 1].date)", "    false"]]},
  {"name": "structure72-shape-old-day-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (old.length)", "  if (false)"]]},
  {"name": "structure72-shape-numbered-total-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (total.length)", "  if (false)"]]},
  {"name": "structure72-shape-still-balance-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["balance(row) === balance(transactions[at - 1].row)", "false"]]},
  {"name": "structure72-shape-unproven-opening-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (opening.length)", "  if (false)"]]},
  {"name": "structure72-shape-bare-number-ignored", "file": "lib/reconciliation/import-selection.ts", "changes": [["return rival ? { ...mapping, reference: -1 } : mapping;", "return mapping;"]]},
  {"name": "structure72-shape-serial-as-a-document", "file": "lib/reconciliation/import-selection.ts", "changes": [["(?=.*\\p{Nd}{3})[\\p{L}\\p{N}][\\p{L}\\p{N}/._-]{3,}", "(?=.*\\p{Nd})[\\p{L}\\p{N}/._-]+"]]},
  {"name": "structure72-shape-unnamed-date-beside-another", "file": "lib/reconciliation/unnamed-date.ts", "changes": [["    if (dated.length > 1) return -1;\n", ""]]},
  {"name": "structure72-shape-unnamed-date-on-few-lines", "file": "lib/reconciliation/unnamed-date.ts", "changes": [["(row[column] ?? '')).length * 3 >= rows.length * 2", "(row[column] ?? '')).length > 0"]]},
  {"name": "structure72-shape-named-column-as-unnamed-date", "file": "lib/reconciliation/unnamed-date.ts", "changes": [["    !names[column]?.trim() &&\n", ""]]},
  {"name": "structure72-shape-unnamed-date-heading-above", "file": "lib/reconciliation/unnamed-date.ts", "changes": [["    !dateWord.test(sheet.rows[mapping.header - 1]?.[column] ?? '') &&\n", ""]]},
  {"name": "structure72-shape-unnamed-date-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["unnamedDateColumn(sheet, mapping) === mapping.date", "false"]]},
  {"name": "structure72-shape-oversized-sheet-for-every-reader", "file": "lib/reconciliation/io.ts", "changes": [["(total > MAX_UNPACKED && !setAside) || size", "size"]]},
  {"name": "structure72-shape-oversized-more-sheets-than-needed", "file": "lib/reconciliation/io.ts", "changes": [["    if (total <= MAX_UNPACKED) break;\n", ""]]},
  {"name": "structure72-shape-oversized-smallest-sheet-first", "file": "lib/reconciliation/io.ts", "changes": [["b.size - a.size", "a.size - b.size"]]},
  {"name": "structure72-shape-oversized-sheet-unpacked", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["    if (packedParts.has(path)) {", "    if (false) {"]]},
  {"name": "structure72-shape-empty-tail-with-a-formula", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["?(?:v|f|is)[", "?(?:v|is)["]]},
  {"name": "structure72-shape-empty-tail-refused", "file": "lib/reconciliation/xlsx-namespaces.ts", "changes": [["error.limit === 'rows' ? withoutEmptyTail(xml) : undefined", "undefined as string | undefined"]]},
  {"name": "structure72-shape-shared-currency-name-in-silence", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["      else if (codes.includes(scope.currency.toUpperCase()))\n        result.warnings.push(", "      else if (codes.includes(scope.currency.toUpperCase()))\n        [].push.call([], "]]},
  {"name": "structure72-shape-shared-currency-name-any-scope", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["codes.includes(scope.currency.toUpperCase())", "codes.length"]]},
  {"name": "structure72-shape-stated-currency-first-word-only", "file": "lib/reconciliation/currency-names.ts", "changes": [["all.filter((code) => next.includes(code))", "(void next, all)"]]},
  {"name": "structure72-shape-period-order-guessed", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["orders.size === 1", "orders.size > 0"]]},
  {"name": "structure72-shape-period-runs-backwards", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["if (ends[0] <= ends[1]) orders", "orders"]]},
  {"name": "structure72-shape-line-before-the-period-in-silence", "file": "lib/reconciliation/core.ts", "changes": [["if (early.length && start", "if (false && start"]]},
  {"name": "structure72-shape-net-amount-beside-an-amount", "file": "lib/reconciliation/core.ts", "changes": [["الرصيد المتبقي|الصافي|صافي المبلغ|المبلغ الصافي)(?:\\s*\\([a-z]{3}\\))?$/i,\n    debit", "الرصيد المتبقي|الصافي)(?:\\s*\\([a-z]{3}\\))?$/i,\n    debit"]]},
  {"name": "structure72-shape-hijri-day-beside-the-day", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["|استحقاق|هجري|^التاريخ ه$/", "|استحقاق/"]]},
  {"name": "structure72-shape-currency-beside-brackets", "file": "lib/reconciliation/amount-marks.ts", "changes": [["۰-۹−)-])", "۰-۹−-])"]]},
  {"name": "structure72-shape-invoice-items-that-do-not-add-up", "file": "lib/reconciliation/non-movement.ts", "changes": [["      same(sum, parent.amounts) &&\n", ""]]},
  {"name": "structure72-shape-invoice-items-on-a-broken-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (!after.length || sense(parent, after[0]) === step)\n", "      true\n"]]},
  {"name": "structure72-shape-invoice-items-beside-a-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["      balances.every((column) => !cell(line.row, column)) &&\n", ""]]},
  {"name": "structure72-shape-invoice-items-with-another-document", "file": "lib/reconciliation/non-movement.ts", "changes": [["      ['', number].includes(cell(line.row, mapping.reference)) &&\n", ""]]},
  {"name": "structure72-shape-invoice-items-of-another-day", "file": "lib/reconciliation/non-movement.ts", "changes": [[" &&\n      ['', day].includes(cell(line.row, mapping.date));", ";"]]},
  {"name": "structure72-shape-second-heading-sides-changed", "file": "lib/reconciliation/non-movement.ts", "changes": [["i ? 'credit' : 'debit'", "namesField('debit', cell(row, column)) ? 'debit' : 'credit'"]]},
  {"name": "structure72-shape-second-heading-without-a-day", "file": "lib/reconciliation/non-movement.ts", "changes": [["    namesField('date', cell(row, mapping.date)) &&\n", ""]]},
  {"name": "structure72-shape-opening-at-the-end-asked", "file": "lib/reconciliation/non-movement.ts", "changes": [["  for (const [start, next] of openings) {", "  for (const [start, next] of openings.slice(0, 1)) {"]]},
  {"name": "structure72-shape-opening-at-the-end-any-order", "file": "lib/reconciliation/non-movement.ts", "changes": [["[downward(newer) ? lines[tail] : undefined, newer.at(-1)],", "[lines[tail], newer.at(-1)],"]]},
  {"name": "structure72-shape-uncounted-lines-in-silence", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (uncounted.length)", "  if (false)"]]},
  {"name": "structure72-shape-counted-lines-doubted", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["          ? -1\n          : 0;", "          ? -1\n          : 1;"]]},
  {"name": "structure72-shape-invoice-items-either-way", "file": "lib/reconciliation/non-movement.ts", "changes": [["sense(parent, after[0]) === step", "!!sense(parent, after[0])"]]},
  {"name": "structure72-shape-uncounted-lines-either-way", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["if (!steps.size || steps.has(way)) uncounted", "uncounted"]]},
  {"name": "structure72-shape-second-heading-read-by-the-first", "file": "lib/reconciliation/core.ts", "changes": [["      if (changed)\n", "      if (false)\n"]]},
  {"name": "structure72-shape-second-heading-balance-as-an-amount", "file": "lib/reconciliation/changed-heading.ts", "changes": [["      namesBalance(name) ||\n", ""]]},
  {"name": "structure72-shape-second-heading-never-ends", "file": "lib/reconciliation/core.ts", "changes": [["keepsHeading(row, mapping)", "false"]]},
  {"name": "structure72-shape-words-as-a-second-heading", "file": "lib/reconciliation/changed-heading.ts", "changes": [["row.filter((value) => value.trim()).length > 2 &&", "row.length > 2 &&"]]},
  {"name": "structure72-shape-heading-in-another-currency", "file": "lib/reconciliation/header-labels.ts", "changes": [["    .flatMap((part) => headingCurrency(part)?.code ?? []),", "    .flatMap((part) => (void part, [])),"]]},
  {"name": "structure72-shape-unsigned-read-as-printed", "file": "lib/reconciliation/amount-marks.ts", "changes": [["    if (!unsigned) return none;", "    if (!unsigned || unsigned.rows) return none;"]]},
  {"name": "structure72-shape-unsigned-ways-not-applied", "file": "lib/reconciliation/amount-marks.ts", "changes": [["value * (marks.ways.get(rn) ?? 1)", "value"]]},
  {"name": "structure72-shape-unsigned-partial-proof", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["  return open.length ? {", "  return open.length > 1 ? {"]]},
  {"name": "structure72-shape-unsigned-newest-first", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["up.ways.size > down.ways.size ? up : down", "down"]]},
  {"name": "structure72-shape-unsigned-across-zero", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["way !== before && from) turns", "way !== before) turns"]]},
  {"name": "structure72-shape-unsigned-first-line-by-kind", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["      return [...own][0];", "      break;"]]},
  {"name": "structure72-shape-unsigned-kinds-ignored", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["if (rows.length && roles.some(({ role }) => role === 'Invoice'))", "if (false)"]]},
  {"name": "structure72-shape-unsigned-lone-label-unsaid", "file": "lib/reconciliation/core.ts", "changes": [["  if (marks.doubt) result.warnings.push(marks.doubt);\n", ""]]},
  {"name": "structure72-shape-unsigned-ways-unsaid", "file": "lib/reconciliation/core.ts", "changes": [["  if (marks.falls)\n", "  if (marks.falls && !marks.ways)\n"]]},
  {"name": "structure72-shape-remaining-as-the-movement", "file": "lib/reconciliation/core.ts", "changes": [["      named(/^(?:(?:transaction|movement) (?:amount|value)|(?:قيمة|مبلغ) (?:الحركة|العملية))$/i))", "      false)"]]},
  {"name": "structure72-shape-unsigned-check-either-way", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["            ? t.amount === printed * side * mapping.multiplier\n", "            ? Math.abs(t.amount) === Math.abs(printed)\n"]]},
  {"name": "structure72-shape-unsigned-check-without-balance", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["steps?.both ? steps : undefined", "undefined"]]},
  {"name": "structure72-shape-unsigned-kind-in-a-longer-text", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["            opens.find(([, words]) => words.test(value))?.[0] ??\n", ""]]},
  {"name": "structure72-shape-unsigned-kind-against-its-proof", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["(role === 'Payment' || role === 'Credit Note') && !ways.has(rn)", "role === 'Payment' || role === 'Credit Note'"]]},
  {"name": "structure72-chain-two-languages-unknown", "file": "lib/reconciliation/balance-column.ts", "changes": [["  if (usual.test(label)) return true;\n", "  return usual.test(label);\n"]]},
  {"name": "structure72-chain-any-part-names-the-balance", "file": "lib/reconciliation/balance-column.ts", "changes": [["  return parts.every((part) =>\n    other.test(", "  return parts.some((part) =>\n    other.test("]]},
  {"name": "structure72-chain-second-balance-hides-the-first", "file": "lib/reconciliation/balance-column.ts", "changes": [["  return first.length ? first : found(namesBalance);", "  return found(namesBalance);"]]},
  {"name": "structure72-chain-balance-taken-as-the-amount", "file": "lib/reconciliation/core.ts", "changes": [["  if (m.amount >= 0 && sourceSheet && runsOverOthers(sourceSheet, m.header, m.amount))\n", "  if (false)\n"]]},
  {"name": "structure72-chain-first-amount-is-its-balance", "file": "lib/reconciliation/balance-column.ts", "changes": [["    if (from && to) {\n", "    if (from !== undefined) {\n"]]},
  {"name": "structure72-chain-credit-without-its-sign", "file": "lib/reconciliation/balance-column.ts", "changes": [["  return /^[-(]|-$/.test(plain) ? -size : size;", "  return size;"]]},
  {"name": "structure72-chain-one-step-is-a-running-balance", "file": "lib/reconciliation/balance-column.ts", "changes": [["  return moved > 1 && moved > 2 * still;", "  return moved > 0;"]]},
  {"name": "structure72-chain-line-off-the-balance-unsaid", "file": "lib/reconciliation/balance-chain.ts", "changes": [["    if (from !== undefined) broken.push(row);\n", ""]]},
  {"name": "structure72-chain-few-steps-are-a-chain", "file": "lib/reconciliation/balance-chain.ts", "changes": [["vouched >= 3 && vouched >= 3 * best.broken.length", "held.size >= 2"]]},
  {"name": "structure72-chain-any-column-is-a-chain", "file": "lib/reconciliation/balance-chain.ts", "changes": [["vouched >= 3 && vouched >= 3 * best.broken.length", "true"]]},
  {"name": "structure72-chain-oldest-first-only", "file": "lib/reconciliation/balance-chain.ts", "changes": [["  const orders = [steps, [...steps].reverse()];", "  const orders = [steps];"]]},
  {"name": "structure72-chain-side-of-the-balance-forgotten", "file": "lib/reconciliation/balance-chain.ts", "changes": [["sure ? [from] : [from, -from]", "[from, -from]"]]},
  {"name": "structure72-chain-balance-never-passes-zero", "file": "lib/reconciliation/balance-chain.ts", "changes": [["      .find((value) => Math.abs(value) === balance);", "      .find((value) => value === balance || value === -balance && from! < 0);"]]},
  {"name": "structure72-chain-daily-balance-is-a-fault", "file": "lib/reconciliation/balance-chain.ts", "changes": [["[start + way * amount, start + way * together]", "[start + way * amount]"]]},
  {"name": "structure72-chain-left-out-line-is-a-fault", "file": "lib/reconciliation/balance-chain.ts", "changes": [["    if (last && gap(last, row)) {", "    if (false) {"]]},
  {"name": "structure72-chain-note-under-the-table-unsaid", "file": "lib/reconciliation/balance-chain.ts", "changes": [["    after: [...told],", "    after: [],"]]},
  {"name": "structure72-chain-note-under-the-total-unsaid", "file": "lib/reconciliation/balance-chain.ts", "changes": [["      totals.length === 1 && before > 2\n", "      false\n"]]},
  {"name": "structure72-chain-each-month-total-is-the-last", "file": "lib/reconciliation/balance-chain.ts", "changes": [["totals.length === 1 && before > 2", "totals.length && before > 2"]]},
  {"name": "structure72-chain-same-heading-again-as-another", "file": "lib/reconciliation/changed-heading.ts", "changes": [["    if (normalizeHeaderLabel(name) === normalizeHeaderLabel(read[column] ?? ''))\n      return false;\n", ""]]},
  {"name": "structure72-chain-carried-over-not-a-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["مرحل|منقول|مدور|ما قبله|(?:في", "مرحل|منقول|ما قبله|(?:في"]]},
  {"name": "structure72-names-joined-by-a-line-unknown", "file": "lib/reconciliation/header-labels.ts", "changes": [["  if (both) return both.every((part) => pattern.test(part));\n", "  if (both && /\\s\\/\\s|\\|/.test(label)) return both.every((part) => pattern.test(part));\n"]]},
  {"name": "structure72-names-one-language-is-enough", "file": "lib/reconciliation/header-labels.ts", "changes": [["both.every((part) => pattern.test(part))", "both.some((part) => pattern.test(part))"]]},
  {"name": "structure72-names-two-currencies-in-one-heading", "file": "lib/reconciliation/header-labels.ts", "changes": [["  if (new Set(codes).size > 1) return;\n", ""]]},
  {"name": "structure72-names-currency-inside-a-heading-unseen", "file": "lib/reconciliation/header-labels.ts", "changes": [["  ...withoutCurrencies(value).codes,\n", ""]]},
  {"name": "structure72-names-three-parts-are-two", "file": "lib/reconciliation/header-labels.ts", "changes": [["parts.length !== 2 ||", "parts.length < 2 ||"]]},
  {"name": "structure72-names-own-names-in-one-language-only", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["  twoLanguages(label)?.map(wholeWords).join(' / ') ??\n", ""]]},
  {"name": "structure72-names-weak-name-in-two-languages", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["!name && label.split(' / ').every((part) => name.test(part))", "!name && name.test(label)"]]},
  {"name": "structure72-names-ledger-ends-without-proof", "file": "lib/reconciliation/non-movement.ts", "changes": [["    ledger.reduce((sum, line) => sum + net(line.amounts!), 0n) === 0n\n", "    true\n"]]},
  {"name": "structure72-names-ledger-ends-with-a-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["        net(line.amounts!) !== 0n &&\n        openingNumber.test(cell(line.row, mapping.reference)),\n", "        net(line.amounts!) !== 0n,\n"]]},
  {"name": "structure72-names-side-word-before-the-name", "file": "lib/reconciliation/non-movement.ts", "changes": [["replace(/^(?:to|by) /i, '')", "trim()"]]},
  {"name": "structure72-names-ledger-foot-unsaid", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (closed.length)\n", "  if (false)\n"]]},
  {"name": "structure72-names-ledger-foot-total", "file": "lib/reconciliation/non-movement.ts", "changes": [[" ||\n              same(line.amounts!, add(add(all, opened), ended))", ""]]},
  {"name": "structure72-names-daily-opening-unproven", "file": "lib/reconciliation/non-movement.ts", "changes": [["      leadsTo(brought, next)\n", "      follows(brought, next)\n"]]},
  {"name": "structure72-names-total-hides-the-opening", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (line.amounts || beside(line)) &&\n      (opensLine(line.row, mapping) || line.row.some(opens)),", "      !!line.amounts || beside(line),"]]},
  {"name": "structure72-names-zero-is-a-document-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["|0+|(?:op(?:e?n", "|(?:op(?:e?n"]]},
  {"name": "structure72-names-lines-up-to-the-balance-not-checked", "file": "lib/reconciliation/non-movement.ts", "changes": [["until < 0 || !rest.slice(0, until + 1).every(clean)", "until < 0"]]},
  {"name": "structure72-names-remark-hides-the-opening", "file": "lib/reconciliation/non-movement.ts", "changes": [["          ((still &&\n            (/\\p{L}/u.test(text) ||", "          ((still &&\n            (false ||"]]},
  {"name": "structure72-names-remark-beside-a-figure", "file": "lib/reconciliation/non-movement.ts", "changes": [["          ((still &&\n            (/\\p{L}/u.test(text) ||", "          (/\\p{L}/u.test(text) || (still &&\n            (/\\p{L}/u.test(text) ||"]]},
  {"name": "structure72-names-figure-in-the-remark", "file": "lib/reconciliation/non-movement.ts", "changes": [["            (/\\p{L}/u.test(text) ||\n              // The rate", "            (true ||\n              // The rate"]]},
  {"name": "structure73-charges-one-step", "file": "lib/reconciliation/charge-columns.ts", "changes": [["steps > 1 && settled > 0", "settled > 0"]]},
  {"name": "structure73-charges-no-payment", "file": "lib/reconciliation/charge-columns.ts", "changes": [["steps > 1 && settled > 0", "steps > 1"]]},
  {"name": "structure73-charges-any-balance", "file": "lib/reconciliation/charge-columns.ts", "changes": [["(from !== undefined && !follows)", "false"], ["if (follows) {\n          steps++;", "if (from !== undefined) {\n          steps++;"]]},
  {"name": "structure73-charges-line-without-day", "file": "lib/reconciliation/charge-columns.ts", "changes": [["else if (net && follows) {", "else if (false) {"]]},
  {"name": "structure73-lowers-before-days", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["return { datesAbove, lowers: [] };", ";"]]},
  {"name": "structure73-charges-newest-first", "file": "lib/reconciliation/charge-columns.ts", "changes": [["proves(below) || proves([...below].reverse())", "proves(below)"]]},
  {"name": "structure73-charges-empty-payments", "file": "lib/reconciliation/charge-columns.ts", "changes": [["if (!below.some((i) => payments.some((n) => read(i, n)))) return;", ""]]},
  {"name": "structure73-charges-open-items", "file": "lib/reconciliation/core.ts", "changes": [["(m.amount < 0 || [...sides.charges, ...sides.payments].includes(m.amount))", "true"]]},
  {"name": "structure73-charges-unproven-read", "file": "lib/reconciliation/core.ts", "changes": [["    m.amount = -1;\n    if (sides.proven)", "    if (sides.proven) m.amount = -1;\n    if (sides.proven)"]]},
  {"name": "structure73-charges-direction", "file": "lib/reconciliation/statement-direction.ts", "changes": [["      multiplier: 1,\n      balanceColumn: pair.proven.balance,", "      multiplier: -1,\n      balanceColumn: pair.proven.balance,"]]},
  {"name": "structure73-negative-any-step", "file": "lib/reconciliation/negative-sides.ts", "changes": [["(debit && credit) || Math.abs(step) !== Math.abs(debit + credit)", "debit && credit"]]},
  {"name": "structure73-negative-against-sign", "file": "lib/reconciliation/negative-sides.ts", "changes": [["step * way !== debit - credit &&", "false &&"]]},
  {"name": "structure73-negative-habit", "file": "lib/reconciliation/negative-sides.ts", "changes": [["step * way !== debit - credit &&", "step * way !== debit - credit ||"]]},
  {"name": "structure73-negative-two-ways", "file": "lib/reconciliation/negative-sides.ts", "changes": [["if (way !== undefined && way !== own) return none;", ""]]},
  {"name": "structure73-negative-plain-step", "file": "lib/reconciliation/negative-sides.ts", "changes": [["if (Math.abs(step) !== Math.abs(net)) return none;", ""]]},
  {"name": "structure73-beside-never", "file": "lib/reconciliation/core.ts", "changes": [["rows.slice(m.header + 1)).length)\n", "rows.slice(m.header + 1)).length > 9)\n"]]},
  {"name": "structure73-beside-mixed", "file": "lib/reconciliation/core.ts", "changes": [["if (tables.size > 1)", "if (tables.size > 2)"]]},
  {"name": "structure73-beside-due-date", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["استحقاق|انتهاء|صلاحية/.test(nameOnly(label)) &&", "انتهاء|صلاحية/.test(nameOnly(label)) &&"]]},
  {"name": "structure73-beside-long-name", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["[1, 2].every((next) => !!labels[i + next]?.trim()))", "false)"]]},
  {"name": "structure73-document-kinds", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["numbers.length * 4 >= held.length * 3 &&", ""], ["/^(?=.*\\p{Nd})[\\p{L}\\p{N}][\\p{L}\\p{N} ./_#-]*$/u.test(value) &&", ""]]},
  {"name": "structure73-document-repeated", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["new Set(numbers).size * 4 >= numbers.length * 3", "true"]]},
  {"name": "structure73-document-amounts", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["!/[.,٫]\\p{Nd}{1,3}$/u.test(value) &&", ""]]},
  {"name": "structure73-document-rival", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["whole.some((label, i) => i !== found[0] && competes('reference', label))", "false"]]},
  {"name": "structure73-branch-restarts", "file": "lib/reconciliation/non-movement.ts", "changes": [["branchWords.test(plainArabic(once(line.row))) &&\n    goesOn(line, at);", "branchWords.test(plainArabic(once(line.row)));"]]},
  {"name": "structure73-branch-any-name", "file": "lib/reconciliation/non-movement.ts", "changes": [["branchWords.test(plainArabic(once(line.row))) &&\n    goesOn(line, at);", "goesOn(line, at);"]]},
  {"name": "structure73-gross-any-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["line.amounts?.[0] === gross", "!!gross"]]},
  {"name": "structure73-two-balances-known", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (!known) return -1;\n", ""], ["      known &&\n      balances.every(", "      balances.every("]]},
  {"name": "structure73-header-two-groups", "file": "lib/reconciliation/header-view.ts", "changes": [["own.length !== 1 ||", "own.length < 1 ||"]]},
  {"name": "structure73-days-any-balance", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["(next) => Math.abs(next) === Math.abs(to),", "() => true,"]]},
  {"name": "structure73-days-total", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["!row.some((value) => totalWords.test(normalizeHeaderLabel(value))) &&", ""], ["!aside.has(rn) &&", ""]]},
  {"name": "structure73-days-no-number", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["/\\p{Nd}/u.test(cell(row, mapping.reference))", "true"]]},
  {"name": "structure73-days-before-first", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["      day &&\n      moved.length", "      moved.length"]]},
  {"name": "structure73-answer-other-rows", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["rows.filter((row) => !mapping.excluded[String(row)]?.trim()).join() ===\n    found.join()", "found.length > 0"]]},
  {"name": "structure73-answer-stale-silent", "file": "lib/reconciliation/confirmed-readings.ts", "changes": [["    !open ||\n    (given.datesAbove", "    false &&\n    (given.datesAbove"]]},
  {"name": "structure73-lowers-unknown-kind", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["known: roles.every(", "known: roles.some("]]},
  {"name": "structure73-lowers-raise", "file": "lib/reconciliation/amount-marks.ts", "changes": [["ways: new Map(rows.map((row) => [row, -1]))", "ways: new Map(rows.map((row) => [row, 1]))"]]},
  {"name": "structure73-lowers-unasked", "file": "lib/reconciliation/amount-marks.ts", "changes": [["if (unsigned.known && confirmedLowers(mapping, rows))", "if (unsigned.known)"]]},
  {"name": "structure73-confirmed-carried", "file": "lib/reconciliation/mapping-template.ts", "changes": [["    confirmed: undefined,\n", ""]]},
  {"name": "structure73-same-number-other-print", "file": "lib/reconciliation/same-number.ts", "changes": [["supplier.reference.trim() !== ledger.reference.trim() ||", ""]]},
  {"name": "structure73-same-number-opposite", "file": "lib/reconciliation/same-number.ts", "changes": [["Math.sign(supplier.amount) !== Math.sign(ledger.amount) ||", ""]]},
  {"name": "structure73-same-number-short", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits === 4 && agrees)", "digits === 4"]]},
  {"name": "structure73-same-number-approved", "file": "lib/reconciliation/cases.ts", "changes": [["s.amount === l.amount ? 'AMBIGUOUS_CANDIDATE' : 'AMOUNT_VARIANCE',\n      'Needs Review',\n      a,\n      b,\n      SAME_NUMBER_RULE", "s.amount === l.amount ? 'AMBIGUOUS_CANDIDATE' : 'AMOUNT_VARIANCE',\n      'Matched',\n      a,\n      b,\n      SAME_NUMBER_RULE"]]},
  {"name": "structure73-accepted-old-amounts", "file": "lib/reconciliation/accepted-difference.ts", "changes": [["  accepted.supplier === supplier.amount &&\n  accepted.ledger === ledger.amount &&\n", ""]]},
  {"name": "structure73-accepted-opposite", "file": "lib/reconciliation/accepted-difference.ts", "changes": [["  supplier.amount !== 0 &&\n  Math.sign(supplier.amount) === Math.sign(ledger.amount);", "  supplier.amount !== 0;"]]},
  {"name": "structure73-accepted-sum-hidden", "file": "lib/reconciliation/accepted-difference.ts", "changes": [["supplierHigher: safeSum(variances.filter((v) => v > 0))", "supplierHigher: safeSum(variances)"]]},
  {"name": "objection74-never-withdrawn", "file": "lib/reconciliation/objection.ts", "changes": [["event.action === 'withdraw-objection'", "false"]]},
  {"name": "objection74-answered-by-another-decision", "file": "lib/reconciliation/objection.ts", "changes": [["event.action === 'withdraw-objection'", "event.action !== 'review'"]]},
  {"name": "lock74-weak-rounds", "file": "lib/session-lock.ts", "changes": [["600_000;", "1_000;"]]},
  {"name": "lock74-not-bound", "file": "lib/session-lock.ts", "changes": [["encode(`${FORMAT}:${VERSION}`)", "encode('')"]]},
  {"name": "lock74-short-password", "file": "lib/session-lock.ts", "changes": [["if (!longEnough(password)) throw new SessionLockError('closed');", ""]]},
  {"name": "lock74-two-keyboards", "file": "lib/session-lock.ts", "changes": [["encode(password.normalize('NFKC'))", "encode(password)"]]},
  {"name": "lock74-same-salt", "file": "lib/session-lock.ts", "changes": [["crypto.getRandomValues(new Uint8Array(SALT))", "new Uint8Array(SALT)"]]},
  {"name": "lock74-same-iv", "file": "lib/session-lock.ts", "changes": [["crypto.getRandomValues(new Uint8Array(IV))", "new Uint8Array(IV)"]]},
  {"name": "lock74-another-version", "file": "lib/session-lock.ts", "changes": [[" || parsed.version !== VERSION", ""]]},
  {"name": "lock74-empty-password-saves-open", "file": "lib/session-lock.ts", "changes": [["password === undefined ? session", "!password ? session"]]},
  {"name": "lock74-name", "file": "lib/session-lock.ts", "changes": [["password === undefined ? name", "password !== undefined ? name"]]},
  {"name": "lock74-salt-of-any-length", "file": "lib/session-lock.ts", "changes": [["bytesOf(parsed.salt, SALT)", "bytesOf(parsed.salt)"]]},
  {"name": "lock74-not-recognised", "file": "lib/session-lock.ts", "changes": [[".test(start);", ".test('');"]]},
  {"name": "lock74-saved-again-counted", "file": "lib/reconciliation/objection.ts", "changes": [["event.action !== 'compare' && !kept.has(event)", "event.action !== 'compare'"]]},
  {"name": "lock74-comparison-counted", "file": "lib/reconciliation/objection.ts", "changes": [["event.action !== 'compare' && !kept.has(event)", "!kept.has(event)"]]},
  {"name": "objection74-withdraws-what-was-withdrawn", "file": "lib/reconciliation/objection.ts", "changes": [["last.ids.filter((each) => standing.has(each))", "[...last.ids]"]]},
  {"name": "objection74-withdraws-every-row", "file": "lib/reconciliation/objection.ts", "changes": [["event.action === 'object' && event.ids.includes(id)", "event.action === 'object'"]]},
  {"name": "objection74-difference-called-review", "file": "lib/reconciliation/objection.ts", "changes": [["item.classification === 'AMOUNT_VARIANCE'", "false"]]},
  {"name": "objection74-accepted-called-match", "file": "lib/reconciliation/objection.ts", "changes": [["item.matchingRule === ACCEPTED_DIFFERENCE_RULE", "false"]]},
  {"name": "objection74-accountant-called-engine", "file": "lib/reconciliation/objection.ts", "changes": [["item.matchingRule === 'MANUAL_REVIEW' ||", ""]]},
  {"name": "objection74-rejected-called-review", "file": "lib/reconciliation/objection.ts", "changes": [["if (item.status === 'Rejected') return 'rejected';", ""]]},
  {"name": "objection74-closes-a-pair-left-open", "file": "lib/reconciliation/accepted-difference.ts", "changes": [["  'object',\n", ""]]},
  {"name": "objection74-lost-from-the-session", "file": "lib/reconciliation/session.ts", "changes": [["        'object',\n", ""]]},
  {"name": "structure73-accepted-left-open", "file": "lib/reconciliation/accepted-difference.ts", "changes": [["if (event.action === 'leave-open') open.add(id);", "if (event.action === 'review') open.add(id);"]]},
  {"name": "structure73-checker-days", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["dated.rows[t.row - 1][mapping.date] ?? ''", "row[mapping.date] ?? ''"]]},
  {"name": "structure73-checker-lowers", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["check(t.amount === -printed * mapping.multiplier);", "check(t.amount === printed * mapping.multiplier);"]]},
  {"name": "structure73-checker-negative", "file": "lib/reconciliation/verification/printed.ts", "changes": [["[row, step * way > 0 ? 1 : -1]", "[row, 1]"]]},
  {"name": "structure73-checker-taken", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["  named.supplier === x &&\n  named.ledger === y &&\n", "  named.supplier === y &&\n  named.ledger === x &&\n"]]},
  {"name": "structure73-sides-agree-ignored", "file": "lib/reconciliation/side-columns.ts", "changes": [["if (!found.length || found.some(agrees)) return;", "if (!found.length) return;"]]},
  {"name": "structure73-sides-both-filled", "file": "lib/reconciliation/side-columns.ts", "changes": [["lines.filter((i) => !at(i, a) !== !at(i, b));", "lines.filter((i) => at(i, a) || at(i, b));"]]},
  {"name": "structure73-sides-unknown-names-any-line", "file": "lib/reconciliation/side-columns.ts", "changes": [["if (!moving.every((i) => !at(i, a) !== !at(i, b))) return [];", ""]]},
  {"name": "structure73-sides-unknown-names-any-rate", "file": "lib/reconciliation/side-columns.ts", "changes": [["rates.at(-1)! <= rates[0] * 1.02", "rates.length > 0"]]},
  {"name": "structure73-sides-tax-is-a-side", "file": "lib/reconciliation/side-columns.ts", "changes": [["      !otherFigures.test(name) &&\n", ""]]},
  {"name": "structure73-sides-size-not-whole", "file": "lib/reconciliation/side-columns.ts", "changes": [["    balanced(pair) ||\n    moving.every(\n      (i) =>\n        Math.abs(at(i, amount)) === Math.abs(at(i, pair[0]) - at(i, pair[1])),\n    );", "    true;"]]},
  {"name": "structure73-sides-more-and-less-both", "file": "lib/reconciliation/side-columns.ts", "changes": [["held.length === parted(told).length &&", "true &&"]]},
  {"name": "structure73-sides-more-alone", "file": "lib/reconciliation/side-columns.ts", "changes": [["      held.some((i) => at(i, downs[0])) &&\n", ""]]},
  {"name": "structure73-sides-of-a-line", "file": "lib/reconciliation/side-columns.ts", "changes": [["return !a === !b ? 0 : Math.sign(a || -b!);", "return !a === !b ? 0 : 1;"]]},
  {"name": "structure73-moved-waiting-forgotten", "file": "lib/reconciliation/side-columns.ts", "changes": [["if (dated) waiting += own;", ""]]},
  {"name": "structure73-moved-oldest-first-only", "file": "lib/reconciliation/side-columns.ts", "changes": [["...[below, [...below].reverse()].flatMap((order) =>", "...[below].flatMap((order) =>"]]},
  {"name": "structure73-moved-two-steps", "file": "lib/reconciliation/side-columns.ts", "changes": [["steps(sheet, header, balance, moved, ways) > 2);", "steps(sheet, header, balance, moved, ways) > 9);"]]},
  {"name": "structure73-moved-first-of-several", "file": "lib/reconciliation/side-columns.ts", "changes": [["return pairs.length === 1 ? { pair: pairs[0] } : { unsure: true };", "return { pair: pairs[0] };"]]},
  {"name": "structure73-moved-orientation", "file": "lib/reconciliation/side-columns.ts", "changes": [["    ? [falls, rises]\n    : [rises, falls];", "    ? [rises, falls]\n    : [falls, rises];"]]},
  {"name": "structure73-signed-beside-ignored", "file": "lib/reconciliation/side-columns.ts", "changes": [["  if (!signed.length) return;\n", "  return;\n"]]},
  {"name": "structure73-signed-beside-other-figures", "file": "lib/reconciliation/side-columns.ts", "changes": [["return same.length === 1 && signed.length === 1\n    ? { amount: same[0] }", "return signed.length === 1\n    ? { amount: signed[0] }"]]},
  {"name": "structure73-other-amount-tax", "file": "lib/reconciliation/side-columns.ts", "changes": [["return !parts.some((part) =>", "return !parts.slice(9).some((part) =>"]]},
  {"name": "structure73-other-amount-same", "file": "lib/reconciliation/side-columns.ts", "changes": [["      moving.every((i) => Math.abs(at(i, n)) === Math.abs(at(i, amount)))\n    )\n      return false;", "      false\n    )\n      return false;"]]},
  {"name": "structure73-core-parted-kept", "file": "lib/reconciliation/core.ts", "changes": [["  if (parted) {\n    m.amount = -1;\n", "  if (parted) {\n"]]},
  {"name": "structure73-core-moved-never", "file": "lib/reconciliation/core.ts", "changes": [["    if (proven) {\n      m.amount = 'amount' in proven", "    if (proven && m.header > 99) {\n      m.amount = 'amount' in proven"]]},
  {"name": "structure73-core-heading-again", "file": "lib/reconciliation/core.ts", "changes": [["earlier >= 0 && sameTable(rows, earlier, m.header)", "false"]]},
  {"name": "structure73-same-table-days", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["above.some((column) => below.includes(column)) &&", "above.length > 0 &&"]]},
  {"name": "structure73-same-table-wider", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["rows[second].every((name, i) => !name.trim() || !!rows[first][i]?.trim())", "true"]]},
  {"name": "structure73-type-number-counted", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["!(plain && counted) &&", ""]]},
  {"name": "structure73-type-number-never", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["const typed = called(kindName).length === 1;", "const typed = false;"]]},
  {"name": "structure73-chain-whole-any", "file": "lib/reconciliation/balance-chain.ts", "changes": [["best.settled >= steps.length", "true"]]},
  {"name": "structure73-chain-day-lines", "file": "lib/reconciliation/balance-chain.ts", "changes": [["? lines\n", "? 1\n"]]},
  {"name": "structure73-chain-loose-left", "file": "lib/reconciliation/balance-chain.ts", "changes": [["balance !== undefined && balance > Math.abs(amount),", "balance !== undefined,"]]},
  {"name": "structure73-chain-also-never", "file": "lib/reconciliation/balance-chain.ts", "changes": [["return !broken.length && held.length > best.held.length;", "return false;"]]},
  {"name": "structure73-chain-also-unproven", "file": "lib/reconciliation/balance-chain.ts", "changes": [["return !broken.length && held.length > best.held.length;", "return true;"]]},
  {"name": "structure73-doubt-above", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (above.length)\n", "  if (above.length > 99)\n"]]},
  {"name": "structure73-doubt-by-balance", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["amounts.some((column) => !moneyName.test(plainArabic(names[column] ?? '')))", "false"]]},
  {"name": "structure73-doubt-against", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["    if (against.length)\n", "    if (against.length > 99)\n"]]},
  {"name": "structure73-doubt-lowering", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["rows.length && lowers.size < transactions.length", "false"]]},
  {"name": "structure73-doubt-lowering-proven", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["!chain.whole && transactions.every", "transactions.every"]]},
  {"name": "structure73-doubt-lowering-goods", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["(?=\\s*$|\\s+(?:نقدي|بنكي|مقدم|من الحساب))", ""]]},
  {"name": "structure73-doubt-cut", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["return rows.length ? [{ name: name.trim(), rows }] : [];", "return [];"]]},
  {"name": "structure73-doubt-other", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (other !== undefined)\n", "  if (other === -9)\n"]]},
  {"name": "structure73-total-never", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (missed)\n", "  if (missed && missed.row < 0)\n"]]},
  {"name": "structure73-total-even", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["wrong(row) === undefined || even(row)", "wrong(row) === undefined"]]},
  {"name": "structure73-total-part", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["        if (meets(sum) || meets(size)) return false;\n", ""], ["return !before.some(", "return !(meets(sum) || meets(size)) && !before.some("]]},
  {"name": "structure73-total-opening", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["return !before.some((value) => meets(sum + value) || meets(sum - value));", "return true;"]]},
  {"name": "structure73-total-one-of-two", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["totals.some((row) => wrong(row) === undefined || even(row))", "totals.every((row) => wrong(row) === undefined || even(row))"]]},
  {"name": "structure73-figure-computed", "file": "lib/reconciliation/balance-column.ts", "changes": [["/^(?:\\d+\\.\\d{4,}|\\d{4,}\\.\\d{3,})$/.test(value)", "false"]]},
  {"name": "structure73-balance-of-the-day", "file": "lib/reconciliation/balance-column.ts", "changes": [["|eod|end of day|", "|end of day|"]]},
  {"name": "structure73-note-any", "file": "lib/reconciliation/non-movement.ts", "changes": [["      noteWords.test(plainArabic(once(row))) &&\n      wordsOnly(line) &&", "      noteWords.test(plainArabic(once(row))) &&"]]},
  {"name": "structure73-note-never", "file": "lib/reconciliation/non-movement.ts", "changes": [["noteWords.test(plainArabic(once(row))) &&", "false &&"]]},
  {"name": "structure73-ages-any-sum", "file": "lib/reconciliation/non-movement.ts", "changes": [["(sum === owed || (sum === 2n * owed && parts.includes(owed)))", "true"]]},
  {"name": "structure73-ages-text-any-sum", "file": "lib/reconciliation/non-movement.ts", "changes": [["inText.reduce((so, value) => so + value, 0n) === owed * 100n", "true"]]},
  {"name": "structure73-ages-heading", "file": "lib/reconciliation/non-movement.ts", "changes": [["          .slice(-1)\n          .filter(({ row, rn }) => !digits.test(row.join(' ')) && whole(rn)),", "          .slice(9),"]]},
  {"name": "structure73-zeros-never", "file": "lib/reconciliation/non-movement.ts", "changes": [["wordsOnly(line, beside(line))", "wordsOnly(line)"]]},
  {"name": "structure73-zeros-everywhere", "file": "lib/reconciliation/non-movement.ts", "changes": [["      zeros && columns.includes(column) &&", "      columns.includes(column) &&"]]},
  {"name": "structure73-opening-rate", "file": "lib/reconciliation/non-movement.ts", "changes": [["rateName.test(plainArabic(headers[column] ?? ''))", "false"]]},
  {"name": "structure73-opening-any-figure", "file": "lib/reconciliation/non-movement.ts", "changes": [["rateName.test(plainArabic(headers[column] ?? ''))", "true"]]},
  {"name": "structure73-total-in-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["        (digits.test(named)\n          ? !periodTotal(named)\n", "        (named\n          ? true\n"]]},
  {"name": "structure73-unsigned-all-against", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["if (!turns && !against) {", "if (!turns) {"]]},
  {"name": "structure73-moved-total-before", "file": "lib/reconciliation/side-columns.ts", "changes": [["        else if (started) return 0;", "        else return 0;"]]},
  {"name": "structure73-moved-total-anywhere", "file": "lib/reconciliation/side-columns.ts", "changes": [["        else if (started) return 0;\n", ""]]},
  {"name": "structure73-unsigned-next-any", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["    ways.get(second?.rn) === -1;", "    true;"]]},
  {"name": "structure73-unsigned-opened", "file": "lib/reconciliation/unsigned-amounts.ts", "changes": [["    oldest.balance === oldest.amount &&\n", ""]]},
  {"name": "structure73-checker-from-nothing", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      side.get(rest[0].row) === -1\n    )\n      both = true;", "      side.get(rest[0].row) === -1\n    )\n      both = false;"]]},
  {"name": "structure73-chain-opening-ignored", "file": "lib/reconciliation/balance-chain.ts", "changes": [["let from = opening?.balance;", "let from = undefined as number | undefined;"]]},
  {"name": "structure73-chain-from-nothing", "file": "lib/reconciliation/balance-chain.ts", "changes": [["sure = from === undefined && Math.abs(together) === balance && balance > 0;", "sure = false;"]]},
  {"name": "structure73-chain-first-forgiven", "file": "lib/reconciliation/balance-chain.ts", "changes": [["let settled = opening ? 0 : 1;", "let settled = 1;"]]},
  {"name": "structure73-chain-opening-anywhere", "file": "lib/reconciliation/balance-chain.ts", "changes": [["(openings[0].row - first) * (openings[0].row - last) > 0", "true"]]},
  {"name": "structure73-doubt-advance", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["(open || advance.has(row))", "open"]]},
  {"name": "structure73-doubt-advance-signed", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["signless && lowers.has(lines[0]) ? lines : []", "lowers.has(lines[0]) ? lines : []"]]},
  {"name": "structure73-doubt-advance-any", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["signless && lowers.has(lines[0]) ? lines : []", "signless ? lines : []"]]},
  {"name": "structure73-falls-never", "file": "lib/reconciliation/balance-chain.ts", "changes": [["settled && oldest && next &&", "false && oldest && next &&"]]},
  {"name": "structure73-falls-rising", "file": "lib/reconciliation/balance-chain.ts", "changes": [["signed(next) < signed(oldest)", "signed(next) !== signed(oldest)"]]},
  {"name": "structure73-sides-negative-only", "file": "lib/reconciliation/side-columns.ts", "changes": [["      moving.some((i) => at(i, n))\n", "      moving.some((i) => at(i, n) > 0)\n"]]},
  {"name": "structure73-checker-stopped", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["const moved = steps?.both ? steps : undefined;", "const moved = steps?.both && !stopped ? steps : undefined;"]]},
  {"name": "structure73-chain-short-first-line", "file": "lib/reconciliation/balance-chain.ts", "changes": [["held.size + (begins ? 1 : 0)", "held.size"]]},
  {"name": "structure73-chain-short-any-first", "file": "lib/reconciliation/balance-chain.ts", "changes": [["held.size + (begins ? 1 : 0)", "held.size + 1"]]},
  {"name": "structure73-opening-read-as-zero", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["} else if (beside !== undefined) {", "} else if (false as boolean) {"]]},
  {"name": "structure73-opening-own-amount", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (amountColumns(mapping).some((column) => states(cells[column]))) return;\n", ""]]},
  {"name": "structure73-opening-any-row", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  const start = edges[0] ?? unproven;\n", "  const start = found[0] ?? unproven;\n"]]},
  {"name": "structure73-opening-newest-forgotten", "file": "lib/reconciliation/opening-balance.ts", "changes": [["      lines.every((line) => line.row > row) ||\n      lines.every((line) => line.row < row),", "      lines.every((line) => line.row > row),"]]},
  {"name": "structure73-opening-as-printed", "file": "lib/reconciliation/opening-balance.ts", "changes": [["from ??= [stated, -stated].find(reaches);", "from ??= start.value;"]]},
  {"name": "structure73-opening-one-way", "file": "lib/reconciliation/opening-balance.ts", "changes": [["[stated, -stated].find(reaches)", "[stated].find(reaches)"]]},
  {"name": "structure73-opening-day-end-missed", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    sum += amount;\n", "    sum = amount;\n"]]},
  {"name": "structure73-opening-two-sides", "file": "lib/reconciliation/opening-balance.ts", "changes": [["single.length === 1 ? single : balanceSides(names)", "single"]]},
  {"name": "structure73-opening-side-of-two", "file": "lib/reconciliation/opening-balance.ts", "changes": [["(filled[0] ?? columns[0])", "columns[0]"]]},
  {"name": "structure73-opening-closing-kept", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (closing && metadata.closingBalance === -closing)\n    metadata.closingBalance = closing;\n", ""]]},
  {"name": "structure73-opening-unsaid", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    result.warnings.push(openingLeft(start.row));\n", ""]]},
  {"name": "structure73-opening-typed-forgotten", "file": "lib/reconciliation/opening-balance.ts", "changes": [["metadata.balanceRowReference.opening || mapping.opening.trim()", "metadata.balanceRowReference.opening"]]},
  {"name": "structure73-opening-elsewhere-forgotten", "file": "lib/reconciliation/opening-balance.ts", "changes": [["metadata.balanceRowReference.opening || mapping.opening.trim()", "mapping.opening.trim()"]]},
  {"name": "structure73-opening-like-a-line", "file": "lib/reconciliation/opening-balance.ts", "changes": [["if (reason !== broughtForward) return [];", "if (reason) return [];"]]},
  {"name": "structure73-opening-by-chance", "file": "lib/reconciliation/opening-balance.ts", "changes": [["if (from === undefined || !reaches(from)) return;", "if (from === undefined) return;"]]},
  {"name": "structure73-opening-against-itself", "file": "lib/reconciliation/opening-balance.ts", "changes": [["return from * (start.own ?? 0) < 0 ? undefined : from;", "return from;"]]},
  {"name": "structure73-opening-own-side-turned", "file": "lib/reconciliation/opening-balance.ts", "changes": [["own = debit - credit;", "own = credit - debit;"]]},
  {"name": "structure73-opening-own-direction", "file": "lib/reconciliation/opening-balance.ts", "changes": [["own: own * mapping.multiplier,", "own,"]]},
  {"name": "structure73-opening-own-sign-of-one", "file": "lib/reconciliation/opening-balance.ts", "changes": [["() => figure(row, mapping.amount) ?? 0,", "() => Math.abs(figure(row, mapping.amount) ?? 0),"]]},
  {"name": "structure73-doubt-nothing", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["if (rows.length && both.length * 2 <=", "if (rows.length > 99 && both.length * 2 <="]]},
  {"name": "structure73-doubt-nothing-codes", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["both.length * 2 <= transactions.length - nothing.length", "both.length < 1e9"]]},
  {"name": "structure73-doubt-nothing-parts", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["(otherFigures.test(name) && !settled.test(name))", "(otherFigures.test(name) && false)"]]},
  {"name": "structure73-doubt-nothing-paid", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["(otherFigures.test(name) && !settled.test(name))", "otherFigures.test(name)"]]},
  {"name": "structure73-checker-opening-by-chance", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      if (++asked > 1) break;\n    }\n    return asked >= least;", "      if (++asked) break;\n    }\n    return asked > 0;"]]},
  {"name": "structure73-opening-code", "file": "lib/reconciliation/non-movement.ts", "changes": [["(openingCode.test(plainArabic(cells[mapping.reference] ?? '')) &&", "(openingCode.test('-') &&"]]},
  {"name": "structure73-opening-code-of-a-series", "file": "lib/reconciliation/non-movement.ts", "changes": [["!openingSeries(cells[mapping.reference]));", "!openingSeries(''));"]]},
  {"name": "structure73-opening-period-start", "file": "lib/reconciliation/non-movement.ts", "changes": [["(?:اول|بداي[ةه])(?: (?:المد", "(?:اول)(?: (?:المد"]]},
  {"name": "structure73-opening-above-newest", "file": "lib/reconciliation/non-movement.ts", "changes": [["    [downward(under) ? lines[lead] : undefined, under.at(-1)],\n", ""]]},
  {"name": "structure73-opening-farthest", "file": "lib/reconciliation/opening-balance.ts", "changes": [["reached(lines, 1) ?? reached([...lines].reverse(), 2)", "reached(lines, 1)"]]},
  {"name": "structure73-opening-farthest-once", "file": "lib/reconciliation/opening-balance.ts", "changes": [["reached([...lines].reverse(), 2)", "reached([...lines].reverse(), 1)"]]},
  {"name": "structure73-opening-of-nothing", "file": "lib/reconciliation/opening-balance.ts", "changes": [["const start = edges[0] ?? unproven;", "const start = edges[0];"]]},
  {"name": "structure73-opening-of-nothing-with-amount", "file": "lib/reconciliation/opening-balance.ts", "changes": [["if (!line || line.amount) return false;", "if (!line) return false;"]]},
  {"name": "structure73-doubt-series", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["openingSeries(code(row))).length === 1", "openingSeries(code(row))).length > 99"]]},
  {"name": "structure73-doubt-series-any", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["openingSeries(code(row))).length === 1", "openingSeries(code(row))).length > 0"]]},
  {"name": "structure73-checker-opening-farthest", "file": "lib/reconciliation/verification/printed.ts", "changes": [[" || reached([...away].reverse(), 2)", ""]]},
  {"name": "structure73-checker-opening-skipped", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["brought?.method === 'running-opening' && !mapping.opening.trim()", "brought?.method === 'mapped-opening' && !mapping.opening.trim()"]]},
  {"name": "structure73-checker-opening-size", "file": "lib/reconciliation/verification/printed.ts", "changes": [["  } else if (size(cell.row) !== Math.abs(opening) * unit) return false;\n", "  }\n"]]},
  {"name": "structure73-checker-opening-column", "file": "lib/reconciliation/verification/printed.ts", "changes": [["  if (!columns.includes(cell.column - 1) || cell.row <= mapping.header) {", "  if (cell.row <= mapping.header) {"]]},
  {"name": "structure73-checker-opening-way", "file": "lib/reconciliation/verification/printed.ts", "changes": [["if (printed !== Math.abs(balance) * unit) return false;", ""]]},
  {"name": "structure73-total-undated-moves", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (stays === balanceOf(prior))\n", "        if (undated || stays === balanceOf(prior))\n"]]},
  {"name": "structure73-total-undated-forgotten", "file": "lib/reconciliation/non-movement.ts", "changes": [["(!line.movement && !undated) ||", "!line.movement ||"]]},
  {"name": "structure73-total-undated-numbered", "file": "lib/reconciliation/non-movement.ts", "changes": [["        !cell(line.row, mapping.date) &&\n        (numberless ||", "        !cell(line.row, mapping.date) &&\n        (true ||"]]},
  {"name": "structure75-payment-twice-here", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      a.get(s.amount) !== 1 ||\n", ""]]},
  {"name": "structure75-payment-twice-there", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      b.get(s.amount) !== 1 ||\n", ""]]},
  {"name": "structure75-payment-any-sign", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      s.amount >= 0 ||\n", ""]]},
  {"name": "structure75-payment-any-day", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      days(s, l) > REVIEW_DAYS\n", "      days(s, l) > 99\n"]]},
  {"name": "structure75-payment-one-number", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      s.normalizedReference === l.normalizedReference ||\n", ""]]},
  {"name": "structure75-payment-one-series", "file": "lib/reconciliation/lone-rows.ts", "changes": [["x && y && x !== y && kindOf(x) === kindOf(y)", "false"]]},
  {"name": "structure75-slip-any-length", "file": "lib/reconciliation/lone-rows.ts", "changes": [["if (serial.length < 4) return [];", ""]]},
  {"name": "structure75-slip-no-swap", "file": "lib/reconciliation/lone-rows.ts", "changes": [["next && next !== digit", "false"]]},
  {"name": "structure75-slip-far-amount", "file": "lib/reconciliation/lone-rows.ts", "changes": [["differenceLevel(s.t.amount, l.t.amount) === 'near'", "true"]]},
  {"name": "structure75-slip-two-candidates", "file": "lib/reconciliation/lone-rows.ts", "changes": [["(p) => left.get(p.supplier.id) === 1 && right.get(p.ledger.id) === 1", "() => true"]]},
  {"name": "structure75-returns-other-side", "file": "lib/reconciliation/lone-rows.ts", "changes": [["`${t.side}\\u0000${name}`", "name"], ["`${higher.side}\\u0000${number}`", "number"]]},
  {"name": "structure75-returns-shared-assignment", "file": "lib/reconciliation/lone-rows.ts", "changes": [["documents.get(under(document)) === 1", "true"]]},
  {"name": "structure75-early-line-same-day", "file": "lib/reconciliation/lone-rows.ts", "changes": [["t.date < begins ? begins", "t.date <= begins ? begins"]]},
  {"name": "structure75-settlement-older-ignored", "file": "lib/reconciliation/settlement.ts", "changes": [["!paired && !!begins[row.side] && row.date < begins[row.side]!", "false && !paired && !!begins[row.side] && row.date < begins[row.side]!"]]},
  {"name": "structure75-settlement-open-mark-ignored", "file": "lib/reconciliation/settlement.ts", "changes": [["older.filter((o) => !o.open)", "older.filter(() => true)"]]},
  {"name": "structure75-settlement-left-pair-counted", "file": "lib/reconciliation/settlement.ts", "changes": [["(c.status === 'Matched' || !members(c).some((t) => left.has(t.id)))", "true"]]},
  {"name": "structure75-settlement-returns-forgotten", "file": "lib/reconciliation/settlement.ts", "changes": [["...returns.map(signed)", "...returns.map(() => 0)"]]},
  {"name": "structure75-settlement-carried-forgotten", "file": "lib/reconciliation/settlement.ts", "changes": [["earlier.amount, -carried]", "earlier.amount]"]]},
  {"name": "structure75-settlement-opening-dropped", "file": "lib/reconciliation/settlement.ts", "changes": [["safeSum([s.opening, -l.opening, ", "safeSum([s.opening, "]]},
  {"name": "structure75-settlement-unproved-balance", "file": "lib/reconciliation/settlement.ts", "changes": [["    safeSum([source.opening, total]) !== source.closing\n", "    false\n"]]},
  {"name": "structure75-settlement-two-lists", "file": "lib/reconciliation/settlement.ts", "changes": [[" || (s.summed && l.summed)", ""]]},
  {"name": "structure75-settlement-lines-left-out", "file": "lib/reconciliation/settlement.ts", "changes": [["row.kind === 'outside-period'", "false && row.kind === 'outside-period'"]]},
  {"name": "structure75-settlement-ledger-sign", "file": "lib/reconciliation/settlement.ts", "changes": [["t.side === 'supplier' ? t.amount : -t.amount", "t.side === 'supplier' ? t.amount : t.amount"]]},
  {"name": "structure75-short-other-year", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      (s.year && l.year && s.year !== l.year) ||\n", ""]]},
  {"name": "structure75-short-two-documents", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      mine.length !== 1 ||\n", ""]]},
  {"name": "structure75-short-two-rows", "file": "lib/reconciliation/lone-rows.ts", "changes": [["      theirs.length !== 1 ||\n", ""]]},
  {"name": "structure75-short-any-amount", "file": "lib/reconciliation/lone-rows.ts", "changes": [["a === b || differenceLevel(a, b) === 'near'", "true"]]},
  {"name": "structure75-short-any-date", "file": "lib/reconciliation/lone-rows.ts", "changes": [["const SHORT_DAYS = 92;", "const SHORT_DAYS = 9200;"]]},
  {"name": "structure75-short-returns-forgotten", "file": "lib/reconciliation/lone-rows.ts", "changes": [["[s.t.amount + less, l.t.amount]", "[s.t.amount, l.t.amount]"]]},
  {"name": "structure75-short-approved", "file": "lib/reconciliation/cases.ts", "changes": [["'AMOUNT_VARIANCE',\n      'Needs Review',\n      [s],\n      [l],\n      SHORT_NUMBER_RULE", "'AMOUNT_VARIANCE',\n      'Matched',\n      [s],\n      [l],\n      SHORT_NUMBER_RULE"]]},
  {"name": "structure75-payment-approved", "file": "lib/reconciliation/cases.ts", "changes": [["add('PAYMENT_CANDIDATE', 'Needs Review', [s], [l], EQUAL_PAYMENT_RULE", "add('PAYMENT_CANDIDATE', 'Matched', [s], [l], EQUAL_PAYMENT_RULE"]]},
  {"name": "structure75-slip-approved", "file": "lib/reconciliation/cases.ts", "changes": [["'AMOUNT_VARIANCE',\n      'Needs Review',\n      [s],\n      [l],\n      NEAR_NUMBER_RULE", "'AMOUNT_VARIANCE',\n      'Matched',\n      [s],\n      [l],\n      NEAR_NUMBER_RULE"]]},
  {"name": "structure75-plain-balance-by-name", "file": "lib/reconciliation/statement-direction.ts", "changes": [["if (!multiplier || !agree || against * 4 > agree) return;", "if (!multiplier) return;"]]},
  {"name": "structure75-plain-balance-against", "file": "lib/reconciliation/statement-direction.ts", "changes": [["!agree || against * 4 > agree", "!(agree + against)"]]},
  {"name": "structure75-plain-balance-total-moves", "file": "lib/reconciliation/statement-direction.ts", "changes": [["      summaryLabel.test(normalizeHeaderLabel(when)) ||\n", ""]]},
  {"name": "structure75-plain-balance-mixed-name", "file": "lib/reconciliation/statement-direction.ts", "changes": [["(mixed.test(text) ? 0 : 1)", "1"]]},
  {"name": "structure75-plain-balance-broken-step", "file": "lib/reconciliation/statement-direction.ts", "changes": [["if (!way || (multiplier", "if (!way) continue;\n    if ((multiplier"]]},
  {"name": "structure75-from-date-leaves-out", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["'from date': 'statedFrom'", "'from date': 'periodStart'"]]},
  {"name": "structure75-balance-loose-tail", "file": "lib/reconciliation/opening-balance.ts", "changes": [["Math.abs(minor - whole) < 0.001", "Math.abs(minor - whole) < 1"]]},
  {"name": "structure75-printed-match-amount", "file": "lib/reconciliation/core.ts", "changes": [["      s.amount !== l.amount ||\n      !(days <= scope.dateWindow) ||\n", "      !(days <= scope.dateWindow) ||\n"]]},
  {"name": "structure75-printed-match-days", "file": "lib/reconciliation/core.ts", "changes": [["      s.amount !== l.amount ||\n      !(days <= scope.dateWindow) ||\n", "      s.amount !== l.amount ||\n"]]},
  {"name": "structure75-printed-match-refused", "file": "lib/reconciliation/core.ts", "changes": [["      rejectedSet.has(`${s.id}|${l.id}`) ||\n      s.referenceEvidenceIssues?.length ||", "      s.referenceEvidenceIssues?.length ||"]]},
  {"name": "structure75-printed-match-rival", "file": "lib/reconciliation/core.ts", "changes": [["      !standsAlone(number) ||\n", ""]]},
  {"name": "structure75-level-near", "file": "lib/reconciliation/difference-level.ts", "changes": [["near: 2", "near: 3"]]},
  {"name": "structure75-level-small", "file": "lib/reconciliation/difference-level.ts", "changes": [["small: 5", "small: 6"]]},
  {"name": "structure75-checker-closing-any-line", "file": "lib/reconciliation/verification/printed.ts", "changes": [["order.at(-1)?.row === cell.row && balance === closing", "balance === closing"]]},
  {"name": "structure75-checker-closing-any-figure", "file": "lib/reconciliation/verification/printed.ts", "changes": [["order.at(-1)?.row === cell.row && balance === closing", "order.at(-1)?.row === cell.row"]]},
  {"name": "structure75-checker-closing-broken-line", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      if (!beside.some((n) => Math.abs(n) === Math.abs(balance) * unit))\n        return false;\n", ""]]},
  {"name": "structure75-checker-finer-than-currency", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      if (value % unit) return undefined;\n", ""]]},
  {"name": "structure75-checker-finer-tail", "file": "lib/reconciliation/verification/printed.ts", "changes": [[" || near % unit)", ")"]]},
  {"name": "structure75-learned-proof-three", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const PROOF = 4;", "const PROOF = 3;"]]},
  {"name": "structure75-learned-proof-five", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const PROOF = 4;", "const PROOF = 5;"]]},
  {"name": "structure75-learned-share-half", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const SHARE = 2 / 3;", "const SHARE = 1 / 2;"]]},
  {"name": "structure75-learned-near-share-any", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const NEAR_SHARE = 2 / 3;", "const NEAR_SHARE = 1 / 3;"]]},
  {"name": "witness76-reader-two-proofs", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    proofs < 3 ||", "    proofs < 2 ||"]]},
  {"name": "witness76-reader-two-ways-taken", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    if (ways.length > 1) doubt = true;", ""]]},
  {"name": "witness76-reader-second-book-taken", "file": "lib/reconciliation/balance-witness.ts", "changes": [["      begins.length &&\n", "      begins.length > 99 &&\n"]]},
  {"name": "witness76-reader-side-column-ignored", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    doubt: doubt || ignored,", "    doubt,"]]},
  {"name": "witness76-reader-line-number-taken", "file": "lib/reconciliation/balance-witness.ts", "changes": [["  if (new Set(amounts).size === 1) doubt = true;", ""]]},
  {"name": "witness76-reader-two-meanings-taken", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    new Set(best.map(meaning)).size > 1\n", "    false\n"]]},
  {"name": "witness76-reader-doubt-told", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    best.some(({ doubt }) => doubt) ||\n", ""]]},
  {"name": "witness76-reader-invoice-number-an-amount", "file": "lib/reconciliation/balance-witness.ts", "changes": [["/^([A-Z]{3})(?!-)\\s*|", "/^([A-Z]{3})\\s*|"]]},
  {"name": "witness76-reader-any-three-letters-a-currency", "file": "lib/reconciliation/balance-witness.ts", "changes": [["      codes.has(before ?? after) ? '' : all,", "      '',"]]},
  {"name": "witness76-reader-total-with-opening-refused", "file": "lib/reconciliation/balance-witness.ts", "changes": [[" ||\n        (own > 0 && figure === sums[i] + own)", ""]]},
  {"name": "witness76-reader-other-side-not-told", "file": "lib/reconciliation/balance-witness.ts", "changes": [["!sides.has(Math.sign(moved(row)))", "false"]]},
  {"name": "witness76-reader-arabic-decimal-lost", "file": "lib/reconciliation/balance-witness.ts", "changes": [[".replace(/٫/g, format === 'dot' ? '.' : ',')", ".replace(/٫/g, '.')"]]},
  {"name": "witness76-offer-running-total-taken", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    !bothWays &&\n    !namesBalance(name(found.balance)) &&\n    gathers.test(name(found.balance))\n", "    false\n"]]},
  {"name": "witness76-offer-tax-taken-for-an-amount", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (!sides && own.some((column) => beside.test(name(column)))) return;", ""]]},
  {"name": "witness76-offer-paid-column-passed-over", "file": "lib/reconciliation/witness-offer.ts", "changes": [["  if (names.some((_, column) => passed(column))) return;\n", ""]]},
  {"name": "witness76-offer-payment-in-words-passed-over", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (found.quiet.some((row) => !ends.includes(row))) return;", ""]]},
  {"name": "witness76-offer-lines-below-left-out-unsaid", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (found.below.some((row) => !ends.includes(row) && !said(row))) return;", ""]]},
  {"name": "witness76-offer-payments-left-out-unsaid", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (found.against.some((row) => !ends.includes(row) && !said(row))) return;", ""]]},
  {"name": "witness76-offer-chosen-column-changed", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    if (chosen.some((column) => !missing(column) && !own.includes(column)))\n      return;\n", ""]]},
  {"name": "witness76-offer-disagreement-hidden", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    chosen.some((column) => !own.includes(column))\n", "    false\n"]]},
  {"name": "witness76-offer-sides-by-place", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        debit: turned ? minus : plus,\n        credit: turned ? plus : minus,", "        debit: plus,\n        credit: minus,"]]},
  {"name": "witness76-offer-total-left-out", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        !(reading.ends.includes(row) && says(sheet.rows[row], settled)) &&\n", ""]]},
  {"name": "witness76-offer-left-line-again", "file": "lib/reconciliation/witness-offer.ts", "changes": [[" &&\n        !mapping.excluded[String(row + 1)]?.trim(),", ","]]},
  {"name": "witness76-offer-format-without-doubt", "file": "lib/reconciliation/witness-offer.ts", "changes": [["  if (formatInDoubt) patch.numberFormat = format;", "  patch.numberFormat = format;"]]},
  {"name": "witness76-left-out-line-breaks-the-balance", "file": "lib/reconciliation/balance-column.ts", "changes": [["    !out(i) &&\n", ""]]},
  {"name": "witness76-left-out-lines-forgotten-by-the-balance", "file": "lib/reconciliation/balance-column.ts", "changes": [[", '', ...left].join();", "].join();"]]},
  {"name": "witness76-left-out-line-breaks-the-newest-first", "file": "lib/reconciliation/non-movement.ts", "changes": [["line.movement && !left(line) && line.amounts!", "line.movement && line.amounts!"]]},
  {"name": "witness76-left-out-line-always-in-the-totals", "file": "lib/reconciliation/non-movement.ts", "changes": [["[moved, moved.filter((each) => !left(each))]", "[moved]"]]},
  {"name": "witness76-left-out-line-never-in-the-totals", "file": "lib/reconciliation/non-movement.ts", "changes": [["[moved, moved.filter((each) => !left(each))]", "[moved.filter((each) => !left(each))]"]]},
  {"name": "witness76-placed-total-a-movement", "file": "lib/reconciliation/non-movement.ts", "changes": [["    placedTotal.test(text) ||\n", ""]]},
  {"name": "witness76-placed-total-a-name", "file": "lib/reconciliation/non-movement.ts", "changes": [["account) )?(?:sub ?)?totals?$|", "account) )?(?:sub ?)?totals?|"]]},
  {"name": "witness76-offer-budget-taken-for-an-account", "file": "lib/reconciliation/witness-offer.ts", "changes": [["two.length * 2 > found.counted.length &&", "two.length * 2 > 1e9 &&"]]},
  {"name": "witness76-offer-one-line-paid-at-once-a-budget", "file": "lib/reconciliation/witness-offer.ts", "changes": [["two.length * 2 > found.counted.length &&", "two.length > 0 &&"]]},
  {"name": "witness76-offer-hours-taken-for-money", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(measured.test(name(column)) || elsewhere.test(name(column))),", "elsewhere.test(name(column)),"]]},
  {"name": "witness76-offer-unit-inside-a-name", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(?<!\\p{L})(?:ال)?(?:ساع[ةه]|", "(?:ال)?(?:ساع[ةه]|"]]},
  {"name": "witness76-offer-account-without-a-paper", "file": "lib/reconciliation/witness-offer.ts", "changes": [["says(sheet.rows[row], (value) => dealing.test(plainArabic(value))),", "true,"]]},
  {"name": "witness76-offer-whole-kind-left-out", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if ((own && kinds.size && !kinds.has(own)) || (lowers(row) && !lowered))", "if (lowers(row) && !lowered)"]]},
  {"name": "witness76-offer-every-credit-note-left-out", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if ((own && kinds.size && !kinds.has(own)) || (lowers(row) && !lowered))", "if (own && kinds.size && !kinds.has(own))"]]},
  {"name": "witness76-offer-cancelled-kind-kept-back", "file": "lib/reconciliation/witness-offer.ts", "changes": [["      !reading.ends.includes(row) &&\n      !says(rows[row], (value) => waits.test(value)),", "      !reading.ends.includes(row),"]]},
  {"name": "witness76-offer-one-of-two-twins", "file": "lib/reconciliation/witness-offer.ts", "changes": [["return [row - 1, row + 1].some((other) => twins(row, other));", "return false;"]]},
  {"name": "witness76-offer-same-paper-twice-kept-back", "file": "lib/reconciliation/witness-offer.ts", "changes": [["cell(row, reference) !== cell(other, reference) &&", ""]]},
  {"name": "witness76-offer-sum-taken-for-a-movement", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(row) => says(rows[row], bounds) || sums(row)", "(row) => says(rows[row], bounds)"]]},
  {"name": "witness76-offer-numbered-line-taken-for-a-sum", "file": "lib/reconciliation/witness-offer.ts", "changes": [["      says(rows[row], (value) => comesTo.test(plainArabic(value))) &&\n      unnumbered(row),", "      says(rows[row], (value) => comesTo.test(plainArabic(value))),"]]},
  {"name": "witness76-offer-any-sum-a-total", "file": "lib/reconciliation/witness-offer.ts", "changes": [["              some.reduce((sum, line) => sum + money(line, column), 0) ===\n              money(row, column),", "              true,"]]},
  {"name": "witness76-offer-nameless-sum-a-total", "file": "lib/reconciliation/witness-offer.ts", "changes": [["      says(rows[row], (value) => comesTo.test(plainArabic(value))) &&\n", ""]]},
  {"name": "witness76-offer-addition-and-discount-refused", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (!sides && own.some(", "if (own.some("]]},
  {"name": "witness76-offer-discount-taken-for-a-side", "file": "lib/reconciliation/witness-offer.ts", "changes": [["own.some((column) => /[اإ]ضاف[ةه]/.test(name(column))) &&", ""]]},
  {"name": "witness76-offer-balance-kept-as-the-amount", "file": "lib/reconciliation/witness-offer.ts", "changes": [["column < 0 || column === reading.balance;", "column < 0;"]]},
  {"name": "witness76-offer-number-column-not-looked-for", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (number !== undefined) patch.reference = number;", ""]]},
  {"name": "witness76-offer-balance-a-rival-of-the-number", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(sheet, { ...mapping, ...patch }, [\n        reading.balance,\n      ]);", "(sheet, { ...mapping, ...patch });"]]},
  {"name": "witness76-newest-first-foot-not-read", "file": "lib/reconciliation/balance-witness.ts", "changes": [["(newestFirst ? read(last(balance, plus, minus)) : undefined)", "undefined"]]},
  {"name": "witness76-newest-first-foot-of-any-sum", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    if (!totals(foot)) return;\n", ""]]},
  {"name": "witness76-left-out-line-of-an-unusual-heading", "file": "lib/reconciliation/localized-read-errors.ts", "changes": [["if (!roleProven && !numbered) return;", "if (!roleProven) return;"]]},
  {"name": "witness76-left-out-short-number-confined", "file": "lib/reconciliation/localized-read-errors.ts", "changes": [["    normalizeReference(own).length >= 4 &&\n", ""]]},
  {"name": "witness76-left-out-word-confined", "file": "lib/reconciliation/localized-read-errors.ts", "changes": [["    (referenceLike(own) || /^\\p{Nd}+(?:[-/]\\p{Nd}+)?$/u.test(own));", "    true;"]]},
  {"name": "witness76-left-out-line-numbers-in-words-forgotten", "file": "lib/reconciliation/localized-read-errors.ts", "changes": [["...(roleProven ? [] : row.flatMap(numbersNamed)),", ""]]},
  {"name": "witness76-short-number-never-shown", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits > 1 && agrees));", "false);"]]},
  {"name": "witness76-short-number-of-one-digit", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits > 1 && agrees));", "agrees);"]]},
  {"name": "witness76-short-number-that-agrees-in-nothing", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits > 1 && agrees));", "digits > 1);"]]},
  {"name": "witness76-short-digits-of-another-month", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits > 1 && paid && days <= SHORT_DAYS)", "(digits > 1 && paid)"]]},
  {"name": "witness76-short-digits-of-another-amount", "file": "lib/reconciliation/same-number.ts", "changes": [["(digits > 1 && paid && days <= SHORT_DAYS)", "(digits > 1 && days <= SHORT_DAYS)"]]},
  {"name": "witness76-offer-bank-account", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(measured.test(name(column)) || elsewhere.test(name(column))),", "measured.test(name(column)),"]]},
  {"name": "witness76-offer-employee-account", "file": "lib/reconciliation/witness-offer.ts", "changes": [[".some((row) => says(row, (value) => elsewhere.test(plainArabic(value))))", ".some(() => false)"]]},
  {"name": "witness76-offer-running-total-refused-with-payments", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    !bothWays &&\n", ""]]},
  {"name": "witness76-offer-subtotal-that-moves", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        says(rows[row], (value) => namesTotal(value)) &&\n        unnumbered(row),", "        false,"]]},
  {"name": "witness76-offer-idle-total-refused", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        money(row, found.plus) !== (own.length > 1 ? money(row, own[1]) : 0) &&\n", ""]]},
  {"name": "witness76-offer-sum-with-a-day-a-movement", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        aDay.test(value.trim()),\n    );", "        false,\n    );"]]},
  {"name": "witness76-offer-sum-since-the-last-one", "file": "lib/reconciliation/witness-offer.ts", "changes": [["      [above, row],\n", ""]]},
  {"name": "witness76-offer-sum-of-the-lines-below", "file": "lib/reconciliation/witness-offer.ts", "changes": [["            [row, below],\n", ""]]},
  {"name": "witness76-offer-receipt-numbers-taken-for-amounts", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    figures(column) &&\n", ""]]},
  {"name": "witness76-offer-receipt-number-column", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    !/\\b(?:no|num(?:ber)?|ref(?:erence)?)\\b|#|رقم|مرجع/i.test(name(column)) &&\n", ""]]},
  {"name": "witness76-offer-part-of-an-account", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (many || another(row)) return true;", "if (another(row)) return true;"]]},
  {"name": "witness76-offer-another-branch", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (many || another(row)) return true;", "if (many) return true;"]]},
  {"name": "witness76-offer-another-day-another-branch", "file": "lib/reconciliation/witness-offer.ts", "changes": [[" && !aDay.test(value))", ")"]]},
  {"name": "witness76-offer-one-side-alone-kept", "file": "lib/reconciliation/witness-offer.ts", "changes": [["if (half || chosen.some(missing)) {", "if (chosen.some(missing)) {"]]},
  {"name": "witness76-offer-lines-out-of-order", "file": "lib/reconciliation/witness-offer.ts", "changes": [["    .sort((a, b) => a - b);", ";"]]},
  {"name": "witness76-offer-total-of-another-name-kept", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        !(reading.ends.includes(row) && says(sheet.rows[row], settled)) &&", "        !reading.ends.includes(row) &&"]]},
  {"name": "witness76-newest-first-heading-with-a-number", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    if (newestFirst && row < top && heading(row)) continue;\n", ""]]},
  {"name": "witness76-newest-first-line-taken-for-a-heading", "file": "lib/reconciliation/balance-witness.ts", "changes": [["row < top && heading(row)", "heading(row)"]]},
  {"name": "witness76-newest-first-figure-taken-for-a-heading", "file": "lib/reconciliation/balance-witness.ts", "changes": [["(cells[row][column] === null && /\\p{L}/u.test(rows[row][column])),", "cells[row][column] === null,"]]},
  {"name": "witness76-newest-first-foot-of-another-balance", "file": "lib/reconciliation/balance-witness.ts", "changes": [["    if (![undefined, last].includes(cells[foot][balance] ?? undefined)) return;\n", ""]]},
  {"name": "witness76-newest-first-foot-without-a-balance", "file": "lib/reconciliation/balance-witness.ts", "changes": [["read(last(balance, plus, minus))", "read(last(balance))"]]},
  {"name": "witness76-left-out-digits-not-confined", "file": "lib/reconciliation/localized-read-errors.ts", "changes": [["(referenceLike(own) || /^\\p{Nd}+(?:[-/]\\p{Nd}+)?$/u.test(own));", "referenceLike(own);"]]},
  {"name": "witness76-total-in-two-languages-of-one", "file": "lib/reconciliation/non-movement.ts", "changes": [["said.every((part) => namesTotal(part) || saysClosing(part))", "said.some((part) => namesTotal(part) || saysClosing(part))"]]},
  {"name": "witness76-total-in-two-languages-unknown", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (said.length > 1)\n", "  if (false as boolean)\n"]]},
  {"name": "witness76-left-out-line-summed-by-the-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (tally.bare && left(line)) continue;\n", "        if (left(line)) continue;\n"]]},
  {"name": "witness76-left-out-line-never-in-a-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (tally.bare && left(line)) continue;\n", ""]]},
  {"name": "witness76-left-out-line-before-a-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["      if (left(line)) continue;\n      prior = line;", "      prior = line;"]]},
  {"name": "witness76-left-out-line-in-every-undated-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["(lines.some(left) ? [false, true] : [false])", "[false]"]]},
  {"name": "witness76-left-out-line-in-no-undated-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["(lines.some(left) ? [false, true] : [false])", "[true]"]]},
  {"name": "witness76-total-since-the-last-one-forgotten", "file": "lib/reconciliation/non-movement.ts", "changes": [["      summedUp();\n      return;\n", "      return;\n"]]},
  {"name": "witness76-offer-paper-called-a-total", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        says(rows[row], (value) => namesTotal(value)) &&\n        unnumbered(row),", "        says(rows[row], (value) => namesTotal(value)),"]]},
  {"name": "witness76-total-above-its-lines", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (turned && downward(counting)) totalsIn(lines.toReversed());", "  if (false as boolean) totalsIn(lines.toReversed());"]]},
  {"name": "witness76-total-above-in-any-order", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (turned && downward(counting)) totalsIn(lines.toReversed());", "  if (downward(counting)) totalsIn(lines.toReversed());"]]},
  {"name": "witness76-total-above-unproven-balances", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (turned && downward(counting)) totalsIn(lines.toReversed());", "  if (turned) totalsIn(lines.toReversed());"]]},
  {"name": "witness76-dated-total-breaks-the-opening", "file": "lib/reconciliation/non-movement.ts", "changes": [["    [from, from.filter((line) => !mayBeTotal(line))].some(", "    [from].some("]]},
  {"name": "witness76-order-without-the-days", "file": "lib/reconciliation/non-movement.ts", "changes": [["      0,\n    ) < 0;", "      0,\n    ) < 1e9;"]]},
  {"name": "witness76-still-line-above-is-later", "file": "lib/reconciliation/non-movement.ts", "changes": [["(known && numberless && turned === (order !== lines)) || summed", "(known && numberless) || summed"]]},
  {"name": "witness76-moved-line-called-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["        !clean(line) ||\n        moved.has(line)\n      )\n        return false;", "        !clean(line)\n      )\n        return false;"]]},
  {"name": "witness76-moved-line-equal-to-a-sum", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (moved.has(line)) return;\n    const labels", "    const labels"]]},
  {"name": "witness76-moved-in-print-order", "file": "lib/reconciliation/non-movement.ts", "changes": [["(turned ? lines.toReversed() : lines)\n    .flatMap", "lines\n    .flatMap"]]},
  {"name": "witness76-moved-first-line-without-a-next", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (!i && !goesOn) return;\n", ""]]},
  {"name": "witness76-moved-first-line-forgotten", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (!i && !goesOn) return;", "    if (!i) return;"]]},
  {"name": "witness76-moved-last-line-named-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (goesOn && line.row.some((value) => namesTotal(value)))", "    if (line.row.some((value) => namesTotal(value)))"]]},
  {"name": "witness76-moved-line-dropped-by-name", "file": "lib/reconciliation/core.ts", "changes": [["label && structuralReadingSafe && !moving.has(rn)", "label && structuralReadingSafe"]]},
  {"name": "witness76-offer-returned-cheque-a-credit", "file": "lib/reconciliation/witness-offer.ts", "changes": [["(?<!شيك )مرتجع", "مرتجع"]]},
  {"name": "witness76-offer-for-an-escrow", "file": "lib/reconciliation/witness-offer.ts", "changes": [["|escrow|trust (?:fund|balance|account|ledger)|wallet)", "|wallet)"]]},
  {"name": "witness76-offer-for-a-meter", "file": "lib/reconciliation/witness-offer.ts", "changes": [["|meters?|metres?|points?", "|points?"]]},
  {"name": "witness76-offer-for-a-wallet", "file": "lib/reconciliation/witness-offer.ts", "changes": [["|موظفين|محفظ[ةه])", "|موظفين)"]]},
  {"name": "witness76-offer-asks-what-is-proven", "file": "lib/reconciliation/witness-offer.ts", "changes": [["        !known?.has(row + 1) &&\n", ""]]},
  {"name": "witness76-branch-total-unknown", "file": "lib/reconciliation/non-movement.ts", "changes": [["(line.row.some(namesTotal) || endsNamed(line)));", "line.row.some(namesTotal));"]]},
  {"name": "witness76-branch-total-without-sums", "file": "lib/reconciliation/non-movement.ts", "changes": [["(known && numberless && turned === (order !== lines)) || summed", "(numberless && turned === (order !== lines)) || summed"]]},
  {"name": "witness76-branch-total-without-a-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["return numberless && summed && (known || twoSided(line));", "return numberless && summed;"]]},
  {"name": "witness76-order-told-by-a-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["    mayBeTotal(line) ? [] : (dayOf(line) ?? []),", "    dayOf(line) ?? [],"]]},
  {"name": "witness76-total-from-the-first-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (ended && tally.part) {", "        if (ended) {"]]},
  {"name": "witness76-total-since-the-one-before", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (ended && tally.part) {", "        if (false as boolean) {"]]},
  {"name": "witness76-two-totals-in-a-row", "file": "lib/reconciliation/non-movement.ts", "changes": [["      if (totals.has(line.rn)) ended = true;\n", "      if (totals.has(line.rn)) for (const tally of sums) if (tally.part) Object.assign(tally, { sum: zero, count: 0 });\n"]]},
  {"name": "witness76-total-ends-every-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["      ended = false;\n      if (left(line))", "      if (left(line))"]]},
  {"name": "witness76-branch-total-one-sided", "file": "lib/reconciliation/non-movement.ts", "changes": [["!!by && by.length > 1 && !by.includes(0n);", "!!by;"]]},
  {"name": "witness76-net-movement-of-a-month", "file": "lib/reconciliation/non-movement.ts", "changes": [["(?:(?:sub ?)?total|net (?:movement|change|activity))$/i.test(", "(?:(?:sub ?)?total)$/i.test("]]},
  {"name": "witness76-closing-behind-a-dated-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (!all && !provenBy((each) => !sumsUp(each))) return;", "    if (!all) return;"]]},
  {"name": "witness76-ends-behind-a-dated-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["      inside.filter((line) => !sumsUp(line)),\n", "      inside,\n"]]},
  {"name": "witness76-closing-behind-a-moved-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["    mayBeTotal(line) &&\n    !moved.has(line);", "    mayBeTotal(line);"]]},
  {"name": "witness76-ends-held-by-an-unproven-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (lines.some(sumsUp))\n", "  if (false as boolean)\n"]]},
  {"name": "witness76-ends-dropped-for-any-total", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (lines.some(sumsUp))\n", "  if (lines.some(callsItselfTotal))\n"]]},
  {"name": "witness76-ends-with-the-total-counted", "file": "lib/reconciliation/non-movement.ts", "changes": [["  if (!joinsEnds(inside, false))\n", "  if (true as boolean)\n"]]},
  {"name": "witness76-ends-forgotten-when-past", "file": "lib/reconciliation/non-movement.ts", "changes": [["        if (past) pastTotals.push({ line, moves: line.movement });\n", ""]]},
  {"name": "witness76-closing-forgotten-when-past", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (!all) pastTotals.push({ line, moves: line.movement });\n", ""]]},
  {"name": "witness76-ends-keep-their-proof", "file": "lib/reconciliation/non-movement.ts", "changes": [["      line.movement = before;\n      proven.delete(line.rn);\n", "      line.movement = before;\n"]]},
  {"name": "witness76-ends-not-lines-again", "file": "lib/reconciliation/non-movement.ts", "changes": [["      line.movement = before;\n      proven.delete(line.rn);\n", "      proven.delete(line.rn);\n"]]},
  {"name": "witness76-unnamed-total-without-its-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["        (!named && stays === undefined) ||\n", ""]]},
  {"name": "witness76-two-sided-line-with-a-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["    openingNumber.test(cell(line.row, mapping.reference)) && twoSided(line);", "    twoSided(line);"]]},
  {"name": "witness76-two-sided-line-unknown", "file": "lib/reconciliation/non-movement.ts", "changes": [["    noDocument(line) ||\n", ""]]},
  {"name": "witness76-two-sided-line-summed-again", "file": "lib/reconciliation/non-movement.ts", "changes": [["      if (!line.movement || noDocument(line)) continue;", "      if (!line.movement) continue;"]]},
  {"name": "witness76-foot-total-another-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["        stays === balanceOf(top!) &&\n", ""]]},
  {"name": "witness76-foot-total-is-the-oldest-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["        !follows(stays, prior) &&\n", ""]]},
  {"name": "witness76-stated-balance-unknown", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (stays !== undefined && before && balanceOf(before) === stays)", "    if (false as boolean)"]]},
  {"name": "witness76-stated-balance-of-another-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["    if (stays !== undefined && before && balanceOf(before) === stays)", "    if (before)"]]},
  {"name": "witness76-stated-balance-in-print", "file": "lib/reconciliation/non-movement.ts", "changes": [["      turned ? lines.slice(at + 1) : lines.slice(0, at).reverse()\n", "      lines.slice(0, at).reverse()\n"]]},
  {"name": "witness76-stated-balance-any-words", "file": "lib/reconciliation/non-movement.ts", "changes": [["      !row.some((value) => balanceName.test(plainArabic(value))) ||\n", ""]]},
  {"name": "witness76-stated-balance-with-a-sum", "file": "lib/reconciliation/non-movement.ts", "changes": [["      !wordsOnly({ ...line, row: row.with(mapping.date, '') })\n", "      (false as boolean)\n"]]},
  {"name": "witness76-order-by-the-two-ends", "file": "lib/reconciliation/non-movement.ts", "changes": [["    days.reduce(\n      (sum, day, i) => sum + +(day > days[i - 1]) - +(day < days[i - 1]),\n      0,\n    ) < 0;", "    days[0] > days.at(-1)!;"]]},
  {"name": "witness76-opening-above-the-totals", "file": "lib/reconciliation/non-movement.ts", "changes": [["    .some((line) => moves(line) && !mayBeTotal(line))", "    .some(moves)"]]},
  {"name": "witness76-total-and-closing-of-one", "file": "lib/reconciliation/non-movement.ts", "changes": [["namesTotal(part) || saysClosing(part)", "namesTotal(part)"]]},
  {"name": "witness76-reader-total-without-the-first", "file": "lib/reconciliation/balance-witness.ts", "changes": [["        figure === sums[i] - begun ||\n", ""]]},
  {"name": "witness76-foot-total-in-any-order", "file": "lib/reconciliation/non-movement.ts", "changes": [["          turned &&\n          order === lines &&\n", ""]]},
  {"name": "witness76-foot-total-without-its-sums", "file": "lib/reconciliation/non-movement.ts", "changes": [["          !follows(stays, prior) &&\n          summed\n", "          !follows(stays, prior)\n"]]},
  {"name": "witness76-foot-total-unknown", "file": "lib/reconciliation/non-movement.ts", "changes": [["          !follows(stays, prior) &&\n          summed\n", "          (false as boolean)\n"]]},
  {"name": "structure75-learned-before-more", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const BEFORE_DAYS = 7;", "const BEFORE_DAYS = 8;"]]},
  {"name": "structure75-learned-after-more", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const AFTER_DAYS = 31;", "const AFTER_DAYS = 40;"]]},
  {"name": "structure75-learned-late-more", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const LATE_DAYS = 92;", "const LATE_DAYS = 93;"]]},
  {"name": "structure75-learned-amount-more", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const AMOUNT_PART = 20;", "const AMOUNT_PART = 19;"]]},
  {"name": "structure75-learned-digits-fewer", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const PROOF_DIGITS = 12;", "const PROOF_DIGITS = 10;"]]},
  {"name": "structure75-learned-typed-two-digits", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["const DIGITS = 3;", "const DIGITS = 2;"]]},
  {"name": "structure75-learned-date-is-number", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["      holds(relation, s.parts.runs[a], l.parts.runs[b]) &&\n      !tellsDate(s.parts.runs[a], s.t),", "      holds(relation, s.parts.runs[a], l.parts.runs[b]),"]]},
  {"name": "structure75-learned-turn-believed", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["    (relation.kind === 'shift' && countedInTurn(runs))", "    (relation.kind === 'shift' && !runs.length)"]]},
  {"name": "structure75-learned-one-number-twice", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["        own = bare(run);", "        own = run;"]]},
  {"name": "structure75-learned-denied-share", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["    proof.length < group.length * SHARE ||\n", ""]]},
  {"name": "structure75-learned-words-denied-kept", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["([words, rows]) => rows.length >= all.get(words)!.length * SHARE", "([words, rows]) => rows.length > 0 && all.has(words)"]]},
  {"name": "structure75-learned-branch-forgotten", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["      parts.runs[i] === run ||\n", "      parts.runs[i] !== '' ||\n"]]},
  {"name": "structure75-learned-year-forgotten", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["  together.every(([i, j]) => alike(s.parts.runs[i], l.parts.runs[j]));", "  together.every(([i, j]) => !!s.parts.runs[i] && !!l.parts.runs[j]);"]]},
  {"name": "structure75-learned-rival-forgotten", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["            !rival(l) &&\n", ""]]},
  {"name": "structure75-learned-twice-there", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["          return !another &&\n", "          return true &&\n"]]},
  {"name": "structure75-learned-words-unseen", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["            words.has(pairOfWords({ s, l })) &&\n", ""]]},
  {"name": "structure75-learned-typed-any-amount", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["          closeEnough(s.t, typed[0].row.t, true) &&", "          closeEnough(s.t, typed[0].row.t, false) &&"]]},
  {"name": "structure75-learned-typed-twice", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["        return typed.length === 1 &&", "        return typed.length > 0 &&"]]},
  {"name": "structure75-learned-typed-denied", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["          deniesNothing(s, typed[0].row, number, numbering)", "          !!numbering"]]},
  {"name": "structure75-learned-rejected-teaches", "file": "lib/reconciliation/learned-numbering.ts", "changes": [[" && !decided.has(l.id) && !rejected(s, l)", " && !decided.has(l.id) && !!rejected"]]},
  {"name": "structure75-learned-linked-forgotten", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["  const anchors = [...linked, ...trusted]", "  const anchors = [...linked.slice(0, 0), ...trusted]"]]},
  {"name": "structure75-learned-scattered-dates", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["  const trusted = near.length >= equal.length * NEAR_SHARE ? near : [];", "  const trusted = near;"]]},
  {"name": "structure75-learned-words-group-forgotten", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["          (part) => bestOf(part) ?? [],", "          (part) => (part.length < 0 ? (bestOf(part) ?? []) : []),"]]},
  {"name": "structure75-learned-alone-uncompared", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["  if (compared < PROOF) return [];", "  if (compared < 1) return [];"]]},
  {"name": "structure75-learned-alone-payments", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["    if (amount <= 0 || more ||", "    if (amount === 0 || more ||"]]},
  {"name": "structure75-learned-alone-in-relation", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["      !inOurs.has(a) &&\n      !inTheirs.has(b) &&\n", ""]]},
  {"name": "structure75-learned-together-difference", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["    return !learnedOtherForm && supplier.amount === ledger.amount", "    return !learnedOtherForm"]]},
  {"name": "structure75-learned-together-typed", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["    return !learnedOtherForm && supplier.amount", "    return supplier.amount"]]},
  {"name": "structure75-learned-one-number-any", "file": "lib/reconciliation/learned-numbering.ts", "changes": [["  return x?.length === 1 && y?.length === 1 &&", "  return !!x?.length && !!y?.length &&"]]},
  {"name": "structure75-learned-approved", "file": "lib/reconciliation/cases.ts", "changes": [["      s.amount === l.amount ? 'AMBIGUOUS_CANDIDATE' : 'AMOUNT_VARIANCE',\n      'Needs Review',\n      [s],\n      [l],\n      LEARNED_NUMBER_RULE,", "      s.amount === l.amount ? 'AMBIGUOUS_CANDIDATE' : 'AMOUNT_VARIANCE',\n      'Matched',\n      [s],\n      [l],\n      LEARNED_NUMBER_RULE,"]]},
  {"name": "structure75-learned-typed-unsaid", "file": "lib/reconciliation/cases.ts", "changes": [["    if (otherForm) c.learnedOtherForm = true;\n", ""]]},
  {"name": "structure75-learned-checker-approved", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["        c.status === 'Needs Review' &&\n        !rejected", "        !rejected"]]},
  {"name": "structure75-learned-checker-compared", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["  check(numbering.compared === lessons.length);\n", ""]]},
  {"name": "structure75-learned-checker-judged", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["    check(\n      one.judged === whole || (one.words.length === 1 && one.judged === part),\n    );\n", ""]]},
  {"name": "structure75-learned-checker-proof-twice", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["      check(taught.has(pair) && !pairs.has(pair));", "      check(taught.has(pair));"]]},
  {"name": "structure75-learned-checker-relation", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["          words.has(x.words + '|' + y.words) &&\n          agrees(one.relation, a, b),", "          words.has(x.words + '|' + y.words),"]]},
  {"name": "structure75-learned-checker-few", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["      all.length >= 4 &&\n", "      all.length >= 3 &&\n"]]},
  {"name": "structure75-learned-checker-nothing-told", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["  if (!numbering) return check(!shown.length);", "  if (!numbering) return;"]]},
  {"name": "structure75-learned-checker-sentence", "file": "lib/reconciliation/verification/numbering.ts", "changes": [[" &&\n        c.evidence[1].includes(` ${one!.proof.length} من ${one!.judged} `),", ","]]},
  {"name": "structure75-learned-checker-alone", "file": "lib/reconciliation/verification/numbering.ts", "changes": [["          alone(s, l) &&\n          near(s, l) &&\n          numbering.compared >= 4 &&", "          near(s, l) &&\n          numbering.compared >= 4 &&"]]},
  {"name": "structure75-learned-checker-called", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["    verifyNumbering(result, input.decisions ?? [], rejected);\n", ""]]},
  {"name": "structure75-stated-period-any-number", "file": "lib/reconciliation/non-movement.ts", "changes": [[".every((word) => periodWord.test(word) || monthNumber(word) > 0)", ".every((word) => periodWord.test(word) || /\\d/.test(word) || monthNumber(word) > 0)"]]},
  {"name": "structure75-stated-signature-anywhere", "file": "lib/reconciliation/non-movement.ts", "changes": [["            !(at > last && /^[\\p{L} ./]+[:：]/u.test(named))))", "            !(at > last)))"]]},
  {"name": "structure75-stated-column-few", "file": "lib/reconciliation/balance-column.ts", "changes": [["    lines.length < 5\n", "    lines.length < 4\n"]]},
  {"name": "structure75-stated-column-any-way", "file": "lib/reconciliation/balance-column.ts", "changes": [["      return same !== 0 && same === way;", "      return same !== 0;"]]},
  {"name": "structure75-stated-column-breaks", "file": "lib/reconciliation/balance-column.ts", "changes": [["      if (from === undefined || to === undefined) return false;", "      if (from === undefined || to === undefined) return true;"]]},
  {"name": "structure75-stated-column-newest-first", "file": "lib/reconciliation/balance-column.ts", "changes": [["          [lines, [...lines].reverse()].some((order) => runs(column, order))", "          runs(column, lines)"]]},
  {"name": "structure75-stated-equation", "file": "lib/reconciliation/core.ts", "changes": [["(!!start || bothPrinted) &&", "!!start &&"]]},
  {"name": "structure75-stated-checker-called", "file": "lib/reconciliation/verification/supplier.ts", "changes": [["      check(joinHolds(sheet, mapping, scope, reading));", "      check(true);"]]},
  {"name": "structure75-stated-part-of-name", "file": "lib/reconciliation/stated-balance.ts", "changes": [["every((part) => words.test(part.trim()))", "some((part) => words.test(part.trim()))"]]},
  {"name": "structure75-stated-more-than-one-way", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  if (new Set(found.map(String)).size !== 1) return;", "  if (!found.length) return;"]]},
  {"name": "structure75-stated-across-zero", "file": "lib/reconciliation/stated-balance.ts", "changes": [["from * to < 0 === across", "true"]]},
  {"name": "structure75-stated-one-side-said", "file": "lib/reconciliation/stated-balance.ts", "changes": [["!!first.side === !!last.side && first.value", "first.value"]]},
  {"name": "structure75-stated-shared-cell-below", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    if (parts.length > 1 && inside) return [];\n", ""]]},
  {"name": "structure75-stated-under-a-document", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    (inside &&\n      beside.some(", "    (!inside &&\n      beside.some("]]},
  {"name": "structure75-stated-two-figures", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    figures.length !== 1 ||\n", "    !figures.length ||\n"]]},
  {"name": "structure75-stated-any-code", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  code[kind].test(plainArabic(text));", "  /./.test(text);"]]},
  {"name": "structure75-stated-credit-side", "file": "lib/reconciliation/stated-balance.ts", "changes": [["value: side === 'credit' ? -value : value", "value"]]},
  {"name": "structure75-stated-own-credit", "file": "lib/reconciliation/stated-balance.ts", "changes": [["          ? size\n          : -size", "          ? size\n          : size"]]},
  {"name": "structure75-stated-currencies-disagree", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    if (said.length && !currencies.length) return [];\n", ""]]},
  {"name": "structure75-stated-any-words-after", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  if (money.trim() && !currencies.length) return;\n", ""]]},
  {"name": "structure75-stated-two-openings", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    starts.length !== 1 ||\n", "    !starts.length ||\n"]]},
  {"name": "structure75-stated-two-closings", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    ends.length + (known === null ? 0 : 1) !== 1 ||", "    ends.length + (known === null ? 0 : 1) < 1 ||"]]},
  {"name": "structure75-stated-still-a-line", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    named.some(({ row }) => !isAside(result, row)) ||\n", ""]]},
  {"name": "structure75-stated-closing-disagrees", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (ends.some(({ value }) => Math.abs(value) !== Math.abs(closing))) return;\n", ""]]},
  {"name": "structure75-stated-evidence-twice", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  metadata.evidence = metadata.evidence.filter(\n    ({ field }) => field !== 'closingBalance',\n  );\n", ""]]},
  {"name": "structure75-stated-silent-closing", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (closingBalance === null && !mapping.closing.trim() && left)", "  if (false as boolean && left)"]]},
  {"name": "structure75-stated-asks-the-accountant", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (closingBalance === null && !mapping.closing.trim() && left)", "  if (closingBalance === null && left)"]]},
  {"name": "structure75-stated-lines-between", "file": "lib/reconciliation/non-movement.ts", "changes": [["      outside(start.row) &&\n      outside(finish.row) &&\n", ""]]},
  {"name": "structure75-stated-many-named", "file": "lib/reconciliation/non-movement.ts", "changes": [["      starts.length ||\n      finishes.length ||\n", ""]]},
  {"name": "structure75-stated-unproven-lines", "file": "lib/reconciliation/non-movement.ts", "changes": [["      !!joinBalances(start, finish, Number(moved));", "      true;"]]},
  {"name": "structure75-stated-two-currencies", "file": "lib/reconciliation/non-movement.ts", "changes": [["        stated.currencies.some((one) => finish.currencies.includes(one))) &&", "        true) &&"]]},
  {"name": "structure75-stated-currency-of-the-scope", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["        currencies.length &&\n        !currencies.includes(scope.currency.toUpperCase())\n", "        false as boolean\n"]]},
  {"name": "structure75-stated-own-direction", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["value: stated.own ? value * mapping.multiplier || 0 : value", "value"]]},
  {"name": "structure75-stated-month-end", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["new Date(Date.UTC(+year, month - first, first))", "new Date(Date.UTC(+year, month - first, 1))"]]},
  {"name": "structure75-stated-checker-size", "file": "lib/reconciliation/verification/printed.ts", "changes": [["        Math.abs(stated) === Math.abs(reading[kind]!) * unit\n", "        !!unit\n"]]},
  {"name": "structure75-stated-checker-equation", "file": "lib/reconciliation/verification/printed.ts", "changes": [["    opening + total === closing &&\n    (['opening', 'closing']", "    (['opening', 'closing']"]]},
  {"name": "structure75-stated-checker-name", "file": "lib/reconciliation/verification/printed.ts", "changes": [["  return names.length && plainWords &&", "  return plainWords &&"]]},
  {"name": "structure75-stated-checker-words", "file": "lib/reconciliation/verification/printed.ts", "changes": [["  return names.length && plainWords &&", "  return names.length &&"]]},
  {"name": "structure75-stated-checker-side", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      side * mapping.multiplier !== Math.sign(opening)\n", "      !side\n"]]},
  {"name": "structure75-stated-checker-still-a-line", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      if (!cell || transactions.some(({ row }) => row === cell.row))", "      if (!cell)"]]},
  {"name": "structure75-stated-checker-unnamed", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      if (cell.method !== 'joined') return kind === 'opening';", "      if (cell.method !== 'joined') return true;"]]},
  {"name": "structure75-stated-checker-opening-line", "file": "lib/reconciliation/verification/printed.ts", "changes": [["    if (lines.some(({ row }) => row === cell.row)) return false;\n", ""]]},
  {"name": "structure75-stated-number-two-columns", "file": "lib/reconciliation/numbered-column.ts", "changes": [["  return columns.length === 1 &&", "  return columns.length &&"]]},
  {"name": "structure75-stated-number-any-name", "file": "lib/reconciliation/numbered-column.ts", "changes": [["    !ownOrOrder.test(names[only]) &&\n", ""]]},
  {"name": "structure75-stated-number-no-name", "file": "lib/reconciliation/numbered-column.ts", "changes": [["    names[only] &&\n", ""]]},
  {"name": "structure75-stated-number-few-lines", "file": "lib/reconciliation/numbered-column.ts", "changes": [["  if (dated.length < 5) return;", "  if (dated.length < 4) return;"]]},
  {"name": "structure75-stated-number-some-lines", "file": "lib/reconciliation/numbered-column.ts", "changes": [["    values.every(Boolean) &&\n", ""]]},
  {"name": "structure75-stated-number-repeated", "file": "lib/reconciliation/numbered-column.ts", "changes": [["    mostlyOwn(values) &&\n", ""]]},
  {"name": "structure75-stated-number-other-thing", "file": "lib/reconciliation/numbered-column.ts", "changes": [["      otherThing.test(name)\n", "      (false as boolean)\n"]]},
  {"name": "structure75-stated-number-told", "file": "lib/reconciliation/numbered-column.ts", "changes": [["  mapping.reference >= 0 &&\n  !saysNumber", "  mapping.reference < 0 &&\n  !saysNumber"]]},
  {"name": "structure75-stated-number-told-too-often", "file": "lib/reconciliation/numbered-column.ts", "changes": [["  !saysNumber.test(\n    wholeWords(headerLabels(sheet, mapping.header)[mapping.reference] ?? ''),\n  ) &&\n", ""]]},
  {"name": "structure75-stated-left-unsaid", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (left) result.warnings.push(openingLeft(left.row));\n", ""]]},
  {"name": "structure75-stated-left-said-always", "file": "lib/reconciliation/opening-balance.ts", "changes": [["    join(sheet, mapping, result, decimals)\n  )\n    return;", "    join(sheet, mapping, result, decimals)\n  )\n    result.warnings.push('');"]]},
  {"name": "structure75-stated-beside-the-lines", "file": "lib/reconciliation/opening-balance.ts", "changes": [["  if (result.transactions.some(({ row }) => printed(row) !== undefined))\n    return false;\n", ""]]},
  {"name": "structure75-stated-disagrees-with-balances", "file": "lib/reconciliation/non-movement.ts", "changes": [["      agreesWithBalances(BigInt(start.value), between) &&\n", ""]]},
  {"name": "structure75-stated-agrees-at-one-end", "file": "lib/reconciliation/non-movement.ts", "changes": [["(agrees[0] && agrees.at(-1)!)", "(agrees[0] || agrees.at(-1)!)"]]},
  {"name": "structure75-stated-agrees-at-every-line", "file": "lib/reconciliation/non-movement.ts", "changes": [["(agrees[0] && agrees.at(-1)!)", "agrees.every(Boolean)"]]},
  {"name": "structure75-stated-total-after-its-period", "file": "lib/reconciliation/non-movement.ts", "changes": [["    (from > 0 &&\n      /^(?:(?:sub ?)?total|net (?:movement|change|activity))$/i.test(\n        words.slice(from).join(' '),\n      ))", "    false"]]},
  {"name": "structure75-stated-total-any-word", "file": "lib/reconciliation/non-movement.ts", "changes": [["      /^(?:(?:sub ?)?total|net (?:movement|change|activity))$/i.test(\n        words.slice(from).join(' '),\n      )", "      /total/i.test(words.slice(from).join(' '))"]]},
  {"name": "structure75-stated-page-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["    pages.has(page(once(line.row))) &&", "    pages.has(once(line.row)) &&"]]},
  {"name": "structure75-stated-page-dated", "file": "lib/reconciliation/non-movement.ts", "changes": [["!digits.test(page(line.row[filled[0]]))", "!digits.test(line.row[filled[0]])"]]},
  {"name": "structure75-stated-init-code", "file": "lib/reconciliation/non-movement.ts", "changes": [["  /^(?:[-–—*.\\s]*|0+|(?:op(?:e?n|b|ening)?|init(?:ial)?|", "  /^(?:[-–—*.\\s]*|0+|(?:op(?:e?n|b|ening)?|"]]},
  {"name": "structure75-stated-total-unproven-unsaid", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["  if (unproven.length)\n", "  if (false as boolean)\n"]]},
  {"name": "structure75-stated-total-unproven-numbered", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["      !sheet.rows[line.row - 1]?.[mapping.reference]?.trim() &&\n      says(line.row, namesTotal),", "      says(line.row, namesTotal),"]]},
  {"name": "structure75-stated-year-before-balance", "file": "lib/reconciliation/reading-doubts.ts", "changes": [["value.replace(/^\\s*\\p{Nd}{4}\\s+/u, '')", "value"]]},
  {"name": "structure75-stated-own-words-unsaid", "file": "lib/reconciliation/reading-doubts.ts", "changes": [[" ||\n    balanceKind(text)?.kind === kind", ""]]},
  {"name": "structure75-stated-side-after-its-name", "file": "lib/reconciliation/stated-balance.ts", "changes": [["[...beside, named.side ?? '']", "[...beside]"]]},
  {"name": "structure75-stated-side-beside-it", "file": "lib/reconciliation/stated-balance.ts", "changes": [["[...beside, named.side ?? '']", "[named.side ?? '']"]]},
  {"name": "structure75-stated-sides-disagree", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    if (sides.size > 1) return [];\n", ""]]},
  {"name": "structure75-stated-branch-beside-it", "file": "lib/reconciliation/stated-balance.ts", "changes": [["        (line, i) => i !== row - 1 && line[column]?.trim() === value,", "        () => false,"]]},
  {"name": "structure75-stated-branch-only-here", "file": "lib/reconciliation/stated-balance.ts", "changes": [["        (line, i) => i !== row - 1 && line[column]?.trim() === value,", "        () => true,"]]},
  {"name": "structure75-stated-figure-again", "file": "lib/reconciliation/stated-balance.ts", "changes": [["besideIt.length === 1 && size(besideIt[0]) === size(balance)", "(false as boolean)"]]},
  {"name": "structure75-stated-balance-of-nothing", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  if (!figures.length)\n    figures = cells", "  if (false as boolean)\n    figures = cells"]]},
  {"name": "structure75-stated-nothing-with-currency", "file": "lib/reconciliation/stated-balance.ts", "changes": [["figureOf(value)?.number ?? value", "value"]]},
  {"name": "structure75-stated-line-without-a-day", "file": "lib/reconciliation/core.ts", "changes": [["          [unreadableDate, bothEmpty, bothFilled].includes(message) &&\n          statedBalances(sheet, mapping, rn, scope.decimals).length", "          (false as boolean)"]]},
  {"name": "structure75-stated-line-any-error", "file": "lib/reconciliation/core.ts", "changes": [["          [unreadableDate, bothEmpty, bothFilled].includes(message) &&\n", ""]]},
  {"name": "structure75-stated-line-any-row", "file": "lib/reconciliation/core.ts", "changes": [["          statedBalances(sheet, mapping, rn, scope.decimals).length\n", "          message\n"]]},
  {"name": "structure75-stated-number-order-rival", "file": "lib/reconciliation/numbered-column.ts", "changes": [["filled.length === values.length && mostlyOwn(values)", "filled.length > 0"]]},
  {"name": "structure75-stated-number-order-no-rival", "file": "lib/reconciliation/numbered-column.ts", "changes": [["filled.length === values.length && mostlyOwn(values)", "false"]]},
  {"name": "structure75-stated-number-partly-filled", "file": "lib/reconciliation/numbered-column.ts", "changes": [["      : filled.length * 3 >= values.length) &&", "      : filled.length === values.length) &&"]]},
  {"name": "structure75-stated-number-of-a-balance", "file": "lib/reconciliation/numbered-column.ts", "changes": [["      !row.some((value) => balanceKind(value)) &&\n", ""]]},
  {"name": "structure75-stated-checker-figure-again", "file": "lib/reconciliation/verification/printed.ts", "changes": [["          (amounts.includes(n) &&\n            running.includes(k) &&\n            Math.abs(read(k, i) ?? NaN) === Math.abs(figure() ?? NaN)) ||", "          (amounts.includes(n) && running.includes(k)) ||"]]},
  {"name": "structure75-stated-checker-branch-only-here", "file": "lib/reconciliation/verification/printed.ts", "changes": [["            sheet.rows.some((row, j) => j !== i && plain(row[k] ?? '') === text)))", "            sheet.rows.length > 0))"]]},
  {"name": "structure75-stated-total-net-side", "file": "lib/reconciliation/non-movement.ts", "changes": [["net(line.amounts!) === net(sum)", "size(net(line.amounts!)) === size(net(sum))"]]},
  {"name": "structure75-stated-total-net-unread", "file": "lib/reconciliation/non-movement.ts", "changes": [["          (line.amounts!.includes(0n) && net(line.amounts!) === net(sum)))", "          (false as boolean))"]]},
  {"name": "structure75-stated-total-net-two-sides", "file": "lib/reconciliation/non-movement.ts", "changes": [["line.amounts!.includes(0n) && net(", "net("]]},
  {"name": "structure75-stated-line-empty", "file": "lib/reconciliation/core.ts", "changes": [["[unreadableDate, bothEmpty, bothFilled].includes(message)", "[unreadableDate, bothFilled].includes(message)"]]},
  {"name": "structure75-stated-equation-difference", "file": "lib/reconciliation/core.ts", "changes": [["result.opening !== null && (start || bothPrinted)", "result.opening !== null && start"]]},
  {"name": "structure75-stated-equation-typed-opening", "file": "lib/reconciliation/core.ts", "changes": [["  const bothPrinted = !mapping.opening.trim() && !mapping.closing.trim();", "  const bothPrinted = !mapping.closing.trim();"]]},
  {"name": "structure75-stated-equation-typed-closing", "file": "lib/reconciliation/core.ts", "changes": [["  const bothPrinted = !mapping.opening.trim() && !mapping.closing.trim();", "  const bothPrinted = !mapping.opening.trim();"]]},
  {"name": "structure75-stated-totals-beside-it", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    running.length === 1 &&\n    besideIt.length < figures.length", "    (false as boolean) &&\n    besideIt.length < figures.length"]]},
  {"name": "structure75-stated-totals-anywhere", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    besideIt.every(({ column }) => amounts.includes(column))\n", "    besideIt.length > 0\n"]]},
  {"name": "structure75-stated-b-f-in-brackets", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    .replace(/\\s*\\((b\\/?f|c\\/?f)\\)/gi, ' $1')", ""]]},
  {"name": "structure75-stated-closing-totals", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["          filled.length > 1 &&\n          running.length === 1", "          (false as boolean) &&\n          running.length === 1"]]},
  {"name": "structure75-stated-closing-any-figure", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["filled.every((col) => col === running[0] || sums.includes(col))", "filled.length > 0"]]},
  {"name": "structure75-stated-page-mark-dashes", "file": "lib/reconciliation/non-movement.ts", "changes": [[".replace(/^[-–—*=\\s]+/, '')", ""]]},
  {"name": "structure75-stated-balance-in-the-middle", "file": "lib/reconciliation/non-movement.ts", "changes": [["    (beside(line) &&\n      line.row.some(", "    (!beside(line) &&\n      line.row.some("]]},
  {"name": "structure75-stated-balance-any-words", "file": "lib/reconciliation/non-movement.ts", "changes": [["/\\bbal(?:ance)?\\b|رصيد/i.test(value)", "value.trim() !== ''"]]},
  {"name": "structure75-stated-net-movement", "file": "lib/reconciliation/non-movement.ts", "changes": [["net (?:movement|change|activity)|", ""]]},
  {"name": "structure75-stated-two-languages-doc", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["(part) => says(part) || (field === 'reference' && document.test(part)),", "(part) => says(part),"]]},
  {"name": "structure75-stated-two-languages-none", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["    parts.some(says) &&\n", ""]]},
  {"name": "structure75-stated-checker-totals", "file": "lib/reconciliation/verification/printed.ts", "changes": [["          (running.includes(n) && amounts.includes(k)) ||\n", ""]]},
  {"name": "structure75-stated-dash-is-a-day", "file": "lib/reconciliation/non-movement.ts", "changes": [["openingNumber.test(day) || named === mapping.date", "!day || named === mapping.date"]]},
  {"name": "structure75-stated-opening-any-day", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (openingNumber.test(day) || named === mapping.date || dated(start.row)) &&\n", ""]]},
  {"name": "structure75-stated-opening-own-words", "file": "lib/reconciliation/non-movement.ts", "changes": [["    saysOpening(value) || balanceKind(value)?.kind === 'opening';", "    saysOpening(value);"]]},
  {"name": "structure75-stated-opening-own-words-last", "file": "lib/reconciliation/non-movement.ts", "changes": [["      (opensLine(line.row, mapping) || line.row.some(opens)),", "      opensLine(line.row, mapping),"]]},
  {"name": "structure75-stated-code-under-the-day", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    if (inside && !amounts.includes(column) && balanceCode(kind, value))", "    if (\n      inside &&\n      column !== mapping.date &&\n      !amounts.includes(column) &&\n      balanceCode(kind, value)\n    )"]]},
  {"name": "structure75-stated-closing-line-any-amounts", "file": "lib/reconciliation/non-movement.ts", "changes": [["        sums.some((totals) => same(own, totals)) ||\n", "        own.length > 0 ||\n"]]},
  {"name": "structure75-stated-closing-line-no-totals", "file": "lib/reconciliation/non-movement.ts", "changes": [["        sums.some((totals) => same(own, totals)) ||\n", ""]]},
  {"name": "structure75-stated-closing-line-net-of-two-sides", "file": "lib/reconciliation/non-movement.ts", "changes": [["    const oneFigure = own.length === 1 || own.includes(0n);", "    const oneFigure = true;"]]},
  {"name": "structure75-stated-closing-line-no-balance-again", "file": "lib/reconciliation/non-movement.ts", "changes": [["[...sums.map((totals) => size(net(totals))), stays].includes(", "sums.map((totals) => size(net(totals))).includes("]]},
  {"name": "structure75-stated-closing-line-no-net", "file": "lib/reconciliation/non-movement.ts", "changes": [["[...sums.map((totals) => size(net(totals))), stays].includes(", "[stays].includes("]]},
  {"name": "structure75-stated-closing-line-another-balance", "file": "lib/reconciliation/non-movement.ts", "changes": [["      if (!nearest || balanceOf(nearest) !== stays) return false;", "      if (!nearest) return false;"]]},
  {"name": "structure75-stated-closing-line-newest-first", "file": "lib/reconciliation/non-movement.ts", "changes": [["    const moved = prior.length ? prior : ofLines(lines.slice(at + 1));", "    const moved = prior;"]]},
  {"name": "structure75-stated-closing-line-cash-book", "file": "lib/reconciliation/non-movement.ts", "changes": [["      : !words.length && balanceCode('closing', number);", "      : balanceCode('closing', number);"]]},
  {"name": "structure75-stated-closing-line-code-alone", "file": "lib/reconciliation/non-movement.ts", "changes": [["      : !words.length && balanceCode('closing', number);", "      : false;"]]},
  {"name": "structure75-stated-closing-line-no-code", "file": "lib/reconciliation/non-movement.ts", "changes": [["      ? balanceCode('closing', number) ||\n          openingNumber.test(number) ||\n", "      ? openingNumber.test(number) ||\n"]]},
  {"name": "structure75-stated-list-one-figure-each", "file": "lib/reconciliation/stated-balance.ts", "changes": [["named && figures.length === 1", "named"]]},
  {"name": "structure75-stated-list-right-to-left", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  const ordered = isName(cells[0]) ? cells : cells.toReversed();", "  const ordered = cells;"]]},
  {"name": "structure75-stated-list-name-without-figure", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  return list.length > 1 && said.every(({ figures }) => figures.length)", "  return list.length > 1"]]},
  {"name": "structure75-stated-list-one-name", "file": "lib/reconciliation/stated-balance.ts", "changes": [["  return list.length > 1 && said.every(", "  return said.every("]]},
  {"name": "structure75-stated-checker-list", "file": "lib/reconciliation/verification/printed.ts", "changes": [["      !numbers[at - way] &&\n", ""]]},
  {"name": "structure75-stated-another-table-unsaid", "file": "lib/reconciliation/core.ts", "changes": [["    [mapping.date, ...amounts].every(named) &&\n", "    amounts.every(named) &&\n    !row.length &&\n"]]},
  {"name": "structure75-stated-another-table-one-word", "file": "lib/reconciliation/core.ts", "changes": [["    [mapping.date, ...amounts].every(named) &&", "    [mapping.date].every(named) &&"]]},
  {"name": "structure75-stated-balance-code-as-document", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["    .filter(\n      (value) => value && !/^(?:o[bp]|opn|cb|bf|cf|[bc]\\/f)$/i.test(value),\n    );\n", "    .filter(Boolean);\n"]]},
  {"name": "structure75-stated-number-sign-between-languages", "file": "lib/reconciliation/header-labels.ts", "changes": [["([a-z](?:\\s?[.)#])?)[\\s/|", "([a-z][.)#]?)[\\s/|"]]},
  {"name": "structure75-stated-line-both-filled", "file": "lib/reconciliation/core.ts", "changes": [["[unreadableDate, bothEmpty, bothFilled].includes(message)", "[unreadableDate, bothEmpty].includes(message)"]]},
  {"name": "structure75-stated-totals-before-closing", "file": "lib/reconciliation/stated-balance.ts", "changes": [["    .replace(totalsAnd, '')\n", ""]]},
  {"name": "structure75-stated-list-supplier-before", "file": "lib/reconciliation/stated-balance.ts", "changes": [["      inside || figures.length || balanceKind(name.value) !== undefined,", "      inside || figures.length || name,"]]},
  {"name": "structure75-stated-list-item-in-the-table", "file": "lib/reconciliation/stated-balance.ts", "changes": [["      inside || figures.length ||", "      figures.length ||"]]},
  {"name": "structure75-stated-currency-of-a-line", "file": "lib/reconciliation/stated-balance.ts", "changes": [["      return currenciesOfCell(headings[column] ?? '', value).length > 0;", "      return false;"]]},
  {"name": "structure75-stated-user-as-currency", "file": "lib/reconciliation/stated-balance.ts", "changes": [["      return currenciesOfCell(headings[column] ?? '', value).length > 0;", "      return true;"]]},
  {"name": "structure75-stated-metadata-user-as-currency", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["          currenciesOfCell(headers[column] ?? '', value).length > 0,", "          !!headers[column] || !!value,"]]},
  {"name": "structure75-stated-unknown-currency-code", "file": "lib/reconciliation/currency-names.ts", "changes": [["  return namesField('currencyColumn', heading) ||\n    (!someone", "  return (!someone"]]},
  {"name": "structure75-stated-branch-as-currency", "file": "lib/reconciliation/currency-names.ts", "changes": [["    (!someoneElse.test(heading) &&\n      (", "    (("]]},
  {"name": "structure75-stated-excluded-in-another-currency", "file": "lib/reconciliation/core.ts", "changes": [["        [scope.currency.toUpperCase(), ''].includes(\n          get(row, mapping.currencyColumn).toUpperCase(),\n        ) && nonMovements.get(rn);", "        nonMovements.get(rn);"]]},
  {"name": "structure75-stated-checker-another-currency", "file": "lib/reconciliation/verification/printed.ts", "changes": [["        k === mapping.currencyColumn && text.toUpperCase() !== scope.currency,", "        k === mapping.currencyColumn && !text,"]]},
  {"name": "structure75-closing-line-moves-amount", "file": "lib/reconciliation/side-columns.ts", "changes": [["  statesDay(row) &&\n  !row.some((value) => balanceKind(value)?.kind === 'closing');", "  statesDay(row);"]]},
  {"name": "structure75-currency-before-its-label", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["        !isCurrency(next) &&\n        isCurrency(col - 1)\n", "        !text\n"]]},
  {"name": "structure75-currency-before-another-after", "file": "lib/reconciliation/statement-metadata.ts", "changes": [["        !isCurrency(next) &&\n", ""]]},
  {"name": "structure75-details-number-debit-credit", "file": "lib/reconciliation/import-selection.ts", "changes": [["(?:amount payments|debit credit)", "(?:amount payments)"]]},
  {"name": "structure75-details-number-balance-line", "file": "lib/reconciliation/import-selection.ts", "changes": [["$|\\bbalance\\b/i.test(", "$/i.test("]]},
  {"name": "structure75-details-number-dash-amount", "file": "lib/reconciliation/import-selection.ts", "changes": [["        /\\p{Nd}/u.test(row[3] + (mapping.mode === 'split' ? row[4] : '')) &&\n", ""]]},
  {"name": "structure75-stroke-between-two-numbers", "file": "lib/reconciliation/header-abbreviations.ts", "changes": [["/(?<=\\p{L}{3}) ?\\/ ?(?=\\p{L}{3})/gu", "/ ?\\/\\/ ?/gu"]]},
  {"name": "structure75-direction-beside-totals", "file": "lib/reconciliation/statement-direction.ts", "changes": [["      !texts.some(Boolean) ||\n      aside.has(rn)\n", "      !texts.some(Boolean)\n"]]},
  {"name": "structure75-direction-any-two-sides", "file": "lib/reconciliation/statement-direction.ts", "changes": [["      !texts.some(Boolean) ||\n      aside.has(rn)\n", "      !texts.some(Boolean) ||\n      texts.every((text) => /[1-9]/.test(text))\n"]]},
  {"name": "structure75-proposed-code-before-label", "file": "lib/reconciliation/scope-inference.ts", "changes": [["        const next = before ? column - 1 : column + 1;", "        const next = column + 1;"]]},
  {"name": "structure75-proposed-code-before-unknown", "file": "lib/reconciliation/scope-inference.ts", "changes": [["          !cells[column + 1]?.trim() &&\n", ""]]},
  {"name": "structure75-proposed-code-of-another-label", "file": "lib/reconciliation/scope-inference.ts", "changes": [["          label.field === 'currency' &&\n          !cells", "          !cells"]]},
  {"name": "structure75-closing-line-called-proven", "file": "lib/reconciliation/non-movement.ts", "changes": [["        [\n          undefined,\n          balanceOf(before.at(-1)!),\n          size(net(end.amounts!)),\n        ].includes(beside)", "        [beside].includes(beside)"]]},
  {"name": "structure75-contradicted-opening-kept", "file": "lib/reconciliation/opening-balance.ts", "changes": [["        metadata.openingBalance = null;\n", ""]]},
  {"name": "structure75-contradicted-opening-unsaid", "file": "lib/reconciliation/opening-balance.ts", "changes": [["        result.warnings.push(openingLeft(stated.row));\n", ""]]},
  {"name": "structure75-contradicted-opening-by-one-line", "file": "lib/reconciliation/opening-balance.ts", "changes": [["Math.abs(from) !== Math.abs(opening) && leads(order, from);", "Math.abs(from) !== Math.abs(opening);"]]},
  {"name": "structure75-contradicted-opening-by-its-side", "file": "lib/reconciliation/opening-balance.ts", "changes": [["Math.abs(from) !== Math.abs(opening) && leads(order, from);", "from !== opening && leads(order, from);"]]},
  {"name": "structure75-contradicted-opening-newest-first", "file": "lib/reconciliation/opening-balance.ts", "changes": [["        orders.some((each) => starts(each, 1) || starts(each, -1))", "        (starts(lines, 1) || starts(lines, -1))"]]},
  {"name": "structure75-closing-totals-with-a-number-asked", "file": "lib/reconciliation/non-movement.ts", "changes": [["(!!amounts && amounts.length > 1 && !amounts.includes(0n))", "false"]]},
  {"name": "structure75-closing-one-figure-with-a-number", "file": "lib/reconciliation/non-movement.ts", "changes": [["(!!amounts && amounts.length > 1 && !amounts.includes(0n))", "!!amounts"]]},
  {"name": "structure75-closing-code-with-bal-unknown", "file": "lib/reconciliation/stated-balance.ts", "changes": [["(?:[-/ .#]?(?:bal|\\d{1,8}))?$/i", "(?:[-/ .#]?(?:\\d{1,8}))?$/i"]]},
];

const args = process.argv.slice(2);
let filter = '';
let listOnly = false;
let anchorsOnly = false;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--list' && !listOnly) {
    listOnly = true;
    continue;
  }
  if (arg === '--anchors' && !anchorsOnly) {
    anchorsOnly = true;
    continue;
  }
  if (arg === '--filter' && !filter) filter = args[++i] ?? '';
  else if (arg.startsWith('--filter=') && !filter)
    filter = arg.slice('--filter='.length);
  else
    throw Error(
      'Usage: node scripts/test-mutations.mjs [--filter name-substring] [--list] [--anchors]',
    );
  if (!filter || filter.startsWith('--'))
    throw Error('Mutation filter must not be empty or another option');
}
if (new Set(mutations.map(({ name }) => name)).size !== mutations.length)
  throw Error('Mutation names must be unique');

// CI divides the complete catalogue by its original position. Filtering never
// changes shard membership, and omitting MUTATION_SHARD still runs every fault.
const shardValue = process.env.MUTATION_SHARD;
let shard;
if (shardValue !== undefined) {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(shardValue);
  if (!match) throw Error('MUTATION_SHARD must be a one-based index/count');
  const index = Number(match[1]);
  const count = Number(match[2]);
  if (
    !Number.isSafeInteger(index) ||
    !Number.isSafeInteger(count) ||
    index > count ||
    count > mutations.length
  )
    throw Error('MUTATION_SHARD requires 1 <= index <= count <= mutations');
  shard = { index, count };
}
const selectedMutations = mutations.filter(
  (mutation, index) =>
    (!shard || index % shard.count === shard.index - 1) &&
    mutation.name.includes(filter),
);
if (!selectedMutations.length)
  throw Error(
    `No mutation matches: ${filter}${shard ? ` in ${shardValue}` : ''}`,
  );
const selection = {
  total: selectedMutations.length,
  available: mutations.length,
  ...(filter ? { filter } : {}),
  ...(shard ? { shard } : {}),
};
// Every anchor must match exactly once, in the order the runner applies the
// changes. A stale anchor otherwise surfaces only when its shard reaches it.
// This reads the sources in place and writes nothing.
if (anchorsOnly) {
  const stale = [];
  for (const mutation of selectedMutations) {
    let source = await readFile(join(root, mutation.file), 'utf8');
    for (const [before, after] of mutation.changes) {
      const count =
        before instanceof RegExp
          ? [...source.matchAll(new RegExp(before.source, 'g'))].length
          : source.split(before).length - 1;
      if (count !== 1) {
        stale.push({ mutation: mutation.name, file: mutation.file, count });
        break;
      }
      source = source.replace(
        before,
        typeof after === 'function' ? after : () => after,
      );
    }
  }
  console.log(JSON.stringify({ ...selection, checked: selectedMutations.length, stale }, null, 2));
  process.exit(stale.length ? 1 : 0);
}
// Dry inspection does not run the baseline, copy files or modify a source.
if (listOnly) {
  console.log(
    JSON.stringify(
      { ...selection, mutations: selectedMutations.map(({ name }) => name) },
      null,
      2,
    ),
  );
  process.exit(0);
}

// One run of these tests took up to about 85 seconds on the slowest hosted
// machine of 0.4.70, and they are 13% heavier in 0.4.72. A run that is stopped
// is never a kill, so a longer wait cannot let a fault through.
const runLimit = 180000;
function execute(cwd, timeout = runLimit) {
  return spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--test',
      '--test-reporter=tap',
      ...(testConcurrency ? [`--test-concurrency=${testConcurrency}`] : []),
      // A wall-clock budget cannot prove that an accounting fault was caught.
      // This unchanged performance test still runs in the full unit gate.
      '--test-skip-pattern=^20k rows compare without quadratic candidate search$',
      ...tests,
    ],
    {
      cwd,
      encoding: 'utf8',
      timeout,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
}
// Resource controls affect scheduling and evidence retention only. They do not
// filter assertions, weaken accounting checks or change catalogue membership.
const concurrencyValue = process.env.MUTATION_TEST_CONCURRENCY;
const testConcurrency = concurrencyValue === undefined ? undefined : Number(concurrencyValue);
if (testConcurrency !== undefined &&
    (!Number.isSafeInteger(testConcurrency) || testConcurrency < 1 || testConcurrency > 4))
  throw Error('MUTATION_TEST_CONCURRENCY must be an integer from 1 to 4');
const output = process.env.MUTATION_OUTPUT_DIR
  ? resolve(process.env.MUTATION_OUTPUT_DIR)
  : undefined;
const reusePrivate = process.env.MUTATION_REUSE_PRIVATE_TREE === '1';
if (process.env.MUTATION_REUSE_PRIVATE_TREE !== undefined &&
    !['0', '1'].includes(process.env.MUTATION_REUSE_PRIVATE_TREE))
  throw Error('MUTATION_REUSE_PRIVATE_TREE must be 0 or 1');
if (output) {
  await mkdir(output, { recursive: true });
  // A completed or failed attempt is immutable; callers choose a new directory.
  await writeFile(join(output, 'catalogue.json'), JSON.stringify({
    ...selection,
    testConcurrency: testConcurrency ?? 'node-default',
    privateTreeMode: reusePrivate ? 'reuse-with-content-guards' : 'fresh-per-fault',
    mutations: selectedMutations.map(({ name, file }) => ({ name, file })),
  }, null, 2) + '\n', { flag: 'wx' });
}
// CI must complete the full unmodified suite before evaluating any mutation.
// Both phases are bounded; an interrupted run can never establish a kill.
const baseline = execute(root);
if (output) {
  await writeFile(join(output, 'baseline.log'), baseline.stdout + baseline.stderr);
  await writeFile(join(output, 'baseline.json'), JSON.stringify({
    status: baseline.status, signal: baseline.signal,
    ...(baseline.error ? { error: baseline.error.message } : {}),
  }, null, 2) + '\n');
}
if (!completedSuccessfully(baseline)) {
  process.stderr.write(baseline.stdout + baseline.stderr);
  throw Error(
    `Mutation gate requires a passing unmodified baseline (status=${baseline.status}, signal=${baseline.signal}, error=${baseline.error?.message ?? 'none'})`,
  );
}

const report = [];
async function copyInputs(scratch) {
  await Promise.all(['lib', 'tests', 'audit', 'package.json'].map((name) =>
    cp(join(root, name), join(scratch, name), {
      recursive: true, mode: constants.COPYFILE_FICLONE,
      // This gitignored installed runtime is a dependency link, never an audit
      // source. All actual audit inputs stay private; other links are rejected.
      filter: (source) => source !== join(root, 'audit/local-provider/node_modules'),
    }),
  ));
  await symlink(join(root, 'node_modules'), join(scratch, 'node_modules'), 'dir');
}
// F02 regression tests write five named artifacts. They are outputs, never inputs.
// Remove only these documented private outputs; reject any other leaked state.
async function cleanGeneratedOutputs(scratch) {
  const work = join(scratch, 'work');
  let stat;
  try { stat = await lstat(work); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  if (!stat.isDirectory() || (await readdir(work)).some((name) => name !== 'layered-headers'))
    throw Error('Mutation left unexpected private work output');
  const directory = join(work, 'layered-headers');
  const outputs = [];
  if ((await readdir(work)).length) {
    if (!(await lstat(directory)).isDirectory()) throw Error('Mutation output directory is not private');
    for (const name of await readdir(directory)) {
      if (!['large-reading.json', 'f02-workpaper.xlsx', 'r13-excluded-competitor.xlsx',
        'r13-fixed-workpaper.xlsx', 'r13-observation.json'].includes(name) ||
          !(await lstat(join(directory, name))).isFile())
        throw Error(`Mutation left unexpected generated output: ${name}`);
      const bytes = await readFile(join(directory, name));
      outputs.push({ path: `work/layered-headers/${name}`, bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    await rm(directory, { recursive: true });
  }
  await rmdir(work);
  return outputs;
}
// Reuse is opt-in and keeps a full PRIVATE tree. A fresh Node test process runs
// each fault. Every input file is content-hashed after restoration, so disk state
// cannot leak between faults; no shared/symlinked audit source can bypass a fault.
async function inputDigest(scratch) {
  const paths = [];
  const directories = ['lib', 'tests', 'audit'];
  const expectedTop = new Set(['lib', 'tests', 'audit', 'package.json', 'node_modules']);
  if ((await readdir(scratch)).some((name) => !expectedTop.has(name)))
    throw Error('Mutation test left unexpected private workspace state');
  async function walk(relative) {
    for (const file of await readdir(join(scratch, relative), { withFileTypes: true })) {
      const path = join(relative, file.name);
      if (file.isDirectory()) { directories.push(path); await walk(path); }
      else if (file.isFile()) paths.push(path);
      else throw Error(`Unsupported mutation input type: ${path}`);
    }
  }
  for (const directory of ['lib', 'tests', 'audit']) await walk(directory);
  paths.push('package.json');
  paths.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  directories.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  if (paths.some((path) => /[\r\n"]/.test(path)))
    throw Error('Unsupported mutation input path');
  const hashes = spawnSync('git', ['hash-object', '--stdin-paths'], {
    cwd: scratch, encoding: 'utf8', input: paths.join('\n') + '\n',
    timeout: 120000, maxBuffer: 16 * 1024 * 1024,
  });
  if (!completedSuccessfully(hashes)) throw Error(`Mutation input hashing failed: ${hashes.stderr}`);
  return {
    files: paths.length,
    directories: directories.length,
    sha256: createHash('sha256').update(directories.join('\n')).update('\0')
      .update(paths.join('\n')).update('\0').update(hashes.stdout).digest('hex'),
  };
}
const reusable = reusePrivate ? await createPrivateTree(true) : undefined;
let expectedInputs;
try {
if (reusable) {
  await copyInputs(reusable);
  expectedInputs = await inputDigest(reusable);
  if (output) await writeFile(join(output, 'private-inputs.json'), JSON.stringify(expectedInputs, null, 2) + '\n');
}
for (const mutation of selectedMutations) {
  const scratch = reusable ?? await createPrivateTree();
  let originalSource;
  let faultError;
  let restorationError;
  let faultFailed = false;
  let restorationFailed = false;
  try {
    if (!reusable) await copyInputs(scratch);
    const file = join(scratch, mutation.file);
    let source = await readFile(file, 'utf8');
    originalSource = source;
    for (const [before, after] of mutation.changes) {
      // Some accounting statements span multiple lines after formatting. Match
      // their syntax with a bounded regex while retaining exact uniqueness.
      const count =
        before instanceof RegExp
          ? [...source.matchAll(new RegExp(before.source, 'g'))].length
          : source.split(before).length - 1;
      if (count !== 1) {
        if (output) {
          await writeFile(join(output, `${mutation.name}.source`), source);
          await writeFile(join(output, `${mutation.name}.invalid.json`), JSON.stringify({
            mutation: mutation.name, detected: false, phase: 'anchor', count,
          }, null, 2) + '\n');
        }
        throw Error(`Stale or non-unique mutation anchor: ${mutation.name}`);
      }
      // Text is inserted literally: "$`" or "$'" in a mutant's text must not
      // act as a replacement pattern. A mutant that keeps the matched text
      // says so with a function of the match.
      source = source.replace(
        before,
        typeof after === 'function' ? after : () => after,
      );
    }
    await writeFile(file, source);
    if (output) await writeFile(join(output, `${mutation.name}.source`), source);
    // A parser error is an invalid mutant, not evidence that an accounting
    // assertion detected the intended fault. Check syntax before the test run.
    const syntax = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--check', file],
      {
        cwd: scratch,
        encoding: 'utf8',
        timeout: 10000,
      },
    );
    if (output) {
      await writeFile(join(output, `${mutation.name}.syntax.log`), syntax.stdout + syntax.stderr);
      await writeFile(join(output, `${mutation.name}.syntax.json`), JSON.stringify({
        status: syntax.status, signal: syntax.signal,
        ...(syntax.error ? { error: syntax.error.message } : {}),
      }, null, 2) + '\n');
    }
    if (!completedSuccessfully(syntax)) {
      if (output) await writeFile(join(output, `${mutation.name}.invalid.json`), JSON.stringify({
        mutation: mutation.name, detected: false, phase: 'syntax', status: syntax.status,
      }, null, 2) + '\n');
      throw Error(
        `Invalid mutation syntax: ${mutation.name}\n${syntax.stdout}${syntax.stderr}`,
      );
    }
    const result = execute(scratch);
    const assertionFailure = isAssertionKill(result);
    const record = { mutation: mutation.name, detected: assertionFailure,
      status: result.status, signal: result.signal,
      ...(result.error ? { error: result.error.message } : {}),
    };
    report.push(record);
    if (output) {
      await writeFile(join(output, `${mutation.name}.log`), result.stdout + result.stderr);
      await writeFile(join(output, `${mutation.name}.source`), source);
      await writeFile(join(output, 'results.json'), JSON.stringify({
        baselinePassed: true, ...selection, mutations: report,
      }, null, 2) + '\n');
    }
    if (!assertionFailure) {
      console.error(JSON.stringify({
        mutation: mutation.name, status: result.status, signal: result.signal,
        errorCode: result.error?.code ?? null,
      }));
      process.stderr.write(result.stdout + result.stderr);
      throw Error(
        `Fault survived or failed without an assertion: ${mutation.name}`,
      );
    }
    console.log(`Detected deliberate fault: ${mutation.name}`);
  } catch (error) {
    faultFailed = true;
    faultError = error;
  } finally {
    try {
    if (reusable) {
      if (originalSource !== undefined) await writeFile(join(scratch, mutation.file), originalSource);
      const outputs = await cleanGeneratedOutputs(scratch);
      if (output) await writeFile(join(output, `${mutation.name}.outputs.json`), JSON.stringify(outputs, null, 2) + '\n');
      const restored = await inputDigest(scratch);
      if (restored.sha256 !== expectedInputs.sha256 || restored.files !== expectedInputs.files) {
        restorationFailed = true;
        restorationError = Error(`Mutation changed private input state: ${mutation.name}`);
      } else if (output) await writeFile(join(output, `${mutation.name}.restored.json`), JSON.stringify(restored, null, 2) + '\n');
    } else await removePrivateTree(scratch);
    } catch (error) {
      restorationFailed = true;
      restorationError = error;
    }
  }
  if (faultFailed && restorationFailed) throw new AggregateError([faultError, restorationError], 'Mutation and private input restoration both failed');
  if (faultFailed) throw faultError;
  if (restorationFailed) throw restorationError;
}
} finally {
  if (reusable) await removePrivateTree(reusable);
}
console.log(
  JSON.stringify(
    {
      baselinePassed: true,
      detected: report.length,
      ...selection,
      mutations: report,
    },
    null,
    2,
  ),
);
