/**
 * api/actions/users.js
 * User actions: update_profile, update_tailor_details, get_user_by_id, update_role.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

export async function handleUpdateProfile(client, res, params, currentUserId) {
  if (!/^[a-zA-Z0-9_-]+$/.test(params.username)) {
    return res.status(400).json({
      error: 'Username can only contain letters, numbers, underscores, and hyphens.',
    })
  }

  const usernameCheck = await client.execute({
    sql: 'SELECT id FROM users WHERE username = ? AND id != ?',
    args: [params.username, currentUserId],
  })
  if (usernameCheck.rows.length > 0) {
    return res.status(400).json({ error: 'Username is already taken by another member.' })
  }

  const sql = `UPDATE users SET username = ?, first_name = ?, last_name = ?, whatsapp = ?,
               avatar = ?, user_type = ?, needs = ?, gives = ?
               WHERE id = ?`
  const args = [
    sanitize(params.username), sanitize(params.firstName), sanitize(params.lastName),
    sanitize(params.whatsapp), sanitize(params.avatar), sanitize(params.userType),
    sanitize(params.needs || ''), sanitize(params.gives || ''), currentUserId,
  ]

  await client.execute({ sql, args })

  // If user becomes a supplier, ensure tailor profile exists
  if (params.userType === 'supplier') {
    const userData = await client.execute({ sql: 'SELECT email, whatsapp FROM users WHERE id = ?', args: [currentUserId] })
    const email = userData.rows[0] ? sanitize(userData.rows[0][0]) : ''
    const whatsapp = userData.rows[0] ? sanitize(userData.rows[0][1]) : ''
    await initializeTailorProfile(client, currentUserId, whatsapp, email)
  }

  return res.json({ success: true })
}

export async function handleUpdateTailorDetails(client, res, params, currentUserId) {
  // Updates core profile fields for the authenticated user only
  await client.execute({
    sql: 'UPDATE users SET first_name = ?, gives = ?, avatar = ? WHERE id = ?',
    args: [params.name, params.bio, params.avatar, currentUserId],
  })

  // Upsert into tailor_profiles
  const sql = `INSERT INTO tailor_profiles (user_id, quirk, case_study_title, case_study_quote,
                case_study_challenge, case_study_execution, case_study_result, case_study_image,
                services_json, contacts_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET
                quirk = excluded.quirk,
                case_study_title = excluded.case_study_title,
                case_study_quote = excluded.case_study_quote,
                case_study_challenge = excluded.case_study_challenge,
                case_study_execution = excluded.case_study_execution,
                case_study_result = excluded.case_study_result,
                case_study_image = excluded.case_study_image,
                services_json = excluded.services_json,
                contacts_json = excluded.contacts_json`

  const args = [
    currentUserId, params.quirk,
    params.featuredCaseStudy?.title, params.featuredCaseStudy?.quote,
    params.featuredCaseStudy?.challenge, params.featuredCaseStudy?.execution,
    params.featuredCaseStudy?.result, params.featuredCaseStudy?.image,
    JSON.stringify(params.services), JSON.stringify(params.contacts),
  ]

  await client.execute({ sql, args })
  return res.json({ success: true })
}

export async function handleGetUserById(client, res, params) {
  // Public read — no ownership check needed (profile is public)
  const sql = 'SELECT id, username, first_name, last_name, avatar, user_type FROM users WHERE id = ?'
  const result = await client.execute({ sql, args: [params.userId] })

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'User not found' })
  }

  return res.json({ user: mapRows(result)[0] })
}

export async function handleUpdateRole(client, res, params, currentUserId) {
  const sql = 'UPDATE users SET user_type = ? WHERE id = ?'
  const args = [params.role, currentUserId]

  await client.execute({ sql, args })

  if (params.role === 'supplier') {
    const userData = await client.execute({ sql: 'SELECT email, whatsapp FROM users WHERE id = ?', args: [currentUserId] })
    const email = userData.rows[0] ? sanitize(userData.rows[0][0]) : ''
    const whatsapp = userData.rows[0] ? sanitize(userData.rows[0][1]) : ''
    await initializeTailorProfile(client, currentUserId, whatsapp, email)
  }

  return res.json({ success: true })
}

async function initializeTailorProfile(client, userId, userWhatsapp, userEmail) {
  const defaultContacts = JSON.stringify([
    { id: 1, type: 'whatsapp', label: 'WhatsApp', value: userWhatsapp || '', isDefault: true },
    { id: 2, type: 'email', label: 'Email', value: userEmail || '', isDefault: true },
    { id: 3, type: 'phone', label: 'Phone', value: userWhatsapp || '', isDefault: true },
  ])
  const defaultServices = JSON.stringify([
    { id: 1, name: 'Bespoke Tailoring', price: 'From $50', desc: 'Custom made-to-measure garments.' },
    { id: 2, name: 'Heritage Restoration', price: 'From $30', desc: 'Care for traditional textiles like Kente, Ankara, Maasai beadwork.' },
    { id: 3, name: 'Precision Fitting', price: 'Hourly Rate', desc: 'Adjustments and tailoring to your existing wardrobe.' },
  ])

  await client.execute({
    sql: `INSERT INTO tailor_profiles (user_id, quirk, services_json, contacts_json)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id) DO NOTHING`,
    args: [userId, '', defaultServices, defaultContacts],
  })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
