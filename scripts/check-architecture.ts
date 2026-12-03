import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('..', import.meta.url))
const sourceRoot = realpathSync(join(root, 'src'))
const normalize = (path: string) => path.split(sep).join('/')
const frameworkImport = /^(react(?:$|\/|-)|vue(?:$|\/|-)|@vue\/|pinia(?:$|\/)|@tanstack\/(?:react|vue)-|zustand(?:$|\/)|motion(?:$|\/))/

function framework(specifier: string, packageName = specifier): boolean {
  return frameworkImport.test(specifier) || frameworkImport.test(packageName.startsWith('@types/') ? packageName.slice(7) : packageName)
}

function owner(file: string): string | undefined {
  const [layer, name] = file.split('/')
  if (file === 'main.tsx') return 'main'
  if (layer === 'app') return 'app'
  if ((layer === 'features' || layer === 'shared') && name && file.split('/').length > 2) return `${layer}/${name}`
}

function isPure(file: string): boolean {
  return file.includes('/model/') || (file.startsWith('shared/') && !file.startsWith('shared/ui/'))
}

function violation(from: string, to: string): string | undefined {
  const fromOwner = owner(from)
  const toOwner = owner(to)
  if (!fromOwner || !toOwner) return 'Files must belong to app, features/<name>, or shared/<name>.'
  if (/\.check\.[cm]?[jt]sx?$/.test(to)) return 'Check files cannot be imported by application code.'
  if (fromOwner === 'main' && toOwner !== 'app') return 'main.tsx may only import app wiring.'
  if (toOwner === 'main') return 'Modules cannot import the application entry point.'
  if (fromOwner !== 'app' && fromOwner !== 'main' && toOwner === 'app') return 'Features and shared modules cannot import app wiring.'
  if (fromOwner.startsWith('shared/') && toOwner.startsWith('features/')) return 'Shared modules cannot depend on features.'
  if (isPure(from) && (!to.endsWith('.ts') || to.startsWith('shared/ui/') || (toOwner.startsWith('features/') && toOwner !== fromOwner))) {
    return 'Pure models may only import their own models or framework-agnostic shared modules.'
  }
  if (from.includes('/model/') && fromOwner === toOwner && !to.includes('/model/')) return 'Models cannot depend on hooks or UI.'
  if (from.includes('/hooks/') && fromOwner === toOwner && to.includes('/ui/')) return 'Hooks cannot depend on UI.'
  if (fromOwner !== toOwner && (toOwner.startsWith('features/') || toOwner.startsWith('shared/')) && to !== `${toOwner}/index.ts`) {
    return `Import ${toOwner}/index.ts through its public API.`
  }
}

