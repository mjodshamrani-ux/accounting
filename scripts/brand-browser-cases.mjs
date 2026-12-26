import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const workflowHeadings = {
  confirm: 'راجع البيانات قبل المقارنة',
  review: 'راجع الفروق بين السجلين',
  export: 'ورقة العمل جاهزة للمراجعة',
};

const displayFontFamilies = [
  'Thmanyah Serif Display',
  'Noto Sans Arabic',
  'serif',
];
const displayFontStack = '"Thmanyah Serif Display", "Noto Sans Arabic", serif';
const latinDisplayFontFamilies = ['DM Serif Display', 'Georgia', 'serif'];
const displayFontSha256 =
  'd36da84ee5423145415425bdd9c10dc27f57a66afec031bd7b78e662572846ce';
// The Latin display face of English headings (UX-8), as its package
// publishes it; see public/fonts/DMSerifDisplay-PROVENANCE.txt.
const latinDisplayFontFile = 'dm-serif-display-latin-400-normal.woff2';
const latinDisplayFontSha256 =
  'fdf61e20fd2c0108e0ea28da4daca0035205b4b7fc031a3974b865b704de160a';
const fontFamilies = (value) =>
  value.split(',').map((family) => family.trim().replace(/^["']|["']$/g, ''));
const narrowWorkflowType = new WeakMap();
const layoutWidths = [320, 390, 768, 820, 1024, 1280];

async function verifyLocalDisplayDistribution(page) {
  for (const directory of ['../public/fonts/', '../dist/fonts/'])
    assert.equal(
      createHash('sha256')
        .update(
          await readFile(
            new URL(`${directory}${latinDisplayFontFile}`, import.meta.url),
          ),
        )
        .digest('hex'),
      latinDisplayFontSha256,
      `${directory}: the Latin display font bytes are the published ones`,
    );
  for (const directory of ['../public/fonts/', '../dist/fonts/'])
    assert.equal(
      createHash('sha256')
        .update(
          await readFile(
            new URL(
              `${directory}thmanyah-serif-display-bold.woff2`,
              import.meta.url,
            ),
          ),
        )
        .digest('hex'),
      displayFontSha256,
      `${directory}: the authentic restored font bytes are unchanged`,
    );
  const assets = await page.evaluate(async () => {
    await document.fonts.ready;
    const rules = [...document.styleSheets].flatMap((sheet) => [
      ...sheet.cssRules,
    ]);
    return {
      displayRules: rules
        .filter(
          (rule) =>
            rule instanceof CSSFontFaceRule &&
            /Thmanyah Serif Display/i.test(rule.style.fontFamily),
        )
        .map((rule) => ({
          src: rule.style.src,
          weight: rule.style.fontWeight,
        })),
      latinRules: rules
        .filter(
          (rule) =>
            rule instanceof CSSFontFaceRule &&
            /DM Serif Display/i.test(rule.style.fontFamily),
        )
        .map((rule) => ({
          src: rule.style.src,
          weight: rule.style.fontWeight,
          style: rule.style.fontStyle,
        })),
      loadedDisplayFaces: [...document.fonts]
        .filter((face) => /Thmanyah Serif Display/i.test(face.family))
        .map((face) => ({ status: face.status, weight: face.weight })),
      displayRequests: performance
        .getEntriesByType('resource')
        .filter((entry) =>
          new URL(entry.name).pathname.endsWith(
            '/fonts/thmanyah-serif-display-bold.woff2',
          ),
        )
        .map((entry) => ({
          origin: new URL(entry.name).origin,
          transferSize: entry.decodedBodySize,
        })),
      externalFontRequests: performance
        .getEntriesByType('resource')
        .filter(
          (entry) =>
            /\.(?:woff2?|ttf|otf)(?:\?|$)/i.test(entry.name) &&
            new URL(entry.name).origin !== location.origin,
        )
        .map((entry) => entry.name),
      outlinedPreloads: document.querySelectorAll(
        'link[rel="preload"][as="image"][href*="/brand/type/"]',
      ).length,
      origin: location.origin,
    };
  });
  assert.equal(
    assets.displayRules.length,
    1,
    'one authentic bold display face is declared',
  );
  assert.match(
    assets.displayRules[0].src,
    /\/fonts\/thmanyah-serif-display-bold\.woff2/,
  );
  assert.equal(assets.displayRules[0].weight, '700');
  assert.equal(
    assets.latinRules.length,
    1,
    'one Latin display face is declared, at its one weight',
  );
  assert.match(
    assets.latinRules[0].src,
    /^url\("?(?:\.\.)?\/fonts\/dm-serif-display-latin-400-normal\.woff2"?\) format\("woff2"\)$/,
  );
  assert.equal(assets.latinRules[0].weight, '400');
  assert.equal(assets.latinRules[0].style, 'normal');
  assert.deepEqual(
    assets.loadedDisplayFaces,
    [{ status: 'loaded', weight: '700' }],
    'the local authentic face must finish loading; a fallback is insufficient',
  );
  assert.ok(
    assets.displayRequests.length > 0,
    'the authentic local font file was requested',
  );
  assert.ok(
    assets.displayRequests.every(
      (entry) => entry.origin === assets.origin && entry.transferSize > 0,
    ),
    'display font requests return bytes from the application origin',
  );
  assert.deepEqual(
    assets.externalFontRequests,
    [],
    'all font requests stay on the application origin',
  );
  assert.equal(
    assets.outlinedPreloads,
    0,
    'outlined heading images are not preloaded',
  );
}

// Verify the authentic local face, intentional Latin stack and natural text
// bounds without relying on one host's pixel metrics.
export async function verifyDisplayTypography(page) {
  const viewport = page.viewportSize();
  try {
    await verifyLocalDisplayDistribution(page);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 1050 });
      const layout = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        // All display titles, including the two disclosure headings, now use
        // DisplayHeading. Measure their text once, not the parent box as a line.
        const selector = '.display-heading, .brand-wordmark-arabic';
        const headings = [...document.querySelectorAll(selector)]
          .filter((element) => element.getClientRects().length)
          .map((element) => {
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(element);
            const fragments = [...range.getClientRects()].filter(
              (rect) => rect.width > 0 && rect.height > 0,
            );
            const clipped = [];
            for (
              let ancestor = element;
              ancestor;
              ancestor = ancestor.parentElement
            ) {
              const parentStyle = getComputedStyle(ancestor);
              const parentBox = ancestor.getBoundingClientRect();
              if (
                fragments.some(
                  (rect) =>
                    (['hidden', 'clip'].includes(parentStyle.overflowX) &&
                      (rect.left < parentBox.left - 1 ||
                        rect.right > parentBox.right + 1)) ||
                    (['hidden', 'clip'].includes(parentStyle.overflowY) &&
                      (rect.top < parentBox.top - 1 ||
                        rect.bottom > parentBox.bottom + 1)),
                )
              )
                clipped.push(ancestor.className);
            }
            return {
              text: element.textContent.trim(),
              family: style.fontFamily,
              weight: style.fontWeight,
              size: parseFloat(style.fontSize),
              lineHeight: parseFloat(style.lineHeight),
              width: box.width,
              height: box.height,
              lines: new Set(fragments.map((rect) => Math.round(rect.top)))
                .size,
              horizontalFit: fragments.every(
                (rect) =>
                  rect.left >= box.left - 1 && rect.right <= box.right + 1,
              ),
              clipped,
              lang: element.getAttribute('lang'),
              dir: element.getAttribute('dir'),
              nativeHeading: element.hasAttribute('data-display-heading'),
              language:
                element.closest('[lang]')?.getAttribute('lang') ??
                document.documentElement.lang,
            };
          });
        return {
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          width: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          headings,
        };
      });
      assert.ok(['ar', 'en'].includes(layout.lang));
      assert.equal(layout.dir, layout.lang === 'ar' ? 'rtl' : 'ltr');
      assert.equal(layout.width, width);
      assert.ok(
        layout.documentWidth <= width + 2 && layout.bodyWidth <= width + 2,
        `${layout.lang}/${width}: no horizontal overflow`,
      );
      assert.ok(
        layout.headings.length > 0,
        'native display text is actually rendered',
      );
      for (const heading of layout.headings) {
        assert.deepEqual(
          fontFamilies(heading.family),
          heading.language === 'ar'
            ? displayFontFamilies
            : latinDisplayFontFamilies,
          `${heading.text}: intentional language display stack`,
        );
        assert.equal(
          heading.weight,
          heading.language === 'ar' ? '700' : '400',
          `${heading.text}: the weight its display face has`,
        );
        assert.ok(
          heading.text &&
            heading.width > 0 &&
            heading.height > 0 &&
            heading.lines > 0,
        );
        assert.ok(
          heading.lineHeight >= heading.size * 1.3,
          `${heading.text}: line spacing accommodates glyphs and marks`,
        );
        assert.ok(
          heading.height >= heading.lineHeight * heading.lines - 2,
          `${heading.text}: heading height accommodates every rendered line`,
        );
        assert.equal(
          heading.horizontalFit,
          true,
          `${layout.lang}/${width}: heading text wraps within its width`,
        );
        assert.deepEqual(
          heading.clipped,
          [],
          `${layout.lang}/${width}: display text is not clipped`,
        );
        if (heading.nativeHeading) {
          assert.equal(heading.lang, layout.lang);
          assert.equal(heading.dir, layout.dir);
        }
      }
    }
  } finally {
    if (viewport) await page.setViewportSize(viewport);
  }
}

