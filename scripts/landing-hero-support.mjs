// R1, the landing refinement: what the first screen must say and how it must
// sit, read from the page as the reader sees it. Shared by the CI entry proof
// (scripts/reconciliation-entry-browser.mjs) and the wider R1 proof
// (scripts/landing-hero-browser.mjs).
//
// The Arabic words are the product owner's, held here exactly as approved;
// they are not to be paraphrased to make a check pass. The English words are
// their equivalents, reviewed with them.
import assert from 'node:assert/strict';

export const approved = {
  ar: {
    line1: 'تسوياتك',
    line2: 'في مكان واحد',
    description: 'قارن سجلاتك المحاسبية وراجع الفروق ومصادرها.',
    cta: 'اختر نوع التسوية',
    privacy: 'نعالج الملفات على جهازك، دون الحاجة إلى حساب.',
    how: 'كيف يعمل تراصف؟',
    stageTitle: 'أمثلة على تحديات التسوية',
    stageMark: 'بيانات افتراضية للتوضيح',
    details: 'تفاصيل المثال',
    // R1 closure: the header action, the section heading, the scene's
    // description and the example buttons' group name.
    navStart: 'اختر نوع التسوية',
    howSection: 'كيف يعمل تراصف؟',
    illustration: 'مشهد توضيحي للتسوية',
    group: 'أمثلة على تحديات التسوية',
  },
  en: {
    line1: 'Your reconciliations',
    line2: 'in one place',
    description:
      'Compare your accounting records and review the differences and their sources.',
    cta: 'Choose a reconciliation type',
    privacy: 'We process files on your device, with no account needed.',
    how: 'How Tarasuf works',
    stageTitle: 'Examples of reconciliation challenges',
    stageMark: 'Illustrative sample data',
    details: 'Example details',
    // The header's narrower room on phones: the hero action's words with
    // "reconciliation" left to the hero, which shows it in full.
    navStart: 'Choose a type',
    howSection: 'How Tarasuf works',
    illustration: 'Reconciliation illustration',
    group: 'Examples of reconciliation challenges',
  },
};

// Words the refinement retired from the header and the hero: the old headline
// (D2: not relocated), the eyebrow, subtitle and bottom line it replaced, and
// the old labels. The how-it-works section below keeps its own label.
export const retired = {
  ar: [
    'بين السجلات',
    'نجد الوضوح',
    'تسويات محاسبية محلية',
    'تسوياتك في مكان واحد',
    'أضف ملفاتك وقارن السجلات',
    'المعالجة على جهازك ولا تحتاج إلى حساب',
    'من البيانات إلى الوضوح',
    'صممت لتسهيل عمل المحاسب',
    'كيف تعمل',
    'ثلاثة عوائق من تسوية الموردين',
    'سجلات اصطناعية',
    'عوائق تسوية الموردين',
    'رسم توضيحي',
  ],
  en: [
    'Between the records',
    'we find clarity',
    'Local accounting reconciliation',
    'Your reconciliations in one place',
    'Processing happens on your device',
    'Three obstacles in supplier reconciliation',
    'Synthetic records',
  ],
};

export const SECONDARY_TEXT = 'rgb(99, 112, 136)'; // --text-secondary, #637088
export const PHONE_MAX = 750; // the hero centres at and below this width
export const SPLIT_MIN = 751; // and stands beside the scene above it
export const DESKTOP_MIN = 1001; // where the words are centred on the papers
export const MIN_TEXT = 13;
export const MIN_CTA_TEXT = 15;
export const MIN_TARGET = 44;

