import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const children = []
let stopping = false

function stopAll(exitCode = 0) {
  if (stopping) return
  stopping = true
  process.exitCode = exitCode
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM')
  }
}

function start(name, scriptPath, args, cwd) {
  const child = spawn(process.execPath, [scriptPath, ...args], {
    cwd,
    stdio: 'inherit',
  })
  children.push(child)

  child.on('error', (error) => {
    console.error(`Could not start ${name}:`, error)
    stopAll(1)
  })

  child.on('exit', (code, signal) => {
    if (!stopping) {
      console.error(`${name} stopped${signal ? ` (${signal})` : ` with code ${code}`}`)
      stopAll(code || 1)
    }
  })
}

const backendDir = path.join(rootDir, 'backend')

start(
  'Backend',
  path.join(backendDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
  ['watch', 'src/server.ts'],
  backendDir,
)
start(
  'Frontend',
  path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'),
  ['--host', '127.0.0.1'],
  rootDir,
)

process.on('SIGINT', () => stopAll())
process.on('SIGTERM', () => stopAll())