async function verifyReadableTarget(target, description) {
  await target.waitFor();
  const visible = await target.evaluate(async (element) => {
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline) {
      let ancestor = element;
      let opacity = 1;
      while (ancestor) {
        opacity *= Number(getComputedStyle(ancestor).opacity);
        ancestor = ancestor.parentElement;
      }
      const bounds = element.getBoundingClientRect();
      if (
        opacity >= 0.99 &&
        bounds.width > 0 &&
        bounds.height > 0 &&
        bounds.top >= 0 &&
        bounds.bottom <= window.innerHeight
      )
        return true;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return false;
  });
  assert.equal(visible, true, description);
}

async function verifyPrivacyNavigation(page) {
  const guide = page.locator('#how-it-works');
  const policy = page.locator('#privacy-details');
  assert.equal(await guide.evaluate((element) => element.open), false);
  assert.equal(await policy.evaluate((element) => element.open), false);
  assert.equal(
    await page
      .locator('.tarasuf-landing-details .tarasuf-feature-art-svg')
      .count(),
    4,
  );
  // The diagrams explain the product before either disclosure is opened.
  const cards = page.locator('.tarasuf-benefits article[data-reveal]');
  assert.equal(await cards.count(), 4);
  for (const kind of ['privacy', 'evidence', 'workflow', 'assistant']) {
    const illustration = cards.locator(`.tarasuf-feature-art-${kind}`);
    assert.equal(await illustration.count(), 1);
    assert.equal(await illustration.isVisible(), true);
    assert.equal(await illustration.getAttribute('viewBox'), '0 0 480 300');
    assert.equal(
      await illustration.evaluate((el) => !!el.closest('details')),
      false,
    );
  }
  const steps = guide.locator('.tarasuf-process-track > li');
  assert.equal(await steps.count(), 3);
  assert.equal(await steps.first().isVisible(), false);
  await page.locator('.landing-intro a[href="#how-it-works"]').click();
  await page.waitForSelector('#how-it-works[open] > summary:focus');
  assert.equal(new URL(page.url()).hash, '#how-it-works');
  await verifyReadableTarget(
    page.locator('#process-title'),
    'the guide opens at its heading',
  );
  for (const step of await steps.all()) {
    assert.equal(await step.isVisible(), true);
    assert.ok((await step.innerText()).trim().length > 12);
  }
  const assistantFeature = guide.locator('.tarasuf-benefit-assistant');
  assert.equal(await assistantFeature.count(), 1);
  assert.equal(await assistantFeature.locator('p').isVisible(), false);
  await assistantFeature.locator('summary').click();
  assert.equal(await assistantFeature.locator('p').isVisible(), true);
  assert.match(await assistantFeature.innerText(), /نتائج المحرك/);
  assert.match(await assistantFeature.innerText(), /على جهازك/);
  await guide.locator(':scope > summary').click();
  assert.equal(await steps.first().isVisible(), false);
  const marketingLabels = await page
    .locator('.hero-bottomline, .tarasuf-section-kicker')
    .allTextContents();
  assert.ok(
    marketingLabels.every((text) => !/[A-Za-z]/.test(text)),
    'Arabic marketing labels do not mix in English slogans',
  );
  // The older privacy bookmark and the footer both lead to one disclosure.
  await page.evaluate(() => {
    window.location.hash = 'privacy';
  });
  await page.waitForSelector('#privacy-details[open] > summary:focus');
  assert.equal(new URL(page.url()).hash, '#privacy');
  await verifyReadableTarget(
    page.locator('#privacy-formal-title'),
    'the formal privacy anchor cannot leave its target hidden by a reveal',
  );
  const disclosures = policy.locator('details');
  assert.equal(
    await disclosures.count(),
    5,
    'formal privacy includes processing, storage, reporting, connection and device limits',
  );
  const firstSummary = disclosures.first().locator('summary');
  await firstSummary.focus();
  await verifyReadableTarget(
    firstSummary,
    'a focused privacy disclosure is readable',
  );
  await page.keyboard.press('Enter');
  assert.equal(
    await disclosures.first().evaluate((element) => element.open),
    true,
    'privacy details open with the keyboard',
  );
  assert.equal(await disclosures.first().locator('p').isVisible(), true);
  await page.keyboard.press('Space');
  assert.equal(
    await disclosures.first().evaluate((element) => element.open),
    false,
  );
  for (const disclosure of await disclosures.all()) {
    await disclosure.locator('summary').click();
    assert.equal(await disclosure.locator('p').isVisible(), true);
    assert.ok(
      (await disclosure.locator('p').innerText()).trim().length > 30,
      'the detail has substantive text',
    );
    await disclosure.locator('summary').click();
  }
  const footerLink = page
    .locator('.site-footer')
    .getByRole('link', { name: 'الخصوصية وحدود النسخة', exact: true });
  assert.equal(await footerLink.getAttribute('href'), '#privacy-details');
  // Reopening after a manual close must work even when the hash is unchanged.
  for (let visit = 0; visit < 2; visit++) {
    await policy.locator(':scope > summary').click();
    assert.equal(await policy.evaluate((element) => element.open), false);
    await footerLink.click();
    await page.waitForSelector('#privacy-details[open] > summary:focus');
    assert.equal(new URL(page.url()).hash, '#privacy-details');
  }
  await page.keyboard.press('Space');
  assert.equal(await policy.evaluate((element) => element.open), false);
  // The shared privacy panel remains available without duplicate controls.
  assert.equal(await page.locator('.topbar .local-pill').count(), 1);
  const opener = page
    .locator('.topbar')
    .getByRole('button', { name: 'المعالجة على جهازك', exact: true });
  await opener.click();
  await page.waitForFunction(
    () =>
      document.activeElement ===
      document.getElementById('privacy-detail-title'),
  );
  await page
    .getByRole('button', { name: 'أغلق لوحة الخصوصية', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      document.activeElement === document.querySelector('.topbar .local-pill'),
  );
  assert.equal(
    await opener.getAttribute('aria-expanded'),
    'false',
    'closing the privacy panel restores focus to its opener',
  );
}

// The intro scene in three layers (UX-7): the platform behind, the two papers
// as elements of their own, the platform face in front. Every property the
// single drawing was held to holds here, in the frame of the stage.
const sceneWidths = [...layoutWidths, 1440];
export { sceneFacts, sceneWidths };

/** Facts of the scene now, in screen pixels and in each paper's own units.
 * Given a sample, it first seeks every repeating animation of the stage (the
 * floats and the scans) to that sixteenth of its cycle, in the same task as
 * the reading: the timeline does not advance within a task and the layout
 * queries apply the seeked time, so a running animation cannot move between
 * the seek and the reading. An act of the supplier stage runs once; seeking
 * it to its end would end it and start the next, so it is left alone. */
function sceneFacts(sample) {
  const stage = document.querySelector('.document-scene__stage');
  if (typeof sample === 'number')
    stage
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation.effect.getComputedTiming().iterations === Infinity,
      )
      .forEach((animation) => {
        const duration = Number(animation.effect.getComputedTiming().duration);
        animation.currentTime = (duration * sample) / 16;
      });
  const frame = stage.getBoundingClientRect();
  const portal = stage
    .querySelector('.document-scene__portal-back')
    .getBoundingClientRect();
  const allowance = 0.5;
  const inside = (inner, outer) =>
    inner.left >= outer.left - allowance &&
    inner.top >= outer.top - allowance &&
    inner.right <= outer.right + allowance &&
    inner.bottom <= outer.bottom + allowance;
  const resolveClip = (element) => {
    const match = element
      ?.getAttribute('clip-path')
      ?.match(/^url\(["']?#([^"')]+)["']?\)$/);
    return match ? document.getElementById(match[1]) : null;
  };
  const localBounds = (element, base) => {
    const box = element.getBBox();
    const transform = base
      .getScreenCTM()
      .inverse()
      .multiply(element.getScreenCTM());
    const points = [
      [box.x, box.y],
      [box.x + box.width, box.y],
      [box.x, box.y + box.height],
      [box.x + box.width, box.y + box.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(transform));
    return {
      left: Math.min(...points.map((point) => point.x)),
      right: Math.max(...points.map((point) => point.x)),
      top: Math.min(...points.map((point) => point.y)),
      bottom: Math.max(...points.map((point) => point.y)),
    };
  };
  const papers = [...stage.querySelectorAll('.document-scene__sheet')].map(
    (paper) => {
      const art = paper.querySelector('.document-scene__paper-art');
      const body = paper.querySelector('.document-scene__paper');
      const edge = paper.querySelector('.document-scene__paper-edge');
      const scan = paper.querySelector('.document-scene__paper-scan');
      const scanClip = resolveClip(
        scan?.closest('.document-scene__paper-scan-window'),
      );
      const transform = body.getScreenCTM();
      const turn = paper.querySelector('.document-scene__turn');
      const unit = turn.clientWidth / 196;
      const title = paper.querySelector('.document-scene__paper-title');
      const text = paper.querySelector('.document-scene__paper-title-text');
      const chip = paper.querySelector('.document-scene__file-type');
      const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
      const edgeBox = edge.getBoundingClientRect();
      return {
        kind: paper.dataset.paperKind,
        shown: getComputedStyle(paper).visibility === 'visible',
        bodyY: body.getBoundingClientRect().top - frame.top,
        scanY: scan && localBounds(scan.querySelector('path'), art).top,
        contained: inside(body.getBoundingClientRect(), frame),
        edgeContained: inside(edgeBox, frame),
        paperClearsRim: edgeBox.bottom < portal.top,
        undistorted:
          Math.abs(
            Math.hypot(transform.a, transform.b) -
              Math.hypot(transform.c, transform.d),
          ) < 0.001 &&
          Math.abs(transform.a * transform.c + transform.b * transform.d) <
            0.001,
        scanContained:
          !!scan &&
          !!scanClip &&
          (() => {
            const clip = scanClip.querySelector('rect').getBBox();
            const scanBox = localBounds(scan, art);
            return (
              scanBox.left >= clip.x - 0.1 &&
              scanBox.top >= clip.y - 0.1 &&
              scanBox.right <= clip.x + clip.width + 0.1 &&
              scanBox.bottom <= clip.y + clip.height + 0.1
            );
          })(),
        // The name sits in its band from 48 to 100 between the mark (bottom
        // 43.5) and the table (top 106), in two lines at most, and the chip of
        // formats ends before the mark at 153; in the paper's own units.
        titleBand:
          title.offsetTop / unit >= 43.5 &&
          (title.offsetTop + title.offsetHeight) / unit <= 106,
        titleFits:
          text.offsetHeight <= title.clientHeight + 0.5 &&
          text.scrollWidth <= title.clientWidth + 0.5 &&
          Math.round(text.offsetHeight / lineHeight) <= 2,
        chipFits:
          chip.scrollWidth <= chip.clientWidth + 0.5 &&
          (chip.offsetLeft + chip.offsetWidth) / unit < 153,
      };
    },
  );
  return { frame: { width: frame.width, height: frame.height }, papers };
}

export async function verifySceneGeometry(page) {
  const viewport = page.viewportSize();
  try {
    for (const width of sceneWidths) {
      await page.setViewportSize({ width, height: 844 });
      await page.locator('.document-scene').scrollIntoViewIfNeeded();
      const geometry = await page
        .locator('.document-scene__stage')
        .evaluate(async (stage) => {
          await document.fonts.ready;
          const frame = stage.getBoundingClientRect();
          const arts = [...stage.querySelectorAll('.document-scene__art')];
          const papers = [...stage.querySelectorAll('.document-scene__sheet')];
          const bounds = (box) => ({
            left: box.x,
            top: box.y,
            right: box.x + box.width,
            bottom: box.y + box.height,
          });
          const contained = (inner, outer, allowance = 0.1) =>
            inner.left >= outer.left - allowance &&
            inner.top >= outer.top - allowance &&
            inner.right <= outer.right + allowance &&
            inner.bottom <= outer.bottom + allowance;
          const resolveClip = (element) => {
            const match = element
              ?.getAttribute('clip-path')
              ?.match(/^url\(["']?#([^"')]+)["']?\)$/);
            return match ? document.getElementById(match[1]) : null;
          };
          const content = papers.map((paper) => {
            const body = paper.querySelector('.document-scene__paper');
            const inner = paper.querySelector('.document-scene__paper-content');
            const clip = resolveClip(inner);
            const clipRect = clip?.querySelector('rect');
            const scan = paper.querySelector('.document-scene__paper-scan');
            const scanWindow = scan?.closest(
              '.document-scene__paper-scan-window',
            );
            const scanClip = resolveClip(scanWindow);
            const scanClipRect = scanClip?.querySelector('rect');
            return {
              kind: paper.dataset.paperKind,
              ratio: body.getBBox().width / body.getBBox().height,
              clipLocal:
                !!clip &&
                paper.contains(clip) &&
                clip.getAttribute('clipPathUnits') !== 'objectBoundingBox',
              clipInsidePaper:
                !!body &&
                !!clipRect &&
                contained(bounds(clipRect.getBBox()), bounds(body.getBBox())),
              contentInsideClip:
                !!inner &&
                !!clipRect &&
                contained(bounds(inner.getBBox()), bounds(clipRect.getBBox())),
              scanOwnClip:
                !!scan &&
                scan.dataset.scanKind === paper.dataset.paperKind &&
                !!scanClipRect &&
                paper.contains(scanClip) &&
                scanClip.getAttribute('clipPathUnits') !==
                  'objectBoundingBox' &&
                contained(
                  bounds(scanClipRect.getBBox()),
                  bounds(body.getBBox()),
                ),
            };
          });
          const animations = stage.getAnimations({ subtree: true });
          return {
            frameWidth: frame.width,
            proportionate:
              Math.abs(frame.width / frame.height - 560 / 490) < 0.01 &&
              arts.every((art) => {
                const view = art.viewBox.baseVal;
                const box = art.getBoundingClientRect();
                return (
                  view.width === 560 &&
                  view.height === 490 &&
                  Math.abs(box.width - frame.width) < 0.5 &&
                  Math.abs(box.height - frame.height) < 0.5
                );
              }),
            layers: arts.length,
            content,
            floatAnimations: animations.filter((animation) =>
              animation.effect.target.matches('.document-scene__float'),
            ).length,
            scanAnimations: animations.filter((animation) =>
              animation.effect.target.matches('.document-scene__paper-scan'),
            ).length,
            // A repeating animation ends each cycle where it began when its
            // last keyframe is its first.
            loops: animations
              .filter(
                (animation) =>
                  animation.effect.getComputedTiming().iterations === Infinity,
              )
              .map((animation) => {
                const frames = animation.effect.getKeyframes();
                return {
                  name: animation.animationName,
                  first: frames[0]?.transform,
                  last: frames.at(-1)?.transform,
                  from: frames[0]?.computedOffset,
                  to: frames.at(-1)?.computedOffset,
                };
              }),
            clipsResolve: [...stage.querySelectorAll('[clip-path]')].every(
              (element) => {
                const clip = resolveClip(element);
                return (
                  clip?.localName === 'clipPath' &&
                  element.ownerSVGElement.contains(clip)
                );
              },
            ),
            uniqueSvgIds: (() => {
              const ids = [...document.querySelectorAll('svg [id]')].map(
                (element) => element.id,
              );
              return ids.length === new Set(ids).size;
            })(),
          };
        });
      assert.equal(
        geometry.proportionate,
        true,
        `${width}px: the whole illustration scales proportionally, its layers in one frame`,
      );
      assert.equal(geometry.layers, 2, 'the platform behind and in front');
      assert.deepEqual(geometry.content.map((paper) => paper.kind).sort(), [
        'ledger',
        'supplier',
      ]);
      assert.equal(
        geometry.floatAnimations,
        2,
        'each paper has its own floating animation',
      );
      assert.equal(
        geometry.scanAnimations,
        2,
        'each paper has its own scan animation',
      );
      assert.equal(
        geometry.loops.length,
        4,
        'the two floats and the two scans repeat',
      );
      for (const loop of geometry.loops)
        assert.ok(
          loop.from === 0 &&
            loop.to === 1 &&
            typeof loop.first === 'string' &&
            loop.first === loop.last,
          `${width}px: each cycle of ${loop.name} ends where it began (${JSON.stringify(loop)})`,
        );
      assert.equal(
        geometry.uniqueSvgIds,
        true,
        'SVG definition ids must be unique across the page',
      );
      assert.equal(
        geometry.clipsResolve,
        true,
        'all paper clip references must resolve inside their own drawing',
      );
      for (const paper of geometry.content) {
        assert.ok(
          Math.abs(paper.ratio - 210 / 297) < 0.002,
          `${width}px ${paper.kind}: the actual paper uses A4 proportions`,
        );
        assert.equal(
          paper.clipLocal &&
            paper.clipInsidePaper &&
            paper.contentInsideClip &&
            paper.scanOwnClip,
          true,
          `${width}px ${paper.kind}: text and table must fit inside the paper, with a valid local content clip (${JSON.stringify(paper)})`,
        );
      }
      // Seek the real animations, including their negative phase delays,
      // across a complete cycle without replacing CSS keyframes or play
      // state; sample 16 is the cycle's end, which must meet sample 0.
      const samples = [];
      await page.evaluate(() => {
        window.__sceneTimes = document
          .querySelector('.document-scene__stage')
          .getAnimations({ subtree: true })
          .filter(
            (animation) =>
              animation.effect.getComputedTiming().iterations === Infinity,
          )
          .map((animation) => [animation, animation.currentTime]);
      });
      try {
        for (let sample = 0; sample <= 16; sample += 1)
          for (const paper of (await page.evaluate(sceneFacts, sample)).papers)
            samples.push({ ...paper, sample });
      } finally {
        await page.evaluate(() => {
          for (const [animation, time] of window.__sceneTimes)
            animation.currentTime = time;
        });
      }
      for (const sample of samples) {
        assert.equal(
          sample.contained &&
            sample.edgeContained &&
            sample.undistorted &&
            sample.scanContained &&
            sample.paperClearsRim,
          true,
          `${width}px ${sample.kind}, animation sample ${sample.sample}: paper cannot escape, stretch or cross the portal rim; its scan stays confined to its own paper (${JSON.stringify(sample)})`,
        );
        assert.equal(
          sample.titleBand && sample.titleFits && sample.chipFits,
          true,
          `${width}px ${sample.kind}, sample ${sample.sample}: the role's name stays in its band in two lines at most and its formats end before the mark (${JSON.stringify(sample)})`,
        );
      }
      // No jump: the rise is 9 units of the 560-unit frame over half of 9 s,
      // so a sixteenth of the cycle moves a paper well under 3 units; the
      // scan travels 152 of the paper's units over half of 8.5 s, under 40
      // per sample. That each cycle ends where it began is read from the
      // keyframes above: sample 16 is sample 0 again by construction, so the
      // samples cannot show it.
      const riseStep = (3 * geometry.frameWidth) / 560;
      for (const kind of ['ledger', 'supplier']) {
        const series = samples.filter((sample) => sample.kind === kind);
        for (let index = 1; index < series.length; index += 1) {
          const floatStep = Math.abs(
            series[index].bodyY - series[index - 1].bodyY,
          );
          const scanStep = Math.abs(
            series[index].scanY - series[index - 1].scanY,
          );
          assert.ok(
            floatStep < riseStep,
            `${width}px ${kind}: the paper jumps ${floatStep}px between samples ${index - 1} and ${index}`,
          );
          assert.ok(
            scanStep < 40,
            `${width}px ${kind}: the scan jumps ${scanStep} units between samples ${index - 1} and ${index}`,
          );
        }
      }
    }
  } finally {
    if (viewport) await page.setViewportSize(viewport);
  }
}

async function verifyUploadInteractions(page) {
  // Keep real import state isolated from the subsequent accounting assertions.
  const uploadPage = await page.context().newPage();
  let transfer;
  try {
    await uploadPage.goto(page.url());
    const input = uploadPage.getByLabel('كشف المورد', { exact: true });
    await uploadPage.waitForFunction(() => {
      const element = document.querySelector('input[aria-label="كشف المورد"]');
      return element && !element.disabled;
    });
    // Enter a previously offscreen section directly by keyboard focus, before
    // any scrolling or anchor interactions have revealed this fresh page.
    const disclosure = uploadPage.locator('#privacy-details summary').first();
    await disclosure.focus();
    await verifyReadableTarget(
      disclosure,
      'keyboard focus reveals offscreen privacy content on a fresh page',
    );
    await input.focus();
    await uploadPage.keyboard.press('Shift+Tab');
    await uploadPage.keyboard.press('Tab');
    assert.equal(
      await input.evaluate(
        (element) =>
          document.activeElement === element &&
          element.matches(':focus-visible'),
      ),
      true,
      'the native file input is reachable through the keyboard tab order',
    );
    const help = await input.evaluate((element) =>
      (element.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent?.trim()),
    );
    assert.ok(
      help.length >= 2 && help.every(Boolean),
      'upload limits and current state are accessible descriptions',
    );

    const csv = 'date,reference,amount\n2026-08-01,INV-0001,100.00';
    await input.setInputFiles({
      name: 'kept-supplier.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv),
    });
    const card = uploadPage.locator('.source-card[data-side="0"]');
    await card.locator('.source-card__description bdi').waitFor();
    assert.equal(
      await card.locator('.source-card__description bdi').innerText(),
      'kept-supplier.csv',
    );
    await uploadPage.waitForFunction(
      () =>
        document
          .querySelector('.source-card[data-side="0"]')
          ?.getAttribute('aria-disabled') === 'false',
    );
    transfer = await uploadPage.evaluateHandle((contents) => {
      const data = new DataTransfer();
      for (const name of ['unexpected-first.csv', 'unexpected-second.csv']) {
        data.items.add(new File([contents], name, { type: 'text/csv' }));
      }
      return data;
    }, csv);
    await card.dispatchEvent('dragenter', { dataTransfer: transfer });
    assert.equal(await card.getAttribute('data-drag-active'), 'true');
    // Moving over a child must not flicker the whole drop target off.
    await card
      .locator('h3')
      .dispatchEvent('dragenter', { dataTransfer: transfer });
    await card
      .locator('h3')
      .dispatchEvent('dragleave', { dataTransfer: transfer });
    assert.equal(await card.getAttribute('data-drag-active'), 'true');
    await card.dispatchEvent('dragleave', { dataTransfer: transfer });
    assert.equal(await card.getAttribute('data-drag-active'), 'false');
    await card.dispatchEvent('dragenter', { dataTransfer: transfer });
    await card.dispatchEvent('drop', { dataTransfer: transfer });
    await uploadPage
      .getByRole('alert')
      .filter({
        hasText:
          'أرفقت أكثر من ملف. أضف ملفًا واحدًا في كل خانة. ملفاتك الحالية لم تتغير.',
      })
      .waitFor();
    assert.equal(await card.getAttribute('data-drag-active'), 'false');
    assert.equal(
      await card.locator('.source-card__description bdi').innerText(),
      'kept-supplier.csv',
    );
    assert.equal(
      await uploadPage.locator('.source-card.has-file').count(),
      1,
      'a multi-file drop never silently replaces or distributes files',
    );
    assert.equal(
      await uploadPage
        .getByRole('button', { name: 'أكّد البيانات', exact: true })
        .isDisabled(),
      true,
    );
  } finally {
    await transfer?.dispose();
    await uploadPage.close();
    await page.bringToFront();
  }
}

async function verifyNativeHeading(page, id) {
  const heading = page.locator(`[data-display-heading="${id}"]`);
  assert.equal(await heading.count(), 1, `${id}: one native text heading`);
  assert.equal(await heading.locator('img, svg, canvas').count(), 0);
  assert.equal(await heading.getAttribute('dir'), 'rtl');
  assert.equal(await heading.getAttribute('lang'), 'ar');
  const rendered = await heading.evaluate(async (element, stack) => {
    await document.fonts.ready;
    const style = getComputedStyle(element);
    return {
      text: element.textContent,
      family: style.fontFamily,
      weight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      transform: style.transform,
      synthesis: style.fontSynthesis,
      available: document.fonts.check(`700 32px ${stack}`, element.textContent),
    };
  }, displayFontStack);
  assert.ok(
    rendered.text.trim(),
    `${id}: real text remains readable and selectable`,
  );
  assert.ok(
    !rendered.text.includes('ـ'),
    `${id}: headings use natural Arabic shaping`,
  );
  assert.deepEqual(fontFamilies(rendered.family), displayFontFamilies);
  assert.equal(rendered.weight, '700');
  assert.equal(
    rendered.available,
    true,
    `${id}: the authentic local face renders native text`,
  );
  assert.ok(
    ['normal', '0px'].includes(rendered.letterSpacing),
    `${id}: do not distort Arabic joins with letter spacing`,
  );
  assert.equal(
    rendered.transform,
    'none',
    `${id}: do not reshape lettering with CSS transforms`,
  );
  assert.equal(
    rendered.synthesis,
    'none',
    `${id}: no browser-generated bold or italic`,
  );
}

async function verifyNarrowWorkflowTypography(page, step) {
  const viewport = page.viewportSize();
  try {
    await page.setViewportSize({ width: 320, height: 844 });
    const typography = await page
      .locator(`[data-display-heading="${step}"]`)
      .evaluate(async (element) => {
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const style = getComputedStyle(element);
        const range = document.createRange();
        range.selectNodeContents(element);
        const fragments = [...range.getClientRects()].filter(
          (rect) => rect.width > 0,
        );
        const bounds = element.getBoundingClientRect();
        const singleLine = element.cloneNode(true);
        Object.assign(singleLine.style, {
          whiteSpace: 'nowrap',
          width: 'max-content',
          maxWidth: 'none',
          position: 'absolute',
          visibility: 'hidden',
        });
        let singleLineWidth;
        try {
          element.parentElement.append(singleLine);
          singleLineWidth = singleLine.getBoundingClientRect().width;
        } finally {
          singleLine.remove();
        }
        return {
          size: parseFloat(style.fontSize),
          lineHeight: parseFloat(style.lineHeight),
          lines: new Set(fragments.map((rect) => Math.round(rect.top))).size,
          requiresWrap: singleLineWidth > bounds.width + 1,
          staysWithinHeading: fragments.every(
            (rect) =>
              rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1,
          ),
          pageWidth: document.documentElement.scrollWidth,
        };
      });
    assert.ok(typography.size >= 30, `${step}: mobile heading stays legible`);
    assert.ok(
      typography.lineHeight >= typography.size * 1.3,
      `${step}: line spacing accommodates Arabic marks`,
    );
    assert.equal(
      typography.staysWithinHeading,
      true,
      `${step}: text must wrap inside its container`,
    );
    assert.ok(
      typography.pageWidth <= 322,
      `${step}: no horizontal overflow at 320px`,
    );
    if (step === 'confirm') narrowWorkflowType.set(page, typography);
    if (step === 'export') {
      const confirmation = narrowWorkflowType.get(page);
      assert.ok(
        confirmation,
        'the confirmation heading establishes the same-role type scale',
      );
      assert.equal(
        typography.size,
        confirmation.size,
        'long export heading must not shrink to fit a fixed image width',
      );
      assert.ok(
        typography.lines >= (typography.requiresWrap ? 2 : 1),
        'the export heading wraps when its authentic display text exceeds the available width',
      );
    }
  } finally {
    if (viewport) await page.setViewportSize(viewport);
  }
}

export async function verifyNarrowLayouts(page, stage) {
  const originalViewport = page.viewportSize();
  try {
    for (const width of layoutWidths) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await page.evaluate(async () => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const heading = document.querySelector('#reconciliation .page-heading');
        const action = heading.querySelector('button')?.getBoundingClientRect();
        const title = document.createTreeWalker(
          heading.firstElementChild,
          NodeFilter.SHOW_TEXT,
        );
        const words = [];
        while (title.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(title.currentNode);
          words.push(...range.getClientRects());
        }
        return {
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          hasAction: !!action?.width,
          titleClear:
            !action ||
            words.every(
              (word) =>
                word.left >= action.right - 1 ||
                word.right <= action.left + 1 ||
                word.top >= action.bottom - 1 ||
                word.bottom <= action.top + 1,
            ),
          stepLabelsFit: [
            ...document.querySelectorAll('.steps .step-label'),
          ].every((label) => {
            const text = label.firstChild;
            if (
              !text ||
              text.nodeType !== Node.TEXT_NODE ||
              !text.textContent.trim()
            )
              return false;
            const range = document.createRange();
            range.selectNode(text);
            const item = label.closest('li').getBoundingClientRect();
            return [...range.getClientRects()].every(
              (rect) =>
                rect.left >= item.left - 1 && rect.right <= item.right + 1,
            );
          }),
        };
      });
      assert.equal(layout.viewport, width);
      assert.ok(
        layout.document <= width + 2 && layout.body <= width + 2,
        `${stage}: ${width}px page must not overflow horizontally (${JSON.stringify(layout)})`,
      );
      // The action appears once a file is chosen, so not on the landing page.
      assert.equal(layout.hasAction, stage !== 'landing', `${stage}: ${width}px`);
      assert.equal(
        layout.titleClear,
        true,
        `${stage}: the page title and the action beside it share no spot at ${width}px`,
      );
      assert.equal(
        layout.stepLabelsFit,
        true,
        `${stage}: all workflow labels remain readable inside their steps at ${width}px`,
      );
    }
  } finally {
    if (originalViewport) await page.setViewportSize(originalViewport);
  }
}

