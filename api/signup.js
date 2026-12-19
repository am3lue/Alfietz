import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple JSON file-based storage (no external DB needed)
const STORAGE_PATH = path.resolve(process.env.SIGNUP_STORAGE_PATH || path.resolve(__dirname, '..', 'signups.json'));

function readSignups() {
  try {
    if (fs.existsSync(STORAGE_PATH)) {
      const data = fs.readFileSync(STORAGE_PATH, 'utf-8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.error('Error reading signups:', e);
  }
  return [];
}

function writeSignups(signups) {
  try {
    fs.writeFileSync(STORAGE_PATH, JSON.stringify(signups, null, 2));
  } catch (e) {
    console.error('Error writing signups:', e);
  }
}

// Rate limit: 5 submissions per hour per IP
const submissionCache = new Map();

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for'] || 'unknown';
  const now = Date.now();

  // Rate limit check
  const ipCache = submissionCache.get(ip) || [];
  const recentSubmissions = ipCache.filter(t => now - t < 3600000); // 1 hour
  if (recentSubmissions.length >= 5) {
    return res.status(429).json({ error: 'Too many submissions. Please try again in an hour.' });
  }

  // Add current submission timestamp
  ipCache.push(now);
  submissionCache.set(ip, ipCache);

  const { email, role } = req.body || {};

  // Honeypot check (if there's unexpected fields, reject)
  // role is required, email is required

  if (!email || !role) {
    return res.status(400).json({ error: 'Email and role are required.' });
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format.' });
  }

  // Validate role
  const validRoles = ['shopper', 'designer', 'tailor', 'other'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  // Load existing signups
  const signups = readSignups();

  // Check for duplicate email
  const duplicate = signups.find(s => s.email === email);
  if (duplicate) {
    return res.status(409).json({ status: 'duplicate', error: 'This email has already been submitted.' });
  }

  // Add new signup
  const newSignup = {
    id: Date.now().toString(),
    email,
    role,
    submittedAt: new Date().toISOString(),
    ip: ip.substring(0, 50) // Store truncated IP for debugging only
  };

  signups.push(newSignup);
  writeSignups(signups);

  // Respond with success
  res.status(200).json({ status: 'success', data: newSignup });
}