/** Everything the R1 contract reads, measured in the page as drawn. */
export function readHero(page) {
  return page.evaluate(() => {
    const q = (s, root = document) => root.querySelector(s);
    const hero = q('.landing-intro');
    // Drawn and seen. A closed <details> keeps its content's boxes in
    // Chromium, so checkVisibility() decides whether it is rendered.
    const shown = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return (
        el.checkVisibility({ visibilityProperty: true }) &&
        r.width > 0 &&
        r.height > 0 &&
        s.visibility === 'visible' &&
        !el.closest('[aria-hidden="true"]') &&
        !el.closest('.sr-only')
      );
    };
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
      };
    };
    const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim() ?? null;
    // A word is broken when one word of a text node draws in two boxes.
    const brokenWords = (root) => {
      const broken = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.textContent;
        const re = /\S+/g;
        let m;
        while ((m = re.exec(value))) {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const tops = new Set(
            [...range.getClientRects()]
              .filter((r) => r.width > 0)
              .map((r) => Math.round(r.top)),
          );
          if (tops.size > 1) broken.push(m[0]);
        }
      }
      return broken;
    };
    const lines = [...hero.querySelectorAll('.hero-title .display-heading')];
    const supplier = q('[data-stage-sources="supplier"]', hero);
    const details = q('.document-scene__act-details', hero);
    const own = [];
    for (const el of hero.querySelectorAll('*')) {
      if (
        !shown(el) ||
        el.closest('svg') ||
        el.closest('.document-scene__stage')
      )
        continue;
      const words = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim())
        .join(' ')
        .trim();
      if (words)
        own.push({
          text: words.slice(0, 60),
          size: parseFloat(getComputedStyle(el).fontSize),
        });
    }
    const targets = [...hero.querySelectorAll('a, button, summary')]
      .filter(shown)
      .map((el) => ({
        text: text(el)?.slice(0, 40),
        ...box(el),
        outlineOnFocus: null,
      }));
    const header = q('.topbar');
    const nav = [...document.querySelectorAll('.site-nav a')];
    const cta = q('.hero-actions .primary-link', hero);
    const quiet = q('.hero-actions .quiet-link', hero);
    const lineFace = lines.map((l) =>
      getComputedStyle(l)
        .fontFamily.split(',')[0]
        .replaceAll(/["']/g, '')
        .trim(),
    );
    return {
      vw: document.documentElement.clientWidth,
      vh: innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      lang: document.documentElement.lang,
      headerBottom: header.getBoundingClientRect().bottom,
      lines: lines.map((l) => ({
        text: text(l),
        ...box(l),
        rows: Math.round(
          l.getBoundingClientRect().height /
            parseFloat(getComputedStyle(l).lineHeight),
        ),
        gradient: getComputedStyle(l).backgroundImage.includes('gradient'),
      })),
      lineFace,
      facesLoaded: [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replaceAll(/["']/g, '')),
      titleAlign: getComputedStyle(q('.hero-title', hero)).textAlign,
      titleBroken: brokenWords(q('.hero-title', hero)),
      descriptionBroken: brokenWords(q('.hero-description', hero)),
      description: {
        text: text(q('.hero-description', hero)),
        ...box(q('.hero-description', hero)),
        size: parseFloat(
          getComputedStyle(q('.hero-description', hero)).fontSize,
        ),
        color: getComputedStyle(q('.hero-description', hero)).color,
        align: getComputedStyle(q('.hero-description', hero)).textAlign,
      },
      cta: {
        text: text(cta),
        href: cta.getAttribute('href'),
        ...box(cta),
        size: parseFloat(getComputedStyle(cta).fontSize),
      },
      quiet: quiet && {
        text: text(quiet),
        href: quiet.getAttribute('href'),
        ...box(quiet),
        size: parseFloat(getComputedStyle(quiet).fontSize),
      },
      privacy: {
        text: text(q('.hero-privacy', hero)),
        ...box(q('.hero-privacy', hero)),
        size: parseFloat(getComputedStyle(q('.hero-privacy', hero)).fontSize),
        color: getComputedStyle(q('.hero-privacy', hero)).color,
      },
      privacyText: text(q('.hero-privacy', hero)),
      copy: box(q('.hero-copy', hero)),
      stage: box(q('.document-scene__stage', hero)),
      eyebrows: hero.querySelectorAll('.hero-eyebrow').length,
      bottomlines: hero.querySelectorAll('.hero-bottomline').length,
      navHow: text(nav.find((a) => a.getAttribute('href') === '#how-it-works')),
      navStartShown: shown(q('.nav-start')),
      // The header's brand and actions inside its padding, measured as the
      // domain navigation check measures them; anything more than 1 px over.
      headerOver: (() => {
        const b = header.getBoundingClientRect();
        const s = getComputedStyle(header);
        const left = b.left + parseFloat(s.paddingLeft);
        const right = b.right - parseFloat(s.paddingRight);
        return [
          ...header.querySelectorAll(
            ':scope > .brand, :scope > .topbar-actions',
          ),
        ]
          .filter(shown)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              group: el.className,
              over:
                Math.round(Math.max(left - r.left, r.right - right) * 10) / 10,
            };
          })
          .filter((g) => g.over > 1);
      })(),
      // Header items whose own words break onto a second line.
      headerWrapped: [
        ...document.querySelectorAll(
          '.site-nav a, .language-switch button, .local-pill, .nav-start',
        ),
      ]
        .filter(shown)
        .filter((el) =>
          [...el.querySelectorAll('*'), el].some((node) =>
            [...node.childNodes]
              .filter((n) => n.nodeType === 3 && n.textContent.trim())
              .some((n) => {
                const range = document.createRange();
                range.selectNodeContents(n);
                return (
                  new Set(
                    [...range.getClientRects()]
                      .filter((r) => r.width > 0)
                      .map((r) => Math.round(r.top)),
                  ).size > 1
                );
              }),
          ),
        )
        .map((el) => text(el)),
      inSession: !!q('.in-session'),
      stageTitle: text(q('.document-scene__type', supplier)),
      stageMark: text(q('.document-scene__acts-mark', supplier)),
      details: details && {
        summary: text(q(':scope > summary', details)),
        open: details.open,
        lineShown: shown(
          q('.document-scene__act-line[data-current="true"]', details),
        ),
      },
      heroText: `${text(header)} ${text(hero)}`,
      navStartText: text(q('.nav-start')),
      howSection: text(q('#how-it-works .tarasuf-section-kicker')),
      illustration: text(q('.document-scene__caption-text', hero)),
      figureName: (() => {
        const figure = q('.document-scene', hero);
        const id = figure?.getAttribute('aria-labelledby');
        return id ? text(document.getElementById(id)) : null;
      })(),
      group: text(q('.document-scene__act-buttons > legend', supplier)),
      actNames: [
        ...supplier.querySelectorAll('.document-scene__act-button'),
      ].map((b) => b.getAttribute('aria-label') ?? text(b)),
      // Every place the header's section links lead, and whether a visible,
      // focusable link still leads there from anywhere on the page.
      destinations: ['#how-it-works', '#privacy'].map((href) => ({
        href,
        inHeader: [
          ...document.querySelectorAll(`.site-nav a[href="${href}"]`),
        ].some(shown),
        elsewhere: [...document.querySelectorAll(`a[href="${href}"]`)]
          .filter((a) => !a.closest('.topbar'))
          .some(
            (a) =>
              a.checkVisibility({ visibilityProperty: true }) &&
              a.tabIndex >= 0,
          ),
      })),
      ownText: own,
      targets,
      visibleH1: [...document.querySelectorAll('h1')].filter(shown).length,
    };
  });
}

