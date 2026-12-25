// JobsEmailVerification 源码包。默认仅验收，指定一个全新目录才保留交付物。
// 只从 files.json 逐项复制，不扫描实例目录，也不执行部署脚本。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const manifest = JSON.parse(readFileSync(new URL('./files.json', import.meta.url), 'utf8'));
const product = 'JobsEmailVerification';
const digest = data => createHash('sha256').update(data).digest('hex');
const tar = (cwd, ...args) => execFileSync('tar', args, {
  cwd, timeout: 60_000,
  env: { ...process.env, COPYFILE_DISABLE: '1', TAR_OPTIONS: '' }
});

function checkedSource(file) {
  const tooling = /^(?:\.gitignore|\.github\/(?:workflows\/(?:CI|Release|Deploy)\.yml|Distribution\/(?:build\.mjs|files\.json|README\.md)))$/.test(file);
  const site = /^官网\/(?:index\.html|mark\.svg|style\.css|(?:main|locale|envelope|examples|mobile|harmony)\.js)$/.test(file);
  const project = /^(?:代码|测试|需求|部署)\/|^(?:AGENTS\.md|README\.md|TODO\/TODO\.md|package(?:-lock)?\.json)$/.test(file);
  if (!tooling && ((!site && !project) ||
      /(?:^|\/)(?:\.|node_modules\/)|\\|:|[\r\n]/.test(file) ||
      !/\.(?:md|m?js|jsonc?|sql|gs|html|css|svg|cmd|command|ps1|desktop|sh)$/.test(file) ||
      /\.local\.|(?:^|\/)(?:config|credentials|secrets)\.json$/i.test(file))) {
    throw new Error('非法分发路径 ' + file);
  }
  const source = join(root, file);
  if (!lstatSync(source).isFile() || realpathSync(source) !== source) {
    throw new Error('禁止目录和符号链接 ' + file);
  }
  const data = readFileSync(source);
  if (file !== 'TODO/TODO.md' && !data.toString('utf8').trim()) throw new Error('空文件 ' + file);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|xkeysib-[0-9a-f]{20,}|re_[a-zA-Z0-9_-]{28,}/.test(data)) {
    throw new Error('文件可能包含凭据 ' + file);
  }
  if (file === '部署/Cloudflare/wrangler.jsonc') {
    const config = JSON.parse(data);
    if (config.d1_databases?.length !== 1 ||
        config.d1_databases[0].database_id !== '00000000-0000-0000-0000-000000000000' ||
        config.vars || config.env || config.account_id) throw new Error('只允许公开的 Worker 配置模板');
  }
  return data;
}

function collect(stage) {
  const paths = [...manifest.required, ...manifest.documents];
  if (!manifest.required.length || new Set(paths).size !== paths.length) {
    throw new Error('分发清单为空或有重复项');
  }
  const expected = new Map();
  for (const file of paths) {
    const bytes = checkedSource(file);
    const relative = join(product, file);
    const target = join(stage, relative);
    const mode = /\.(?:command|sh|desktop)$/.test(file) ? 0o755 : 0o644;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes, { flag: 'wx', mode });
    expected.set(relative, digest(bytes));
  }
  const migrations = '部署/Cloudflare/Migrations/';
  for (const name of readdirSync(join(root, migrations))) {
    if (name.endsWith('.sql') && !manifest.required.includes(migrations + name)) {
      throw new Error('未登记的数据库迁移 ' + name);
    }
  }
  const project = join(stage, product);
  for (const file of paths.filter(name => name.endsWith('.md'))) {
    const document = readFileSync(join(project, file), 'utf8');
    for (const [, link] of document.matchAll(/\]\((\.\.?\/[^)\n]+)\)/g)) {
      const target = join(project, dirname(file), link.split('#')[0]);
      if (!existsSync(target)) throw new Error('分发包缺少文档引用 ' + file + ' → ' + link);
    }
  }
  return expected;
}

function validateArchive(directory, archive, expected) {
  mkdirSync(directory);
  tar(directory, '-xzf', archive);
  const files = readdirSync(directory, { recursive: true })
    .filter(file => !lstatSync(join(directory, file)).isDirectory());
  if (files.length !== expected.size) throw new Error('分发包成员数不符');
  for (const file of files) {
    const path = join(directory, file);
    if (!lstatSync(path).isFile() || digest(readFileSync(path)) !== expected.get(file)) {
      throw new Error('解压内容不符 ' + file);
    }
  }
}

function build(temp, output) {
  const stage = join(temp, 'stage');
  const expected = collect(stage);
  const { version } = JSON.parse(readFileSync(join(stage, product, 'package.json')));
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('版本号无效');
  const name = product + '-v' + version + '-source.tar.gz';
  const archive = join(temp, name);
  tar(stage, '-czf', archive, product);
  validateArchive(join(temp, 'check'), archive, expected);
  const sha256 = digest(readFileSync(archive));
  if (output) {
    mkdirSync(dirname(output), { recursive: true });
    mkdirSync(output);
    copyFileSync(archive, join(output, name));
    writeFileSync(join(output, 'SHA256SUMS'), sha256 + '  ' + name + '\n', { flag: 'wx' });
    if (digest(readFileSync(join(output, name))) !== sha256) throw new Error('输出文件摘要不符');
  }
  console.log('源码包验收完成，' + expected.size + ' 个文件。' + (output ?? '未保留临时文件'));
}

if (process.argv.length > 3) throw new Error('仅允许一个全新输出目录参数');
const destination = process.argv[2] && resolve(root, process.argv[2]);
if (destination && existsSync(destination)) throw new Error('输出目录已存在，停止以避免覆盖');
const temp = mkdtempSync(join(tmpdir(), 'jev-source-'));
try {
  build(temp, destination);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