async function verifyVisiblePageTitle(page, message) {
  assert.equal(await page.locator('h1:visible').count(), 1, message);
  assert.equal(
    await page
      .locator('h1:not(:visible)')
      .evaluateAll((headings) =>
        headings.every((heading) =>
          heading.closest('[data-domain-panel][hidden]'),
        ),
      ),
    true,
    'only inactive domain panels may contain hidden page titles',
  );
}

export async function verifyBrandLanding(page) {
  const plainTitle = (await page.title()).replace(
    /[\u0640\u064b-\u065f\u0670]/g,
    '',
  );
  assert.equal(plainTitle, 'تراصف | تسويات محاسبية');
  const domainIds = await page
    .locator('select[data-reconciliation-type-select] option')
    .evaluateAll((entries) =>
      entries.map((entry) => entry.value).filter(Boolean),
    );
  assert.equal(
    new Set(domainIds).size,
    domainIds.length,
    'workflow entries are unique',
  );
  assert.deepEqual(
    [...domainIds].sort((a, b) => a.localeCompare(b)),
    [
      'supplier',
      'clearing',
      'ar',
      'gl-tb',
      'allocation',
      'bank',
      'tb-financial',
      'intercompany',
      'gateway',
      'stock',
      'assets',
      'payroll',
    ].sort((a, b) => a.localeCompare(b)),
    'the landing offers all twelve approved reconciliation workflows',
  );
  assert.equal(
    await page.locator('select[data-reconciliation-type-select]').count(),
    1,
    'one native type selector offers the approved workflows',
  );
  assert.equal(
    await page
      .getByRole('combobox', { name: 'اختر نوع التسوية', exact: true })
      .count(),
    1,
    'the native type selector has its visible Arabic label',
  );
  assert.equal(
    await page.locator('.hero-actions .primary-link').getAttribute('href'),
    '#reconciliation-types',
  );
  assert.equal(
    await page.locator('.hero-actions .quiet-link').getAttribute('href'),
    '#how-it-works',
  );
  assert.equal(
    await page
      .locator(
        '.nav-start, .site-nav, .hero-description, .hero-privacy, .steps',
      )
      .count(),
    0,
    'the initial page avoids duplicate navigation and premature workflow steps',
  );
  await verifyVisiblePageTitle(page, 'the landing has one visible page title');
  assert.equal(
    await page.locator('.brand-wordmark-latin').count(),
    0,
    'the Arabic identity has no duplicate Latin wordmark',
  );
  assert.equal(await page.locator('.dropzone').count(), 2);
  for (const label of ['كشف المورد', 'تقرير الحسابات الدائنة']) {
    const input = page.getByLabel(label, { exact: true });
    assert.equal(await input.getAttribute('type'), 'file');
    assert.equal(
      await input.isEnabled(),
      true,
      'native upload has no account gate',
    );
    assert.equal(await input.locator('..').isVisible(), true);
  }
  await verifyUploadInteractions(page);
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => ({
    bodyFamily: getComputedStyle(document.body).fontFamily,
    loaded: [...document.fonts].some(
      (font) =>
        font.family.replace(/["']/g, '') === 'Noto Sans Arabic' &&
        font.status === 'loaded',
    ),
    requests: performance
      .getEntriesByType('resource')
      .filter((entry) =>
        new URL(entry.name).pathname.endsWith(
          '/fonts/noto-sans-arabic-variable.woff2',
        ),
      )
      .map((entry) => new URL(entry.name).origin),
    origin: location.origin,
  }));
  assert.match(fonts.bodyFamily, /Noto Sans Arabic/);
  assert.equal(
    fonts.loaded,
    true,
    'the actual local font face must finish loading; a fallback is insufficient',
  );
  assert.ok(fonts.requests.length > 0, 'the local font file must be requested');
  assert.ok(fonts.requests.every((origin) => origin === fonts.origin));
  assert.equal(
    await page.locator('.display-heading img, .brand-wordmark img').count(),
    0,
    'headings and the wordmark remain native selectable text',
  );
  for (const id of ['heroLine1', 'heroLine2', 'upload', 'process', 'privacy']) {
    await verifyNativeHeading(page, id);
  }
  const wordmarks = page.locator('.brand-wordmark-arabic:visible');
  assert.ok(await wordmarks.count(), 'the native Arabic wordmark is present');
  for (const wordmark of await wordmarks.all()) {
    const lettering = await wordmark.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        text: element.textContent,
        family: style.fontFamily,
        weight: style.fontWeight,
        letterSpacing: style.letterSpacing,
        transform: style.transform,
        synthesis: style.fontSynthesis,
      };
    });
    assert.equal(
      lettering.text,
      'تَـراصُـف',
      'preserve the exact original brand diacritics and two kashidas',
    );
    assert.deepEqual(fontFamilies(lettering.family), displayFontFamilies);
    assert.equal(lettering.weight, '700');
    assert.ok(['normal', '0px'].includes(lettering.letterSpacing));
    assert.equal(lettering.transform, 'none');
    assert.equal(lettering.synthesis, 'none');
  }

  await verifyLocalDisplayDistribution(page);

  await verifyPrivacyNavigation(page);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await verifySceneGeometry(page);
  const scene = page.locator('.document-scene');
  await scene.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector('.document-scene')?.dataset.running === 'true',
  );
  const details = scene.locator('.document-scene__details-trigger');
  const close = scene.locator('.document-scene__details-close');
  await details.click();
  const pause = scene.getByRole('button', {
    name: 'أوقف الحركة التوضيحية',
    exact: true,
  });
  assert.equal(await pause.getAttribute('aria-pressed'), null);
  await pause.click();
  await close.click();
  await page.waitForFunction(
    () =>
      document.querySelector('.document-scene')?.dataset.running === 'false',
  );
  assert.equal(
    await scene
      .locator('.document-scene__motion-toggle')
      .getAttribute('aria-label'),
    'شغّل الحركة التوضيحية',
  );
  await page.waitForFunction(() => {
    const animations =
      document
        .querySelector('.document-scene')
        ?.getAnimations({ subtree: true }) || [];
    return (
      animations.length >= 4 &&
      animations.every((animation) => animation.playState === 'paused')
    );
  });
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await scene.scrollIntoViewIfNeeded();
  assert.equal(
    await scene.getAttribute('data-running'),
    'false',
    'scrolling back never overrides the user pause',
  );
  await details.click();
  await scene
    .getByRole('button', { name: 'شغّل الحركة التوضيحية', exact: true })
    .click();
  await close.click();
  await page.waitForFunction(
    () => document.querySelector('.document-scene')?.dataset.running === 'true',
  );

  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const scene = document.querySelector('.document-scene');
    const animations = scene?.getAnimations({ subtree: true }) || [];
    return (
      scene?.dataset.running === 'false' &&
      animations.length >= 4 &&
      animations.every((animation) => animation.playState === 'paused')
    );
  });
  await scene.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector('.document-scene')?.dataset.running === 'true',
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => {
    const scene = document.querySelector('.document-scene');
    return (
      scene?.dataset.running === 'false' &&
      [
        ...scene.querySelectorAll(
          '.document-scene__float, .document-scene__paper-scan',
        ),
      ].every((element) => getComputedStyle(element).animationName === 'none')
    );
  });
  assert.equal(
    await scene.locator('.document-scene__motion-toggle').isDisabled(),
    true,
  );
  assert.equal(
    await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((animation) => animation.playState === 'running').length,
    ),
    0,
    'reduced motion must remove animations and reveal transitions',
  );
  const revealed = await page
    .locator('[data-reveal]')
    .evaluateAll((elements) =>
      elements.every(
        (element) =>
          getComputedStyle(element).opacity === '1' &&
          getComputedStyle(element).transform === 'none',
      ),
    );
  assert.equal(
    revealed,
    true,
    'all sections remain readable when motion preference changes at runtime',
  );
  await verifyNarrowLayouts(page, 'landing');
  await verifyDisplayTypography(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

export async function verifyWorkflowBrand(page, step) {
  const name = workflowHeadings[step];
  assert.ok(name, 'known workflow step');
  await page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
  await verifyVisiblePageTitle(
    page,
    `${step}: one visible semantic page title`,
  );
  assert.equal(
    await page.locator('.landing-intro').count(),
    1,
    'the shared hero remains available above the active accounting workflow',
  );
  const steps = page.getByRole('navigation', {
    name: 'خطوات التسوية',
    exact: true,
  });
  assert.equal(await steps.locator('ol > li').count(), 4);
  assert.equal(await steps.locator('[aria-current="step"]').count(), 1);
  assert.equal(
    await steps
      .locator('[aria-current="step"]')
      .evaluate((element) =>
        [...element.parentElement.children].indexOf(element),
      ),
    { confirm: 1, review: 2, export: 3 }[step],
    'the ordered workflow announces the actual current stage',
  );
  await page.waitForFunction(
    () =>
      document.activeElement === document.querySelector('h1.workflow-title'),
  );
  await verifyNativeHeading(page, step);
  await verifyNarrowWorkflowTypography(page, step);
  await verifyDisplayTypography(page);
}