/** The R1 contract for one language at one viewport, on the first page. */
export function assertHero(hero, language, where) {
  const words = approved[language];
  const at = `${where} ${language} ${hero.vw}x${hero.vh}`;
  // The owner's words, exactly, and nothing retired.
  assert.deepEqual(
    hero.lines.map((l) => l.text),
    [words.line1, words.line2],
    `${at}: the headline is the approved two lines`,
  );
  assert.equal(hero.description.text, words.description, `${at}: description`);
  assert.equal(hero.cta.text, words.cta, `${at}: primary action`);
  assert.equal(hero.cta.href, '#reconciliation-types', `${at}: action target`);
  assert.equal(hero.privacy.text, words.privacy, `${at}: privacy reassurance`);
  if (hero.quiet) {
    assert.equal(hero.quiet.text, words.how, `${at}: how-it-works link`);
    assert.equal(hero.quiet.href, '#how-it-works', `${at}: its target`);
  }
  if (hero.navHow !== null)
    assert.equal(hero.navHow, words.how, `${at}: how-it-works navigation`);
  assert.equal(hero.stageTitle, words.stageTitle, `${at}: example heading`);
  assert.equal(hero.stageMark, words.stageMark, `${at}: example data label`);
  assert.equal(hero.details?.summary, words.details, `${at}: example details`);
  assert.equal(hero.navStartText, words.navStart, `${at}: header action words`);
  assert.equal(
    hero.howSection,
    words.howSection,
    `${at}: how-it-works section`,
  );
  assert.equal(
    hero.illustration,
    words.illustration,
    `${at}: scene description`,
  );
  assert.equal(hero.figureName, words.illustration, `${at}: the scene's name`);
  assert.equal(hero.group, words.group, `${at}: the example buttons' group`);
  assert.equal(hero.actNames.length, 3, `${at}: three example buttons`);
  assert.equal(
    new Set(hero.actNames.filter(Boolean)).size,
    3,
    `${at}: each example button has its own name`,
  );
  // No section the header leads to is lost when its links give way.
  for (const d of hero.destinations)
    assert.ok(
      d.inHeader || d.elsewhere,
      `${at}: ${d.href} stays reachable (header ${d.inHeader}, elsewhere ${d.elsewhere})`,
    );
  for (const old of retired[language])
    assert.ok(!hero.heroText.includes(old), `${at}: «${old}» is retired`);
  assert.equal(hero.eyebrows, 0, `${at}: no eyebrow above the headline`);
  assert.equal(hero.bottomlines, 0, `${at}: no bottom line under the hero`);
  assert.equal(hero.visibleH1, 1, `${at}: one visible h1`);
  assert.deepEqual(
    hero.headerWrapped,
    [],
    `${at}: every header item on one line`,
  );
  assert.deepEqual(
    hero.headerOver,
    [],
    `${at}: the header's brand and actions stay inside its padding`,
  );
  // The display faces as the identity names them, loaded, and the gradient
  // on the second line only.
  const face =
    language === 'ar' ? 'Thmanyah Serif Display' : 'DM Serif Display';
  assert.deepEqual(hero.lineFace, [face, face], `${at}: headline face`);
  assert.ok(hero.facesLoaded.includes(face), `${at}: ${face} is loaded`);
  assert.deepEqual(
    hero.lines.map((l) => l.gradient),
    [false, true],
    `${at}: the brand gradient on «${words.line2}» only`,
  );
  // Readable, unbroken words, no sideways page.
  assert.ok(hero.scrollWidth <= hero.vw, `${at}: no horizontal overflow`);
  assert.deepEqual(hero.titleBroken, [], `${at}: no headline word broken`);
  assert.deepEqual(
    hero.descriptionBroken,
    [],
    `${at}: no description word broken`,
  );
  if (language === 'ar')
    assert.deepEqual(
      hero.lines.map((l) => l.rows),
      [1, 1],
      `${at}: the Arabic headline is two lines`,
    );
  const small = hero.ownText.filter((t) => t.size < MIN_TEXT);
  assert.deepEqual(small, [], `${at}: hero text is ${MIN_TEXT}px or more`);
  assert.ok(
    hero.cta.size >= MIN_CTA_TEXT,
    `${at}: action text ${hero.cta.size}px`,
  );
  assert.equal(
    hero.description.color,
    SECONDARY_TEXT,
    `${at}: description colour`,
  );
  assert.equal(hero.privacy.color, SECONDARY_TEXT, `${at}: privacy colour`);
  // The action whole in the first screen, below the header.
  assert.ok(
    hero.cta.top >= hero.headerBottom && hero.cta.bottom <= hero.vh,
    `${at}: the primary action shows whole in the first screen (${Math.round(hero.cta.top)}–${Math.round(hero.cta.bottom)} of ${hero.vh})`,
  );
  // Targets a finger and a pointer can take, apart from one another.
  for (const t of hero.targets)
    assert.ok(
      t.height >= MIN_TARGET && t.width >= MIN_TARGET,
      `${at}: «${t.text}» is ${Math.round(t.width)}x${Math.round(t.height)}`,
    );
  if (hero.quiet) {
    const apart =
      hero.quiet.top >= hero.cta.bottom ||
      hero.quiet.bottom <= hero.cta.top ||
      hero.quiet.left >= hero.cta.right ||
      hero.quiet.right <= hero.cta.left;
    assert.ok(apart, `${at}: the two links do not overlap`);
  }
  if (hero.vw <= PHONE_MAX) {
    // Phones: one centred column, the scene under the words.
    for (const [name, b] of [
      ['line 1', hero.lines[0]],
      ['line 2', hero.lines[1]],
      ['description', hero.description],
      ['action', hero.cta],
      ['privacy', hero.privacy],
    ])
      assert.ok(
        Math.abs(b.cx - hero.vw / 2) <= 2,
        `${at}: ${name} is centred (${Math.round(b.cx)} of ${hero.vw / 2})`,
      );
    assert.equal(hero.titleAlign, 'center', `${at}: headline centred`);
    assert.equal(hero.description.align, 'center', `${at}: text centred`);
    assert.ok(hero.stage.top >= hero.privacy.bottom, `${at}: scene below`);
  } else {
    // Wider: the words beside the scene. From 1001 px the words are centred
    // on the papers; on a tablet they are taller than the papers, so they
    // start with them instead.
    const beside =
      hero.copy.left >= hero.stage.right || hero.copy.right <= hero.stage.left;
    assert.ok(beside, `${at}: words and scene stand side by side`);
    if (hero.vw >= DESKTOP_MIN)
      assert.ok(
        Math.abs(hero.copy.cy - hero.stage.cy) <= 32,
        `${at}: the words are centred on the papers (${Math.round(hero.copy.cy - hero.stage.cy)} px)`,
      );
    else
      assert.ok(
        Math.abs(hero.copy.top - hero.stage.top) <= 48,
        `${at}: the words start with the papers (${Math.round(hero.copy.top - hero.stage.top)} px)`,
      );
  }
}

/** D5: once a workspace is open the header has no start action. */
export function assertSessionHeader(hero, where) {
  assert.equal(hero.inSession, true, `${where}: a workspace is open`);
  assert.equal(hero.navStartShown, false, `${where}: no header start action`);
}
export function assertLandingHeader(hero, where) {
  assert.equal(hero.inSession, false, `${where}: the first page`);
  assert.equal(hero.navStartShown, true, `${where}: header start action shows`);
}
