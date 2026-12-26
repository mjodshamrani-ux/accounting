import { arabic, button, el, isolate, text } from './i18n.js';

// The text the owner approved on 24 December 2026, and the line on the kind of
// result (0.4.74) the owner approved on 27 December 2026. It states only what the
// code and the hosting settings do. Change it together with them, never after them.
const setting = name => document.querySelector('meta[name="qci-' + name + '"]')?.content;
const unset = ['يُحدد قبل فتح البلاغات', 'Set before reports open'];
const title = ['الخصوصية في تراصف', 'Privacy in Tarasuf'];
const updated = ['آخر تحديث: 27 ديسمبر 2026', 'Last updated: 27 December 2026'];

const included = [
  ['نوع المشكلة الذي تختاره.', 'The type of issue you choose.'],
  ['نوع النتيجة التي اعترضت عليها، مثل «مطابقة آلية» أو «بلا مقابل»، إذا بدأت البلاغ من نتيجة اعترضت عليها. لا يتضمن رقم المستند أو مبلغه أو صفه.', 'The kind of result you objected to, such as “Automatic match” or “No counterpart”, if you start the report from a result you objected to. It does not include the document’s number, amount or row.'],
  ['المجال، مثل البنك أو الموردين، والعملية والمرحلة ونوع التسوية.', 'The workspace, such as bank or suppliers, with the operation, stage and reconciliation type.'],
  ['إصدار التطبيق والمحرك.', 'The app and engine versions.'],
  ['الحالة ورمز الخطأ من قائمة ثابتة.', 'The status and an error code from a fixed list.'],
  ['نوع الملف، ونطاق تقريبي لحجمه وعدد صفوفه ومدة المعالجة، إن توفرت.', 'The file type, and approximate ranges for its size, row count and processing time, when available.'],
  ['هل كانت البيانات مثالًا من تراصف أم لا.', 'Whether the data was a Tarasuf example.'],
];
const deletion = [
  ['يُحذف البلاغ بعد 90 يومًا من إرساله، أو بعد 30 يومًا من أول إغلاق للمشكلة، أيهما أسبق.', 'A report is deleted 90 days after you send it, or 30 days after the issue is first closed, whichever comes first.'],
  ['يمكنك حذفه قبل ذلك برمز المتابعة ورمز الأمان اللذين يظهران بعد الإرسال.', 'You can delete it earlier with the tracking code and security code shown after sending.'],
  ['قد يبقى البلاغ المحذوف في نسخ الاستعادة لدى Cloudflare حتى 30 يومًا إضافية، ثم يزول منها.', 'A deleted report may remain in Cloudflare’s recovery copies for up to 30 more days, and is then gone from them.'],
  ['يبقى بعد الحذف رمز عشوائي مؤقت يسجل تنفيذ الحذف، بلا محتوى من البلاغ، ويزول خلال 90 يومًا من إرسال البلاغ.', 'After deletion a temporary random code remains to record the deletion, with nothing from the report. It is gone within 90 days of sending the report.'],
];
const sections = [
  [['ملفاتك تبقى على جهازك', 'Your files stay on your device'],
    ['يقرأ تراصف ملفاتك ويقارنها داخل متصفحك. لا تُرفع ملفاتك ولا نتائجها إلى خوادمنا، ولا تحتاج إلى حساب.', 'Tarasuf reads and compares your files inside your browser. Neither your files nor their results are uploaded to our servers, and you do not need an account.'],
    ['يحفظ متصفحك لغة الواجهة، وقوالب الأعمدة التي تختار حفظها. قد يتضمن قالب دفتر النقدية عناوين أعمدته والاسم الذي تكتبه له، ويبقى في متصفحك.', 'Your browser keeps the interface language and the column templates you choose to save. A cashbook template may include its column headings and the name you give it, and it stays in your browser.'],
    ['الجلسات وملفات Excel التي تحفظها تنزل على جهازك أنت.', 'Sessions and Excel files you save are downloaded to your own device.'],
    ['لا يجمع تراصف حاليًا إحصاءات عن استخدامك.', 'Tarasuf does not currently collect statistics about your use.']],
  [['البلاغ اختياري', 'Reporting is optional'],
    ['لا يُرسل أي بلاغ تلقائيًا. تراجع محتواه كاملًا، ثم توافق وترسله بنفسك. عدم الإرسال لا يغيّر شيئًا في استخدامك لتراصف.', 'No report is sent automatically. You review all of it, then agree and send it yourself. Not sending one changes nothing in how you use Tarasuf.'],
    ['يتضمن البلاغ:', 'A report includes:'], included,
    ['لا يتضمن البلاغ الملفات وأسماءها، أو أسماء الموردين والعملاء، أو المبالغ والأرصدة، أو أرقام الفواتير والحسابات، أو محتوى الخلايا وعناوين الأعمدة، أو صور الشاشة.', 'A report does not include files or their names, supplier or customer names, amounts or balances, invoice or account numbers, cell contents or column headings, or screenshots.']],
  [['لماذا نستخدمه ومن يراه', 'Why we use it and who sees it'],
    ['نستخدم البلاغ لمراجعة المشكلة وإصلاحها فقط. يطّلع عليه مؤسس تراصف من لوحة محمية بتسجيل دخول وخطوة تحقق ثانية. لا نبيعه ولا نستخدمه للإعلانات.', 'We use a report only to investigate and fix the issue. Tarasuf’s founder sees it in a dashboard protected by sign-in and a second verification step. We do not sell it or use it for advertising.']],
  [['أين يُحفظ', 'Where it is kept'],
    ['تستضيف Cloudflare صفحة البلاغات وتخزنها نيابة عنا. قد يكون التخزين أو المعالجة خارج المملكة العربية السعودية.', 'Cloudflare hosts the reports page and stores reports on our behalf. Storage or processing may take place outside Saudi Arabia.'],
    ['لا نسجل عنوان الإنترنت (IP) الخاص بك مع البلاغ. تعالجه الشركات التي تستضيف الموقع وصفحة البلاغات لتوصيل الصفحات وحمايتها، كأي موقع. لذلك لا نعدك بأن البلاغ مجهول المصدر تمامًا.', 'We do not record your IP address with the report. The companies that host the site and the reports page process it to deliver and protect the pages, as with any website. We therefore do not promise that a report is fully anonymous.']],
  [['متى يُحذف', 'When it is deleted'], deletion,
    ['احفظ رمز المتابعة ورمز الأمان. إذا فقدتهما فقد لا نستطيع تمييز بلاغك لحذفه بطلب منك، ويُحذف تلقائيًا في موعده.', 'Keep both codes. If you lose them, we may be unable to identify your report to delete it at your request, and it is deleted automatically when due.']],
  [['حقوقك والتواصل', 'Your rights and contact'],
    ['لك أن تطلب معرفة بياناتك أو الحصول عليها أو تصحيحها أو حذفها، وأن تسحب موافقتك.', 'You may ask to know about, obtain, correct or delete your data, and you may withdraw your consent.'],
    'contact',
    ['إذا لم تُحل شكواك، يمكنك التقدم بها إلى الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).', 'If your complaint is not resolved, you may take it to the Saudi Data and Artificial Intelligence Authority (SDAIA).']],
  [['التغييرات', 'Changes'],
    ['إذا تغيّر ما نجمعه أو سبب جمعه، نحدّث هذه الصفحة وتاريخها، ونطلب موافقتك من جديد حيث تلزم.', 'If what we collect or why we collect it changes, we update this page and its date, and ask for your consent again where required.']],
];
const pick = pair => pair[arabic() ? 0 : 1];

