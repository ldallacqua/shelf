// Serves a folder's files on this computer alone, as a release would, for upgrade-check.ps1.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'

const folder = process.argv[2]
createServer(async (request, response) => {
  const file = basename(new URL(request.url, 'http://localhost').pathname)
  console.warn(`asked for ${file}`)
  try {
    response.end(await readFile(join(folder, file)))
  } catch {
    response.writeHead(404).end()
  }
}).listen(8099, '127.0.0.1')
