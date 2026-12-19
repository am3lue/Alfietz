/**
 * api/lib/db.js
 * Shared Turso HTTP client wrapper.
 *
 * Used by all action modules. Sends one statement per request via
 * the /v2/pipeline endpoint.
 */

import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..', '..')

dotenv.config({ path: path.resolve(projectRoot, '.env') })
dotenv.config({ path: path.resolve(projectRoot, '.env.local') })

const TURSO_URL = (process.env.TURSO_URL || process.env.VITE_TURSO_URL || 'file:local.db').trim()
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN || '').trim()
const needsToken = !TURSO_URL.startsWith('file:')

const dbUrl = TURSO_URL.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')

export function createHttpClient(url = TURSO_URL, authToken = TURSO_TOKEN) {
  async function execute(sqlOrOpts, args) {
    const sql = typeof sqlOrOpts === 'object' ? sqlOrOpts.sql : sqlOrOpts
    const params = typeof sqlOrOpts === 'object' ? (sqlOrOpts.args || []) : (args || [])
    const typedArgs = params.map((a) => {
      if (a == null) return { type: 'null', value: null }
      if (typeof a === 'number' || typeof a === 'bigint') return { type: 'integer', value: String(a) }
      return { type: 'text', value: String(a) }
    })

    const resolvedUrl = url.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    const token = needsToken ? authToken : ''

    const response = await fetch(`https://${resolvedUrl}/v2/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [{ type: 'execute', stmt: { sql, args: typedArgs } }],
      }),
    })

    if (!response.ok) {
      throw new Error(`DB HTTP ${response.status}: ${await response.text()}`)
    }

    const data = await response.json()
    const result = data.results?.[0]?.response?.result
    if (!result) {
      // libSQL returns errors at results[0].error, not results[0].response.error
      const err = data.results?.[0]?.error ?? data.results?.[0]?.response?.error
      throw new Error(err?.message || 'Unknown database error')
    }

    const rawCols = result.cols || result.columns || []
    const columns = rawCols.map((c) => (typeof c === 'object' ? c.name : c))
    const rows = (result.rows || []).map((row) => {
      const vals = row.map((cell) => {
        if (cell && typeof cell === 'object') {
          if ('value' in cell) return cell.value
          if (cell.type === 'null') return null
        }
        return cell
      })
      const r = [...vals]
      columns.forEach((col, i) => {
        r[col] = vals[i]
      })
      return r
    })

    return {
      rows,
      columns,
      rowsAffected: result.affected_row_count ?? result.rowsAffected ?? 0,
      lastInsertRowid: result.last_insert_rowid != null ? result.last_insert_rowid : undefined,
    }
  }

  return { execute }
}

export const sanitize = (val) => (typeof val === 'bigint' ? val.toString() : val)