function imports(file: string, source: string): string[] {
  if (file.endsWith('.css')) {
    return [...source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]|url\(\s*['"]?([^'")\s]+)['"]?\s*\)/g)]
      .map(match => match[1] ?? match[2]!)
      .filter(path => !/^(#|data:|https?:|\/\/)/.test(path))
  }
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  const specifiers = ts.preProcessFile(source, true, true).importedFiles.map(imported => imported.fileName)
  function visit(node: ts.Node) {
    const loader = ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    const asset = ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL'
    if (loader || asset) {
      const argument = node.arguments?.[0]
      if (!argument || !ts.isStringLiteralLike(argument)) throw new Error('Imports and asset URLs must use literal paths so boundaries can be checked.')
      specifiers.push(argument.text)
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.expression.getText(sourceFile) === 'import.meta') {
      throw new Error('Use explicit imports instead of import.meta loaders so feature boundaries remain visible.')
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return [...new Set(specifiers)]
}

function cycle(graph: Map<string, Set<string>>, unit: string, trail: string[] = [], done = new Set<string>()): string[] | undefined {
  if (trail.includes(unit)) return [...trail.slice(trail.indexOf(unit)), unit]
  if (done.has(unit)) return
  for (const dependency of graph.get(unit) ?? []) {
    const found = cycle(graph, dependency, [...trail, unit], done)
    if (found) return found
  }
  done.add(unit)
}

if (process.argv.includes('--self-test')) {
  assert.equal(violation('app/App.tsx', 'features/project-library/index.ts'), undefined)
  assert.equal(violation('features/portfolio-menu/ui/Menu.tsx', 'features/project-library/index.ts'), undefined)
  assert.equal(violation('features/project-library/ui/ProjectLibrary.tsx', 'shared/ui/index.ts'), undefined)
  assert.equal(violation('features/project-library/hooks/useLibraryNavigation.ts', 'features/project-library/model/projectBrowse.ts'), undefined)
  for (const [from, to] of [
    ['app/App.tsx', 'features/project-library/ui/ProjectLibrary.tsx'],
    ['features/portfolio-menu/ui/Menu.tsx', 'features/project-library/model/projectBrowse.ts'],
    ['features/portfolio-menu/ui/Menu.css', 'features/project-library/assets/cover.png'],
    ['features/project-library/ui/ProjectLibrary.tsx', 'shared/ui/DetailDialog.tsx'],
    ['features/project-library/ui/ProjectLibrary.tsx', 'app/App.tsx'],
    ['shared/ui/DetailDialog.tsx', 'features/project-library/index.ts'],
    ['features/project-library/model/projectBrowse.ts', 'shared/ui/index.ts'],
    ['features/project-library/model/projectBrowse.ts', 'features/project-library/hooks/useLibraryNavigation.ts'],
    ['features/project-library/hooks/useLibraryNavigation.ts', 'features/project-library/ui/ProjectLibrary.tsx'],
    ['main.tsx', 'features/project-library/index.ts'],
    ['app/App.tsx', 'components/Menu.tsx'],
  ] as const) assert.ok(violation(from, to), `${from} must not import ${to}`)
  assert.deepEqual(imports('example.ts', `export { x } from './a'; const lazy = import('./b'); type T = import('./c').T; const old = require('./d');`), ['./a', './b', './c', './d'])
  assert.deepEqual(imports('example.tsx', `const asset = new URL('./cover.png', import.meta.url);`), ['./cover.png'])
  assert.deepEqual(imports('example.css', `@import './a.css'; .x { background: url("./cover.png"); stroke: url(#light); }`), ['./a.css', './cover.png'])
  assert.throws(() => imports('example.ts', 'import(path)'), /literal paths/)
  assert.throws(() => imports('example.ts', 'import.meta.glob("../features/**/*.tsx")'), /explicit imports/)
  assert.ok(framework('react', '@types/react'))
  assert.ok(framework('vue-router'))
  assert.ok(framework('@tanstack/react-query'))
  assert.ok(framework('ui-alias', '@types/react'))
  assert.ok(!framework('zod'))
  const graph = new Map([['a', new Set(['b'])], ['b', new Set(['a'])]])
  assert.deepEqual(cycle(graph, 'a'), ['a', 'b', 'a'])
  assert.equal(cycle(new Map([['a', new Set(['b'])]]), 'a'), undefined)
  console.log('Architecture self-check passed.')
} else {
  const config = ts.getParsedCommandLineOfConfigFile(join(root, 'tsconfig.app.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic(diagnostic) {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    },
  })
  if (!config || config.errors.length) throw new Error('Cannot read tsconfig.app.json for import resolution.')
  const errors: string[] = []
  const graph = new Map<string, Set<string>>()
  const files = readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name))
  for (const file of files) {
    const from = normalize(relative(sourceRoot, file))
    const unit = owner(from)
    if (!unit) {
      errors.push(`${from}: Files must belong to app, features/<name>, or shared/<name>.`)
      continue
    }
    if (!graph.has(unit)) graph.set(unit, new Set())
    if (!/\.(?:[cm]?[jt]sx?|css)$/.test(file)) continue
    try {
      for (const raw of imports(file, readFileSync(file, 'utf8'))) {
        const specifier = raw.split(/[?#]/)[0]!
        const resolved = ts.resolveModuleName(specifier, file, config.options, ts.sys).resolvedModule
        const local = specifier.startsWith('.') || specifier.startsWith('/') || isAbsolute(specifier)
        if (resolved?.isExternalLibraryImport || isBuiltin(specifier)) {
          if (isPure(from) && framework(specifier, resolved?.packageId?.name)) errors.push(`${from}: Pure models cannot import ${raw}.`)
          continue
        }
        if (!resolved && !local) {
          errors.push(`${from}: Cannot resolve ${raw}. Configure local aliases in TypeScript.`)
          continue
        }
        const target = resolved?.resolvedFileName ?? (specifier.startsWith('/') ? resolve(root, `.${specifier}`) : resolve(dirname(file), specifier))
        if (!existsSync(target)) {
          errors.push(`${from}: Cannot resolve ${raw}.`)
          continue
        }
        const to = normalize(relative(sourceRoot, realpathSync(target)))
        const problem = violation(from, to)
        if (problem) errors.push(`${from}: ${raw}: ${problem}`)
        const dependency = owner(to)
        if (dependency && dependency !== unit) graph.get(unit)!.add(dependency)
      }
    } catch (error) {
      errors.push(`${from}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  for (const unit of graph.keys()) {
    if ((unit.startsWith('features/') || unit.startsWith('shared/')) && !existsSync(join(sourceRoot, unit, 'index.ts'))) errors.push(`${unit}: Missing public index.ts.`)
    const found = cycle(graph, unit)
    if (found) {
      errors.push(`Dependency cycle: ${found.join(' -> ')}`)
      break
    }
  }
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exitCode = 1
  } else console.log(`Architecture passed: ${files.length} files, ${graph.size} modules.`)
}