function contact() {
  const address = setting('contact');
  return el('dl', { class: 'facts' }, ...[
    [['للتواصل', 'Contact'], address && el('a', { href: 'mailto:' + address, dir: 'ltr' }, address)],
    [['الجهة المسؤولة عن البيانات', 'Responsible for the data'], setting(arabic() ? 'controller' : 'controller-en')],
  ].map(([label, value]) => el('div', {}, el('dt', {}, pick(label)),
    el('dd', {}, value ? isolate(value) : pick(unset)))));
}

function block(item) {
  if (item === 'contact') return contact();
  if (Array.isArray(item[0])) return el('ul', {}, ...item.map(pair => el('li', {}, pick(pair))));
  return text(pick(item));
}

// A dialog keeps the pasted report, the review and the receipt exactly as they
// were, so that reading the terms never costs a sender their codes.
export function privacy() {
  const dialog = el('dialog', { id: 'privacy', 'aria-labelledby': 'privacyTitle' },
    el('div', { class: 'titleRow' }, el('h2', { id: 'privacyTitle' }, pick(title)),
      button(pick(['إغلاق', 'Close']), () => dialog.close())),
    el('small', {}, pick(updated)),
    ...sections.map(([heading, ...items]) => el('section', {}, el('h3', {}, pick(heading)), ...items.map(block))));
  const open = button(pick(['الخصوصية', 'Privacy']), () => dialog.showModal());
  open.id = 'openPrivacy';
  return [open, dialog];
}
