/**
 * api/actions/studio.js
 * Studio actions: multi-project case studies, completeness meter, studio claim.
 */

import { executeTurso, sanitize, resolveCurrentUserId } from '../lib/auth.js'

// ---- Studio Project CRUD ----

export async function handleCreateStudioProject(client, res, params, currentUserId) {
  const sql = `INSERT INTO studio_projects (designer_id, title, description, story, materials, price_range, status, featured_image, gallery_json, tags_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  const args = [
    currentUserId,
    params.title,
    params.description || '',
    params.story || '',
    params.materials || '',
    params.price_range || '',
    params.status || 'draft',
    params.featured_image || '',
    JSON.stringify(params.gallery || []),
    JSON.stringify(params.tags || []),
  ]

  const result = await client.execute({ sql, args })
  return res.json({ success: true, projectId: result.lastInsertRowid })
}

export async function handleUpdateStudioProject(client, res, params, currentUserId) {
  const projectId = params.projectId

  // Verify ownership
  const ownerRes = await client.execute({
    sql: 'SELECT designer_id FROM studio_projects WHERE id = ?',
    args: [projectId],
  })
  if (ownerRes.rows.length === 0) {
    return res.status(404).json({ error: 'Project not found' })
  }
  if (sanitize(ownerRes.rows[0][0]) !== currentUserId) {
    return res.status(403).json({ error: 'Not authorized to update this project' })
  }

  const sql = `UPDATE studio_projects SET title = ?, description = ?, story = ?, materials = ?,
               price_range = ?, status = ?, featured_image = ?, gallery_json = ?, tags_json = ?,
               updated_at = CURRENT_TIMESTAMP
               WHERE id = ?`
  const args = [
    params.title, params.description || '', params.story || '', params.materials || '',
    params.price_range || '', params.status || 'draft', params.featured_image || '',
    JSON.stringify(params.gallery || []), JSON.stringify(params.tags || []),
    projectId,
  ]

  await client.execute({ sql, args })
  return res.json({ success: true })
}

export async function handleDeleteStudioProject(client, res, params, currentUserId) {
  const projectId = params.projectId

  const ownerRes = await client.execute({
    sql: 'SELECT designer_id FROM studio_projects WHERE id = ?',
    args: [projectId],
  })
  if (ownerRes.rows.length === 0) {
    return res.status(404).json({ error: 'Project not found' })
  }
  if (sanitize(ownerRes.rows[0][0]) !== currentUserId) {
    return res.status(403).json({ error: 'Not authorized to delete this project' })
  }

  await client.execute({ sql: 'DELETE FROM studio_projects WHERE id = ?', args: [projectId] })
  return res.json({ success: true })
}

export async function handleGetStudioProjects(client, res, params, currentUserId) {
  const designerId = params.designerId || currentUserId
  const status = params.status || 'published'

  const sql = `SELECT * FROM studio_projects
               WHERE designer_id = ?${status ? ' AND status = ?' : ''}
               ORDER BY created_at DESC`
  const args = status ? [designerId, status] : [designerId]

  const result = await client.execute({ sql, args })
  return res.json({ projects: mapRows(result) })
}

export async function handleGetStudioCompleteness(client, res, params, currentUserId) {
  const designerId = params.designerId || currentUserId

  // Get user
  const userRes = await client.execute({
    sql: 'SELECT username, first_name, last_name, email, whatsapp, avatar, gives, user_type, is_verified FROM users WHERE id = ?',
    args: [designerId],
  })
  if (userRes.rows.length === 0) {
    return res.status(404).json({ error: 'User not found' })
  }
  const user = userRes.rows[0]

  // Get profile
  const profileRes = await client.execute({
    sql: 'SELECT * FROM tailor_profiles WHERE user_id = ?',
    args: [designerId],
  })
  const profile = profileRes.rows.length > 0 ? profileRes.rows[0] : null

  // Get published projects count
  const projectsRes = await client.execute({
    sql: 'SELECT COUNT(*) as project_count FROM studio_projects WHERE designer_id = ? AND status = ?',
    args: [designerId, 'published'],
  })
  const projectCount = parseInt(sanitize(projectsRes.rows[0]?.project_count || 0), 10)

  // Calculate completeness (0-100)
  let score = 0
  const checks = []

  const check = (name, points, condition) => {
    checks.push({ name, points, met: !!condition })
    if (condition) score += points
  }

  check('Username', 10, sanitize(user.username))
  check('Name', 10, sanitize(user.first_name) || sanitize(user.last_name))
  check('Email', 10, sanitize(user.email))
  check('WhatsApp/Phone', 10, sanitize(user.whatsapp))
  check('Avatar', 10, sanitize(user.avatar))
  check('Bio / Story', 15, sanitize(user.gives))
  check('Services', 15, profile && sanitize(profile.services_json))
  check('Contacts', 10, profile && sanitize(profile.contacts_json))
  check('Featured Case Study', 10, profile && sanitize(profile.case_study_title))
  check('Published Projects', 10, projectCount > 0)

  const isStudio = sanitize(user.user_type) === 'supplier'
  checks.push({ name: 'Studio Claimed', points: 0, met: isStudio })

  return res.json({
    completeness: Math.min(score, 100),
    checks,
    isStudio,
    projectCount,
    userType: sanitize(user.user_type),
  })
}

export async function handleClaimStudio(client, res, params, currentUserId) {
  // Mark the user as a studio/designer (supplier)
  await client.execute({
    sql: 'UPDATE users SET user_type = ? WHERE id = ?',
    args: ['supplier', currentUserId],
  })

  // Initialize tailor profile if not exists
  const userData = await client.execute({ sql: 'SELECT email, whatsapp FROM users WHERE id = ?', args: [currentUserId] })
  const email = userData.rows[0] ? sanitize(userData.rows[0][0]) : ''
  const whatsapp = userData.rows[0] ? sanitize(userData.rows[0][1]) : ''

  await client.execute({
    sql: `INSERT INTO tailor_profiles (user_id, services_json, contacts_json)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO NOTHING`,
    args: [currentUserId, JSON.stringify([]), JSON.stringify([])],
  })

  return res.json({ success: true, isStudio: true })
}

function mapRows(result) {
  return result.rows.map((row) => {
    const obj = {}
    result.columns.forEach((col, i) => { obj[col] = sanitize(row[i]) })
    return obj
  })
}
