import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assets } from '../server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const enabled = 'intake,tracking,admin,manage';

// Shown to everyone who reports, so plain text only: nothing here can become markup.
const shown = {
  contact: /^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/,
  controller: /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,()،-]{1,119}$/u,
  controllerEn: /^[A-Za-z][A-Za-z0-9 .,()'-]{1,119}$/,
};

// Private settings arrive from the environment and are written only to the
// output folder, which is never part of the source.
export async function buildHosted(out, {
  domain = 'tarasuf.app', team = '', audience = '', founder = '', alertFrom = '', everyone = false, local,
  contact = '', controller = '', controllerEn = '',
} = {}) {
  // Reports never open to people who are not told who is responsible and how to reach them.
  for (const [name, value] of Object.entries({ contact, controller, controllerEn })) {
    if ((value || everyone) && !shown[name].test(value)) throw new Error('privacy text needs a valid ' + name);
  }
  const [reports, quality] = await assets();
  await rm(out, { recursive: true, force: true });
  quality.set('/technical.js', [await readFile(join(here, '../ui/technical.js'))]);
  const configs = {};
  for (const [name, files] of Object.entries({ reports, quality })) {
    const directory = join(out, name, 'assets');
    for (const [path, [content]] of files) {
      const target = join(directory, path === '/' ? 'index.html' : path);
      await mkdir(dirname(target), { recursive: true });
      const phase = everyone && name === 'reports' ? 'open' : 'trial';
      const metas = Object.entries({ host: phase, ...(name === 'reports' ? { contact, controller, 'controller-en': controllerEn } : {}) })
        .filter(([, value]) => value).map(([key, value]) => `<meta name="qci-${key}" content="${value}">\n    `);
      await writeFile(target, path === '/' ? String(content).replace('<meta name="referrer"',
        metas.join('') + '<meta name="referrer"') : content);
    }
    const host = name + '.' + domain;
    configs[name] = {
      name: 'tarasuf-' + name,
      main: join(here, name + '.mjs'),
      compatibility_date: '2026-12-01',
      compatibility_flags: ['nodejs_compat'],
      workers_dev: false,
      preview_urls: false,
      observability: { enabled: false },
      ...(local ? {} : { routes: [{ pattern: host, custom_domain: true }] }),
      assets: { directory, binding: 'ASSETS', run_worker_first: true, html_handling: 'none', not_found_handling: 'none' },
      ratelimits: [{ name: 'RATE', namespace_id: name === 'reports' ? '6701' : '6702', simple: { limit: 60, period: 60 } }],
      vars: {
        ORIGIN: local?.[name] ?? 'https://' + host,
        ACCESS_TEAM: team, ACCESS_AUD: audience, FOUNDER: founder,
        ...(name === 'reports' ? { AUDIENCE: everyone ? 'everyone' : 'founder' } : { ENABLED: enabled }),
      },
    };
  }
  Object.assign(configs.quality, {
    durable_objects: { bindings: [{ name: 'STORE', class_name: 'QualityStore' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['QualityStore'] }],
  });
  if (alertFrom && founder) {
    configs.quality.send_email = [{ name: 'ALERT', destination_address: founder }];
    Object.assign(configs.quality.vars, { ALERT_FROM: alertFrom, ALERT_TO: founder });
  }
  configs.reports.services = [{ binding: 'QUALITY', service: 'tarasuf-quality', entrypoint: 'Intake' }];
  const paths = {};
  for (const [name, config] of Object.entries(configs)) {
    paths[name] = join(out, name, 'wrangler.json');
    await writeFile(paths[name], JSON.stringify(config, null, 2), { mode: 0o600 });
  }
  return paths;
}

if (import.meta.main) {
  const { QCI_ACCESS_TEAM, QCI_ACCESS_AUD, QCI_FOUNDER, QCI_ALERT_FROM, QCI_CONTACT, QCI_CONTROLLER,
    QCI_CONTROLLER_EN, QCI_AUDIENCE } = process.env;
  const paths = await buildHosted(resolve(process.argv[2] ?? 'work/qci-hosted'), {
    team: QCI_ACCESS_TEAM, audience: QCI_ACCESS_AUD, founder: QCI_FOUNDER, alertFrom: QCI_ALERT_FROM,
    contact: QCI_CONTACT, controller: QCI_CONTROLLER, controllerEn: QCI_CONTROLLER_EN,
    everyone: QCI_AUDIENCE === 'everyone',
  });
  console.log(JSON.stringify(paths));
}
